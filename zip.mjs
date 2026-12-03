// Minimal zip writer (no dependencies) used for "Download a copy" and for the
// release package. Already-compressed formats are stored as-is.
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import zlib from "node:zlib";

const STORE_EXT = /\.(png|jpe?g|gif|webp|woff2?|zip|gz)$/i;
const EXCLUDE_DIRS = new Set(["artifacts", "dist", "node_modules"]);
const EXCLUDE_FILES = new Set([".source-write.lock", ".DS_Store"]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf) {
  if (typeof zlib.crc32 === "function") return zlib.crc32(buf) >>> 0;
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

// Collect files to ship, skipping user data, hidden files (except .github and
// .gitignore) and build output.
export async function collectFiles(root) {
  const out = [];
  async function walk(dir) {
    for (const ent of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (EXCLUDE_DIRS.has(ent.name) || (ent.name.startsWith(".") && ent.name !== ".github")) continue;
        await walk(full);
      } else if (ent.isFile()) {
        if (EXCLUDE_FILES.has(ent.name) || (ent.name.startsWith(".") && ent.name !== ".gitignore") || ent.name.endsWith(".tmp")) continue;
        out.push(relative(root, full).split(sep).join("/"));
      }
    }
  }
  await walk(root);
  return out;
}

export async function zipDirectory(root, { prefix = "ghe-academy/" } = {}) {
  const files = await collectFiles(root);
  const locals = [];
  const central = [];
  let offset = 0;
  for (const rel of files) {
    const full = join(root, rel);
    const [data, info] = await Promise.all([readFile(full), stat(full)]);
    const name = Buffer.from(prefix + rel, "utf8");
    const store = STORE_EXT.test(rel) || data.length < 64;
    const body = store ? data : zlib.deflateRawSync(data, { level: 9 });
    const method = store ? 0 : 8;
    const crc = crc32(data);
    const { time, date } = dosTime(info.mtime);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(time, 10);
    lh.writeUInt16LE(date, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, name, body);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(0x031e, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(time, 12);
    ch.writeUInt16LE(date, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(((0o100644 << 16) >>> 0), 38);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, name);

    offset += lh.length + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return { buffer: Buffer.concat([...locals, cd, end]), files };
}
