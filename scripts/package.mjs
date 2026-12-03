// Packs the extension into dist/ghe-academy.zip. Unzip it into
// ~/.copilot/extensions and it becomes ~/.copilot/extensions/ghe-academy/.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zipDirectory } from "../zip.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(ROOT, "dist", "ghe-academy.zip");
const { buffer, files } = await zipDirectory(ROOT, { prefix: "ghe-academy/" });
await mkdir(dirname(out), { recursive: true });
await writeFile(out, buffer);
process.stdout.write(`dist/ghe-academy.zip · ${files.length} files · ${(buffer.length / 1048576).toFixed(1)} MB\n`);
