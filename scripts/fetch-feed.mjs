// Refreshes the committed changelog snapshot (ui/data/feed.json) from the
// GitHub Changelog RSS feed, merging with what is already there.
//   node scripts/fetch-feed.mjs [--out ui/data/feed.json]
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchChangelog, mergeItems, readJson, writeJsonAtomic } from "../feed.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--out");
const out = i > 0 ? resolve(process.argv[i + 1]) : join(ROOT, "ui", "data", "feed.json");
const prev = await readJson(out, { items: [] });
const fresh = await fetchChangelog();
const items = mergeItems(prev.items || [], fresh);
const added = items.filter((x) => !(prev.items || []).some((p) => p.id === x.id)).length;
await writeJsonAtomic(out, { source: "https://github.blog/changelog/", fetchedAt: new Date().toISOString(), items });
process.stdout.write(`feed.json · ${items.length} items · ${added} new\n`);
