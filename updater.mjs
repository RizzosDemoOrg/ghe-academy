// Self-update: compares the local manifest.json with the published one in the
// GitHub repo, downloads changed files into a staging folder, verifies each
// sha256, then swaps them into place. Content (ui/**) installs automatically;
// engine files (*.mjs at the root, which run in Node) wait for a click.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, open, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { readJson, writeJsonAtomic } from "./feed.mjs";

export const DEFAULT_SOURCE = { repo: "RizzosDemoOrg/ghe-academy", branch: "main" };
const CHECK_EVERY_MS = 6 * 3600e3;
const FIRST_CHECK_AFTER_MS = 45_000;
const LOCK_STALE_MS = 10 * 60e3;
const MAX_FILES = 500;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const SAFE_PATH = /^(?:ui\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*|[A-Za-z0-9_-]+\.mjs)$/;

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
export const isEngine = (path) => !path.startsWith("ui/");
export const safePath = (p) => typeof p === "string" && SAFE_PATH.test(p) && !p.split("/").some((s) => s === "." || s === "..");

export function compareVersions(a = "0.0.0", b = "0.0.0") {
  const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  return 0;
}

export function validateManifest(m) {
  if (!m || typeof m !== "object" || m.name !== "ghe-academy") throw new Error("Not a GHE Academy manifest");
  if (!/^\d+\.\d+\.\d+$/.test(m.version || "")) throw new Error("Manifest has no valid version");
  const entries = Object.entries(m.files || {});
  if (!entries.length || entries.length > MAX_FILES) throw new Error("Manifest file list is empty or too large");
  let total = 0;
  for (const [path, f] of entries) {
    if (!safePath(path)) throw new Error(`Unsafe path in manifest: ${path}`);
    if (!/^[0-9a-f]{64}$/.test(f?.sha256 || "") || !Number.isInteger(f.size) || f.size < 0 || f.size > MAX_FILE_BYTES) throw new Error(`Bad entry for ${path}`);
    total += f.size;
  }
  if (total > MAX_TOTAL_BYTES) throw new Error("Update is larger than allowed");
  return m;
}

// Plan an update: which files differ from the local copy and which disappear.
export async function planUpdate(root, local, remote) {
  const changed = [];
  for (const [path, f] of Object.entries(remote.files)) {
    const buf = await readFile(join(root, path)).catch(() => null);
    if (!buf || buf.length !== f.size || sha256(buf) !== f.sha256) changed.push(path);
  }
  const removed = Object.keys(local?.files || {}).filter((p) => !(p in remote.files) && safePath(p));
  const engine = [...changed, ...removed].filter(isEngine);
  return { changed, removed, engine };
}

export function createUpdater({ root, artifactDir, log = () => {}, broadcast = () => {}, fetchImpl = fetch }) {
  const STATE = join(artifactDir, "update-state.json");
  const SETTINGS = join(artifactDir, "settings.json");
  const LOCK = join(artifactDir, "update.lock");
  const STAGING = join(root, ".update-staging");
  const gitMode = existsSync(join(root, ".git"));
  let timer = null;
  let running = null;

  const localManifest = () => readJson(join(root, "manifest.json"), null);
  const getState = () => readJson(STATE, { history: [] });
  const saveState = async (patch) => {
    const next = { ...(await getState()), ...patch };
    await writeJsonAtomic(STATE, next);
    return next;
  };

  async function getSettings() {
    const s = await readJson(SETTINGS, {});
    return { autoUpdate: s.autoUpdate !== false, source: { ...DEFAULT_SOURCE, ...(s.source || {}) } };
  }
  async function setSettings(patch = {}) {
    const cur = await getSettings();
    const next = { ...cur, ...(typeof patch.autoUpdate === "boolean" ? { autoUpdate: patch.autoUpdate } : {}) };
    await writeJsonAtomic(SETTINGS, next);
    return next;
  }

  async function withLock(fn) {
    await mkdir(artifactDir, { recursive: true });
    let fh;
    try {
      fh = await open(LOCK, "wx");
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      const age = Date.now() - (await stat(LOCK).then((s) => s.mtimeMs).catch(() => 0));
      if (age < LOCK_STALE_MS) return { status: "busy", message: "Another Copilot session is updating the academy." };
      await unlink(LOCK).catch(() => {});
      fh = await open(LOCK, "wx");
    }
    try {
      await fh.writeFile(String(process.pid));
      return await fn();
    } finally {
      await fh.close().catch(() => {});
      await unlink(LOCK).catch(() => {});
    }
  }

  async function get(url, accept) {
    const res = await fetchImpl(url, { headers: { Accept: accept, "User-Agent": "ghe-academy-updater" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`${new URL(url).host} returned HTTP ${res.status}`);
    return res;
  }

  // Pin the download to one commit so the manifest and files always match.
  async function resolveCommit({ repo, branch }) {
    try {
      const sha = (await (await get(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`, "application/vnd.github.sha")).text()).trim();
      if (/^[0-9a-f]{40}$/.test(sha)) return sha;
    } catch {}
    return branch;
  }

  async function install(source, ref, remote, plan, remoteText) {
    await rm(STAGING, { recursive: true, force: true });
    try {
      for (const path of plan.changed) {
        const buf = Buffer.from(await (await get(`https://raw.githubusercontent.com/${source.repo}/${ref}/${path}`, "*/*")).arrayBuffer());
        const want = remote.files[path];
        if (buf.length !== want.size || sha256(buf) !== want.sha256) throw new Error(`Checksum mismatch for ${path}; nothing was changed`);
        const staged = join(STAGING, path);
        await mkdir(dirname(staged), { recursive: true });
        await writeFile(staged, buf);
      }
      for (const path of plan.changed) {
        const dest = join(root, path);
        await mkdir(dirname(dest), { recursive: true });
        await rename(join(STAGING, path), dest);
      }
      for (const path of plan.removed) await rm(join(root, path), { force: true });
      const tmp = join(root, `manifest.json.${process.pid}.tmp`);
      await writeFile(tmp, remoteText);
      await rename(tmp, join(root, "manifest.json"));
    } finally {
      await rm(STAGING, { recursive: true, force: true });
    }
  }

  async function run({ apply, includeEngine = false, reason = "manual" } = {}) {
    const settings = await getSettings();
    const local = await localManifest();
    const current = local?.version || "0.0.0";
    const checkedAt = new Date().toISOString();
    return withLock(async () => {
      try {
        const ref = await resolveCommit(settings.source);
        const remoteText = await (await get(`https://raw.githubusercontent.com/${settings.source.repo}/${ref}/manifest.json`, "application/json")).text();
        const remote = validateManifest(JSON.parse(remoteText));
        const latest = { version: remote.version, released: remote.released, factsChecked: remote.factsChecked, notes: remote.notes || [], ref };
        if (compareVersions(remote.version, current) <= 0) {
          // Same release but some lesson assets are absent (copies installed
          // from a gist have no screenshots or fonts): restore just those.
          const missing = gitMode || !settings.autoUpdate || compareVersions(remote.version, current) < 0 ? []
            : Object.keys(remote.files).filter((p) => !isEngine(p) && !existsSync(join(root, p)));
          if (missing.length) {
            await install(settings.source, ref, remote, { changed: missing, removed: [] }, remoteText);
            log(`GHE Academy restored ${missing.length} missing lesson file${missing.length === 1 ? "" : "s"}.`, { ephemeral: true });
          }
          await saveState({ lastCheck: checkedAt, lastError: null, latest, pending: null });
          return { status: "up-to-date", current, latest, ...(missing.length ? { restored: missing.length } : {}) };
        }
        const plan = await planUpdate(root, local, remote);
        const pending = { version: remote.version, notes: latest.notes, files: plan.changed.length + plan.removed.length, engine: plan.engine, gitMode };
        const shouldApply = apply ?? settings.autoUpdate;
        if (gitMode || !shouldApply || (plan.engine.length && !includeEngine)) {
          await saveState({ lastCheck: checkedAt, lastError: null, latest, pending });
          broadcast({ type: "update-available", current, ...pending });
          const why = gitMode ? "git-checkout" : !shouldApply ? "auto-update-off" : "engine-consent";
          if (reason !== "manual") log(`GHE Academy ${remote.version} is available (${why === "engine-consent" ? "needs one click to install" : why}). Open the academy's What's new page.`, { ephemeral: true });
          return { status: "available", current, latest, pending, why };
        }
        await install(settings.source, ref, remote, plan, remoteText);
        const prev = await getState();
        const entry = { version: remote.version, from: current, at: checkedAt, notes: latest.notes, files: pending.files, engine: plan.engine.length > 0 };
        const state = await saveState({
          lastCheck: checkedAt, lastError: null, latest, pending: null,
          needsReload: Boolean(prev.needsReload || plan.engine.length),
          history: [entry, ...(prev.history || [])].slice(0, 20),
        });
        broadcast({ type: "updated", ...entry, needsReload: state.needsReload });
        log(`GHE Academy updated ${current} → ${remote.version} (${pending.files} file${pending.files === 1 ? "" : "s"}).${state.needsReload ? " Reload extensions to finish." : ""}`, { ephemeral: true });
        return { status: "updated", current: remote.version, from: current, latest, files: pending.files, needsReload: state.needsReload };
      } catch (err) {
        await saveState({ lastCheck: checkedAt, lastError: err.message });
        if (reason === "manual") throw err;
        return { status: "error", current, error: err.message };
      }
    });
  }

  async function check(opts = {}) {
    running ||= run(opts).finally(() => { running = null; });
    return running;
  }

  async function status() {
    const [local, state, settings] = await Promise.all([localManifest(), getState(), getSettings()]);
    return {
      current: local?.version || "0.0.0",
      released: local?.released || null,
      factsChecked: local?.factsChecked || null,
      notes: local?.notes || [],
      webUrl: local?.webUrl || null,
      repo: settings.source.repo,
      branch: settings.source.branch,
      autoUpdate: settings.autoUpdate,
      gitMode,
      lastCheck: state.lastCheck || null,
      lastError: state.lastError || null,
      latest: state.latest || null,
      pending: state.pending || null,
      needsReload: Boolean(state.needsReload),
      history: state.history || [],
    };
  }

  // Called once at startup: the process that loads fresh engine code clears
  // the "reload needed" flag left by an earlier install.
  async function start() {
    const state = await getState();
    if (state.needsReload) await saveState({ needsReload: false });
    const tick = async () => {
      const { lastCheck } = await getState();
      if (lastCheck && Date.now() - Date.parse(lastCheck) < CHECK_EVERY_MS - 60e3) return;
      await check({ reason: "scheduled" }).catch(() => {});
    };
    const first = setTimeout(tick, FIRST_CHECK_AFTER_MS + Math.random() * 30_000);
    first.unref?.();
    timer = setInterval(tick, CHECK_EVERY_MS);
    timer.unref?.();
  }

  const stop = () => timer && clearInterval(timer);

  return { check, status, getSettings, setSettings, start, stop, gitMode };
}
