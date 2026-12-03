// Content checks run by CI and by the weekly refresh automation.
//   node scripts/validate.mjs
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

globalThis.matchMedia ||= () => ({ matches: false });
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const UI = join(ROOT, "ui");
const { MODULES, GLOSSARY, CHEATSHEET } = await import("../ui/content/index.mjs");
const { DIAGRAMS } = await import("../ui/diagrams.js");
const { OCTICONS } = await import("../ui/icons.js");

const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const modIds = new Set();
const checklistIds = new Set();
let lessons = 0, quizzes = 0, shots = 0, diagrams = 0;
const LINK = /\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/g;

for (const [mi, m] of MODULES.entries()) {
  const at = `module ${m.id || mi}`;
  if (!/^[a-z0-9-]+$/.test(m.id || "")) fail(at, "id must be lowercase letters, digits or dashes");
  if (modIds.has(m.id)) fail(at, "duplicate module id");
  modIds.add(m.id);
  if (!m.title || !m.summary) fail(at, "needs a title and summary");
  if (!OCTICONS[m.icon]) fail(at, `unknown icon "${m.icon}"`);
  if (!Array.isArray(m.lessons) || !m.lessons.length) fail(at, "has no lessons");
  for (const [li, l] of (m.lessons || []).entries()) {
    lessons++;
    const where = `${at} › lesson ${li + 1} "${l.title}"`;
    if (!l.title || !Array.isArray(l.blocks) || !l.blocks.length) fail(where, "needs a title and blocks");
    for (const b of l.blocks || []) {
      if (b.t === "quiz") {
        quizzes++;
        if (!Array.isArray(b.opts) || b.opts.length < 2) fail(where, `quiz "${b.q}" needs at least 2 options`);
        else if (!Number.isInteger(b.a) || b.a < 0 || b.a >= b.opts.length) fail(where, `quiz "${b.q}" answer index ${b.a} is out of range`);
        if (!b.why) fail(where, `quiz "${b.q}" needs an explanation`);
      } else if (b.t === "shot") {
        shots++;
        if (!existsSync(join(UI, "shots", `${b.src}.png`))) fail(where, `screenshot shots/${b.src}.png is missing`);
        if (b.doc && !/^https:\/\/docs\.github\.com\//.test(b.doc)) fail(where, `screenshot credit must link to docs.github.com: ${b.doc}`);
      } else if (b.t === "diagram") {
        diagrams++;
        if (typeof DIAGRAMS[b.id] !== "function") fail(where, `diagram "${b.id}" does not exist in ui/diagrams.js`);
      } else if (b.t === "checklist") {
        if (checklistIds.has(b.id)) fail(where, `duplicate checklist id "${b.id}"`);
        checklistIds.add(b.id);
      }
      for (const [, url] of JSON.stringify(b).matchAll(LINK)) if (/["\\]/.test(url)) fail(where, `malformed link ${url}`);
    }
  }
}

const terms = new Set();
for (const g of GLOSSARY) {
  const k = g.term.toLowerCase();
  if (terms.has(k)) fail(`glossary "${g.term}"`, "duplicate term");
  terms.add(k);
  if (g.mod && !modIds.has(g.mod)) fail(`glossary "${g.term}"`, `unknown module "${g.mod}"`);
}
for (const c of CHEATSHEET) if (!OCTICONS[c.icon]) fail(`cheat card "${c.title}"`, `unknown icon "${c.icon}"`);

const feed = JSON.parse(await readFile(join(UI, "data", "feed.json"), "utf8"));
for (const i of feed.items || []) {
  if (!i.id || !i.title || !/^https:\/\/github\.blog\//.test(i.link || "") || Number.isNaN(Date.parse(i.date))) fail(`feed item ${i.id}`, "is malformed");
  for (const m of i.modules || []) if (!modIds.has(m)) fail(`feed item ${i.id}`, `unknown module "${m}"`);
}

if (errors.length) {
  process.stderr.write(`✗ ${errors.length} problem${errors.length > 1 ? "s" : ""} found:\n  ${errors.join("\n  ")}\n`);
  process.exit(1);
}
process.stdout.write(`✓ ${MODULES.length} modules · ${lessons} lessons · ${quizzes} quizzes · ${shots} screenshots · ${diagrams} diagrams · ${GLOSSARY.length} glossary terms · ${(feed.items || []).length} changelog items\n`);
