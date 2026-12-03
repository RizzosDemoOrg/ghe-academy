// GitHub Changelog feed: fetch, parse and tag entries with the Academy modules
// they affect. Used by the extension server (live) and scripts/fetch-feed.mjs
// (snapshot for the web edition). No dependencies.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export const FEED_URL = "https://github.blog/changelog/feed/";
const KEEP_DAYS = 120;
const KEEP_MAX = 250;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const cdata = (s = "") => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? cdata(m[1]).trim() : "";
};
const plain = (html) =>
  decode(html.replace(/<p>The post <a[\s\S]*$/i, "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);

export function parseFeed(xml) {
  const items = [];
  for (const [, body] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const link = tag(body, "link");
    const title = decode(tag(body, "title"));
    const date = new Date(tag(body, "pubDate"));
    if (!link || !title || Number.isNaN(+date)) continue;
    const cats = [...body.matchAll(/<category domain="([^"]+)">([\s\S]*?)<\/category>/g)].map(([, d, v]) => [d, decode(cdata(v).trim())]);
    const summary = clip(plain(tag(body, "description")), 300);
    const item = {
      id: (tag(body, "guid") || link).replace(/^https?:\/\/[^/]+/, "").replace(/\/$/, ""),
      title,
      link: link.replace("://blog.github.com/", "://github.blog/"),
      date: date.toISOString(),
      type: cats.find(([d]) => d === "changelog-type")?.[1] || "Update",
      labels: cats.filter(([d]) => d === "changelog-label").map(([, v]) => v),
      summary,
    };
    item.modules = tagModules(item);
    items.push(item);
  }
  return items;
}

// Keyword rules: a title hit scores 3, a summary hit 1, a matching label 2.
// Modules scoring 2+ are kept (max 3), so one passing mention isn't enough.
const RULES = {
  licensing: /\blicen[cs]|\bseats?\b|active committers?|license consumption|visual studio subscri/i,
  billing: /billing|budgets?\b|cost cent|usage report|metered|invoice|spending|premium requests?|ai credits?|payment|azure subscription|\bpricing\b/i,
  identity: /\bsaml\b|\bscim\b|\bsso\b|single sign|identity provider|\bidp\b|entra\b|okta|pingfederate|managed users?|\bemu\b|\boidc\b|passkey|two-factor|\b2fa\b/i,
  roles: /\broles?\b|permissions?\b|enterprise teams?|access tokens?|\bpats?\b|github apps?\b|fine-grained|collaborators?\b/i,
  policies: /polic(y|ies)|rulesets?|custom propert|branch protection|governance|ip allow|repository creation|enforce/i,
  ghas: /advanced security|\bghas\b|code scanning|codeql|secret (scanning|protection)|push protection|dependabot|dependency (review|graph)|autofix|security campaigns?|code security|code quality|security risk|secret risk|vulnerab|advisor(y|ies)|\bsbom\b|security configurations?|npm .*(provenance|staged|trusted publish)/i,
  actions: /github actions|\bactions\b|workflows?\b|runners?\b|\barc\b|artifact attestations?|pull_request_target|actions cache/i,
  copilot: /copilot|\bagents?\b|\bagentic|\bmcp\b|\bmodels?\b|claude|\bgpt|gemini|\bmai-|\bcodex\b|\bharness\b|code review/i,
  audit: /audit[ -]log|log streaming|stream(ing)? (to|audit)|event streams?|compliance|soc ?[12]|fedramp|retention/i,
  ghes: /enterprise server|\bghes\b|backup-utils|appliance|management console|github connect|\b3\.\d\d\b/i,
  deploy: /data residency|ghe\.com|dedicated (region|tenant)/i,
  migrate: /migrat|importer|\bgei\b|bitbucket|gitlab|azure devops|ado2gh|mannequins?/i,
};
const LABELS = {
  Copilot: ["copilot"],
  "Application Security": ["ghas"],
  "Supply Chain Security": ["ghas"],
  Actions: ["actions"],
  "Platform Governance": ["policies"],
  "Account Management": ["billing", "licensing"],
  "Enterprise Management Tools": ["basics", "policies", "audit"],
};
const FALLBACK = { "Enterprise Management Tools": "basics", "Account Management": "billing", "Platform Governance": "policies", Actions: "actions", Copilot: "copilot", "Application Security": "ghas" };

export function tagModules({ title, summary = "", labels = [] }) {
  const score = {};
  const add = (id, n) => (score[id] = (score[id] || 0) + n);
  for (const [id, re] of Object.entries(RULES)) {
    if (re.test(title)) add(id, 3);
    if (re.test(summary)) add(id, 1);
  }
  for (const l of labels) for (const id of LABELS[l] || []) if (score[id] || ["copilot", "ghas", "actions"].includes(id)) add(id, 2);
  let ids = Object.entries(score).filter(([, s]) => s >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  if (!ids.length) {
    const fb = labels.map((l) => FALLBACK[l]).find(Boolean);
    if (fb) ids = [fb];
  }
  return ids;
}

export function mergeItems(existing = [], fresh = [], now = Date.now()) {
  const byId = new Map(existing.map((i) => [i.id, i]));
  for (const i of fresh) byId.set(i.id, i);
  const cutoff = now - KEEP_DAYS * 864e5;
  return [...byId.values()].filter((i) => Date.parse(i.date) >= cutoff).sort((a, b) => b.date.localeCompare(a.date)).slice(0, KEEP_MAX);
}

// The RSS feed only carries the latest entries (it ignores paging), so callers
// merge each fetch into a stored history with mergeItems().
export async function fetchChangelog({ fetchImpl = fetch, timeoutMs = 20_000 } = {}) {
  const res = await fetchImpl(FEED_URL, {
    redirect: "follow",
    headers: { "User-Agent": "ghe-academy (+https://github.com/RizzosDemoOrg/ghe-academy)", Accept: "application/rss+xml, application/xml" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Changelog feed returned HTTP ${res.status}`);
  const items = parseFeed(await res.text());
  if (!items.length) throw new Error("Changelog feed was empty");
  return items;
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

export async function writeJsonAtomic(file, data) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, file);
}

// Live feed with a shared on-disk cache, so several Copilot sessions running
// the extension don't each hit the network.
export function createFeed({ cacheFile, snapshotFile, maxAgeMs = 3 * 3600e3, log = () => {} }) {
  let inflight = null;

  async function load() {
    const [cache, snap] = await Promise.all([readJson(cacheFile, null), snapshotFile ? readJson(snapshotFile, null) : null]);
    const items = mergeItems(cache?.items || [], snap?.items || []);
    return { source: FEED_URL, fetchedAt: cache?.fetchedAt || null, snapshotAt: snap?.fetchedAt || null, items };
  }

  async function refresh() {
    inflight ||= (async () => {
      const prev = await load();
      try {
        const fresh = await fetchChangelog();
        const data = { source: FEED_URL, fetchedAt: new Date().toISOString(), items: mergeItems(prev.items, fresh) };
        await writeJsonAtomic(cacheFile, data);
        return data;
      } catch (err) {
        log(`ghe-academy: changelog refresh failed: ${err.message}`, { level: "warning", ephemeral: true });
        return { ...prev, error: err.message };
      }
    })().finally(() => { inflight = null; });
    return inflight;
  }

  async function get({ force = false } = {}) {
    const data = await load();
    const age = data.fetchedAt ? Date.now() - Date.parse(data.fetchedAt) : Infinity;
    if (force || !data.items.length) return refresh();
    if (age > maxAgeMs) refresh().catch(() => {});
    return data;
  }

  return { get, refresh };
}
