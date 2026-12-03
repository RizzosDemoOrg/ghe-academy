// GHE Academy HTTP server: serves ./ui, progress JSON, an SSE channel for
// agent-driven navigation, an "Ask Copilot" relay and extra API routes
// (updates, changelog, export) supplied by extension.mjs. Loopback only.
import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const UI_DIR = join(ROOT, "ui");
const COPILOT_HOME = process.env.COPILOT_HOME || join(homedir(), ".copilot");
export const ARTIFACT_DIR = join(COPILOT_HOME, "extensions", "ghe-academy", "artifacts");
const PROGRESS_FILE = join(ARTIFACT_DIR, "progress.json");

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".json": "application/json; charset=utf-8",
};

const EMPTY = () => ({ version: 1, lessons: {}, quiz: {}, cards: {}, last: null, prefs: {}, resetAt: null, updatedAt: null });

export async function readProgress() {
    try {
        return { ...EMPTY(), ...JSON.parse(await readFile(PROGRESS_FILE, "utf8")) };
    } catch {
        return EMPTY();
    }
}

let writeChain = Promise.resolve();
export function writeProgress(next) {
    const data = { ...EMPTY(), ...next, updatedAt: new Date().toISOString() };
    writeChain = writeChain.catch(() => {}).then(async () => {
        await mkdir(ARTIFACT_DIR, { recursive: true });
        const tmp = `${PROGRESS_FILE}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify(data, null, 2));
        await rename(tmp, PROGRESS_FILE);
    });
    return writeChain.then(() => data);
}

// Clears learning progress but keeps display preferences. resetAt marks a new
// "epoch" so browser copies saved before the reset are never merged back in.
export async function resetProgress() {
    const prev = await readProgress();
    return writeProgress({ ...EMPTY(), prefs: prev.prefs || {}, resetAt: new Date().toISOString() });
}

export function sendJson(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
}

// Memoized per request: the extension's API router and the built-in routes
// can both ask for the body, but the stream can only be read once.
export function readBody(req) {
    req.academyBody ||= (async () => {
        let data = "";
        for await (const chunk of req) {
            data += chunk;
            if (data.length > 256_000) throw Object.assign(new Error("Body too large"), { status: 413 });
        }
        return data ? JSON.parse(data) : {};
    })();
    return req.academyBody;
}

// Only the academy page itself may call write endpoints: reject cross-site
// requests and non-JSON posts (which a hostile page could send without CORS).
function sameOrigin(req) {
    const host = req.headers.host || "";
    const origin = req.headers.origin;
    if (origin && origin !== `http://${host}`) return false;
    if (req.headers["sec-fetch-site"] === "cross-site") return false;
    return /^application\/json\b/i.test(req.headers["content-type"] || "");
}

export function createAcademyServer({ sendPrompt, log = () => {}, routes = null }) {
    const clients = new Set();
    let entry = null;

    async function handle(req, res) {
        try {
            const url = new URL(`http://127.0.0.1${req.url?.startsWith("/") ? "" : "/"}${req.url || ""}`);
            const path = url.pathname.replace(/\/{2,}/g, "/");
            if (req.method === "POST" && !sameOrigin(req)) return sendJson(res, 403, { error: "forbidden" });
            if (routes && path.startsWith("/api/") && (await routes({ req, res, path, url, method: req.method }))) return;
            if (req.method === "GET" && path === "/events") {
                res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
                res.write(": connected\n\n");
                const client = { res, instance: url.searchParams.get("instance") || "" };
                clients.add(client);
                const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
                req.on("close", () => { clearInterval(ping); clients.delete(client); });
                return;
            }
            if (path === "/api/progress") {
                if (req.method === "GET") return sendJson(res, 200, await readProgress());
                if (req.method === "POST") return sendJson(res, 200, await writeProgress(await readBody(req)));
            }
            if (path === "/api/progress/reset" && req.method === "POST") {
                const { from } = await readBody(req);
                const fresh = await resetProgress();
                broadcast({ type: "reload", message: "Progress reset", from: typeof from === "string" ? from : "" });
                return sendJson(res, 200, fresh);
            }
            if (path === "/api/ask" && req.method === "POST") {
                const { prompt } = await readBody(req);
                if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) return sendJson(res, 400, { error: "Invalid prompt" });
                await sendPrompt(prompt.trim());
                return sendJson(res, 200, { ok: true });
            }
            if (req.method === "GET") {
                const rel = path === "/" ? "index.html" : decodeURIComponent(path.slice(1));
                const file = normalize(join(UI_DIR, rel));
                if (!file.startsWith(UI_DIR + sep)) return sendJson(res, 403, { error: "forbidden" });
                const body = await readFile(file).catch(() => null);
                if (!body) return sendJson(res, 404, { error: "not found" });
                const ext = extname(file);
                res.writeHead(200, {
                    "Content-Type": MIME[ext] || "application/octet-stream",
                    "Cache-Control": ext === ".png" || ext === ".woff2" ? "max-age=86400" : "no-cache",
                });
                return res.end(body);
            }
            sendJson(res, 405, { error: "method not allowed" });
        } catch (err) {
            log(`ghe-academy: ${err.message}`, { level: "warning", ephemeral: true });
            if (!res.headersSent) sendJson(res, err.status || 500, { error: err.message });
            else res.end();
        }
    }

    let starting = null;
    async function ensureServer() {
        if (entry) return entry;
        starting ||= (async () => {
            const server = createServer((req, res) => handle(req, res).catch(() => { try { res.end(); } catch {} }));
            server.on("clientError", (_e, socket) => socket.destroy());
            await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
            entry = { server, url: `http://127.0.0.1:${server.address().port}/` };
            return entry;
        })().finally(() => { starting = null; });
        return starting;
    }

    function broadcast(event, instance) {
        const payload = `data: ${JSON.stringify(event)}\n\n`;
        for (const c of clients) if (!instance || !c.instance || c.instance === instance) c.res.write(payload);
    }

    async function closeIfIdle(openCount) {
        if (openCount > 0 || !entry) return;
        const { server } = entry;
        entry = null;
        for (const c of clients) c.res.end();
        clients.clear();
        await new Promise((resolve) => server.close(() => resolve()));
    }

    return { ensureServer, broadcast, closeIfIdle };
}
