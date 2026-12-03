// Builds manifest.json: the version, release notes and a sha256 for every file
// an installed copy may update (root *.mjs engine files and everything in ui/).
//
//   node scripts/build-manifest.mjs                     refresh hashes only
//   node scripts/build-manifest.mjs --bump patch --notes "Fixed X" --notes "Added Y" --facts 2026-12-10
//   node scripts/build-manifest.mjs --check             fail if hashes are stale
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { safePath, sha256, validateManifest } from "../updater.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = join(ROOT, "manifest.json");
// Generated at deploy time by the Pages workflow; never part of an update.
const SKIP = new Set(["ui/meta.json"]);
const today = () => new Date().toISOString().slice(0, 10);

function parseArgs(argv) {
  const out = { notes: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => { if (i + 1 >= argv.length) throw new Error(`${k} needs a value`); return argv[++i]; };
    if (k === "--check") out.check = true;
    else if (k === "--bump") out.bump = v();
    else if (k === "--version") out.version = v();
    else if (k === "--notes") out.notes.push(v());
    else if (k === "--facts") out.facts = v();
    else throw new Error(`Unknown option ${k}`);
  }
  if (out.bump && !["patch", "minor", "major"].includes(out.bump)) throw new Error("--bump must be patch, minor or major");
  for (const d of [out.facts]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("--facts must be YYYY-MM-DD");
  return out;
}

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === ".DS_Store" || e.name.endsWith(".tmp")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

export async function listFiles(root = ROOT) {
  const rootMjs = (await readdir(root, { withFileTypes: true })).filter((e) => e.isFile() && e.name.endsWith(".mjs")).map((e) => join(root, e.name));
  const ui = await walk(join(root, "ui"));
  const rels = [...rootMjs, ...ui].map((f) => relative(root, f).split(sep).join("/")).filter((p) => !SKIP.has(p)).sort();
  const bad = rels.filter((p) => !safePath(p));
  if (bad.length) throw new Error(`These paths can't be shipped as updates (rename them): ${bad.join(", ")}`);
  return rels;
}

export async function hashFiles(root = ROOT) {
  const files = {};
  for (const p of await listFiles(root)) {
    const buf = await readFile(join(root, p));
    files[p] = { size: buf.length, sha256: sha256(buf) };
  }
  return files;
}

function bumpVersion(v, kind) {
  const [a, b, c] = v.split(".").map(Number);
  return kind === "major" ? `${a + 1}.0.0` : kind === "minor" ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const prev = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "null")) || {};
  const files = await hashFiles();

  if (args.check) {
    const old = prev.files || {};
    const diff = [
      ...Object.keys(files).filter((p) => !old[p]).map((p) => `+ ${p}`),
      ...Object.keys(old).filter((p) => !files[p]).map((p) => `- ${p}`),
      ...Object.keys(files).filter((p) => old[p] && old[p].sha256 !== files[p].sha256).map((p) => `~ ${p}`),
    ];
    if (diff.length) {
      process.stderr.write(`manifest.json is out of date (${diff.length} file${diff.length > 1 ? "s" : ""}):\n${diff.join("\n")}\nRun: node scripts/build-manifest.mjs --bump patch --notes "What changed"\n`);
      process.exit(1);
    }
    validateManifest(prev);
    process.stdout.write(`manifest.json OK · v${prev.version} · ${Object.keys(files).length} files\n`);
    return;
  }

  const version = args.version || (args.bump ? bumpVersion(prev.version || "0.0.0", args.bump) : prev.version || "1.0.0");
  const released = version !== prev.version ? today() : prev.released || today();
  const manifest = validateManifest({
    name: "ghe-academy",
    version,
    released,
    factsChecked: args.facts || prev.factsChecked || today(),
    repo: prev.repo || "RizzosDemoOrg/ghe-academy",
    webUrl: prev.webUrl || "https://rizzosdemoorg.github.io/ghe-academy/",
    notes: args.notes.length ? args.notes : version !== prev.version ? [] : prev.notes || [],
    files,
  });
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(`manifest.json → v${manifest.version} · ${Object.keys(files).length} files\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((err) => { process.stderr.write(`${err.message}\n`); process.exit(1); });
