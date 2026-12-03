import { joinSession, createCanvas, CanvasError } from "@microsoft/copilot-sdk/extension";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFeed } from "./feed.mjs";
import { ARTIFACT_DIR, createAcademyServer, readBody, readProgress, sendJson, writeProgress } from "./server.mjs";
import { MODULES } from "./ui/content/index.mjs";
import { createUpdater } from "./updater.mjs";
import { zipDirectory } from "./zip.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PAGES = ["home", "whatsnew", "share", "glossary", "flashcards", "quiz", "cheatsheet"];
const RELEASE_ZIP = "https://github.com/RizzosDemoOrg/ghe-academy/releases/latest/download/ghe-academy.zip";
const TARGET_SCHEMA = {
    type: "object",
    additionalProperties: false,
    properties: {
        module: { type: "string", description: `Module id to open: ${MODULES.map((m) => m.id).join(", ")}` },
        lesson: { type: "integer", minimum: 1, description: "1-based lesson number within the module (requires module)" },
        page: { type: "string", enum: PAGES, description: "A non-module page to open" },
    },
};

function routeFor(input = {}) {
    if (input.module) {
        const mod = MODULES.find((m) => m.id === input.module);
        if (!mod) throw new CanvasError("unknown_module", `Unknown module "${input.module}". Valid ids: ${MODULES.map((m) => m.id).join(", ")}`);
        if (input.lesson) {
            if (input.lesson > mod.lessons.length) throw new CanvasError("unknown_lesson", `Module "${mod.id}" has ${mod.lessons.length} lessons.`);
            return `#/m/${mod.id}/${input.lesson - 1}`;
        }
        return `#/m/${mod.id}`;
    }
    if (input.lesson) throw new CanvasError("module_required", "Provide a module when choosing a lesson.");
    return `#/${input.page || "home"}`;
}

async function progressSummary() {
    const p = await readProgress();
    const modules = MODULES.map((m) => {
        const done = m.lessons.filter((l) => p.lessons?.[`${m.id}/${l.id}`]).length;
        return { id: m.id, title: m.title, lessonsDone: done, lessonsTotal: m.lessons.length, complete: done === m.lessons.length };
    });
    const quizKeys = Object.keys(p.quiz || {});
    return {
        lessonsDone: modules.reduce((a, m) => a + m.lessonsDone, 0),
        lessonsTotal: modules.reduce((a, m) => a + m.lessonsTotal, 0),
        quizzesCorrect: quizKeys.filter((k) => p.quiz[k] === true).length,
        quizzesAttempted: quizKeys.length,
        flashcardsKnown: Object.keys(p.cards || {}).length,
        lastVisited: p.last || null,
        modules,
    };
}

const open = new Set();
let session;
const log = (msg, opts) => session?.log(msg, opts);
const feed = createFeed({ cacheFile: join(ARTIFACT_DIR, "feed-cache.json"), snapshotFile: join(ROOT, "ui", "data", "feed.json"), log });
let lastExport = null;

async function exportZip() {
    const status = await updater.status();
    const { buffer, files } = await zipDirectory(ROOT);
    const downloads = join(homedir(), "Downloads");
    const dir = existsSync(downloads) ? downloads : homedir();
    await mkdir(dir, { recursive: true });
    const path = join(dir, `ghe-academy-v${status.current}.zip`);
    await writeFile(path, buffer);
    lastExport = path;
    return { path, bytes: buffer.length, files: files.length, version: status.current };
}

function reveal(path) {
    const os = platform();
    const [cmd, args] = os === "darwin" ? ["open", ["-R", path]] : os === "win32" ? ["explorer.exe", [`/select,${path}`]] : ["xdg-open", [dirname(path)]];
    execFile(cmd, args, () => {});
}

async function shareInfo() {
    const s = await updater.status();
    return {
        version: s.current,
        webUrl: s.webUrl,
        repo: `https://github.com/${s.repo}`,
        releaseZip: RELEASE_ZIP,
        installMac: `mkdir -p ~/.copilot/extensions && curl -fsSL ${RELEASE_ZIP} -o /tmp/ghe-academy.zip && unzip -oq /tmp/ghe-academy.zip -d ~/.copilot/extensions`,
        installWindows: `$d="$HOME\\.copilot\\extensions"; New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest ${RELEASE_ZIP} -OutFile "$env:TEMP\\ghe-academy.zip"; Expand-Archive -Force "$env:TEMP\\ghe-academy.zip" $d`,
        askCopilot: `Install the GHE Academy canvas: download ${RELEASE_ZIP}, unzip it into my Copilot extensions folder (~/.copilot/extensions), then reload extensions and open the ghe-academy canvas.`,
    };
}

async function routes({ req, res, path, url, method }) {
    if (method === "GET" && (path === "/api/meta" || path === "/api/update")) {
        sendJson(res, 200, { ...(await updater.status()), modules: MODULES.length, lessons: MODULES.reduce((a, m) => a + m.lessons.length, 0), local: true });
        return true;
    }
    if (method === "GET" && path === "/api/feed") {
        sendJson(res, 200, await feed.get({ force: url.searchParams.get("refresh") === "1" }));
        return true;
    }
    if (method === "GET" && path === "/api/share") {
        sendJson(res, 200, await shareInfo());
        return true;
    }
    if (method !== "POST") return false;
    const body = await readBody(req);
    if (path === "/api/update/check") {
        const result = await updater.check({ apply: body.install === true ? true : undefined, includeEngine: body.install === true });
        sendJson(res, 200, { result, status: await updater.status() });
        return true;
    }
    if (path === "/api/settings") {
        await updater.setSettings({ autoUpdate: body.autoUpdate });
        sendJson(res, 200, await updater.status());
        return true;
    }
    if (path === "/api/export") {
        sendJson(res, 200, await exportZip());
        return true;
    }
    if (path === "/api/reveal") {
        if (!lastExport) sendJson(res, 404, { error: "Nothing exported yet" });
        else { reveal(lastExport); sendJson(res, 200, { ok: true }); }
        return true;
    }
    return false;
}

const academy = createAcademyServer({ sendPrompt: (prompt) => session.send({ prompt }), log, routes });
const updater = createUpdater({ root: ROOT, artifactDir: ARTIFACT_DIR, log, broadcast: (e) => academy.broadcast(e) });

session = await joinSession({
    canvases: {
        definitions: [
            createCanvas({
                id: "ghe-academy",
                displayName: "GitHub Enterprise Academy",
                description: "Learn-as-you-go GitHub Enterprise course for Solutions Engineers: licensing, identity, policies, GHAS, budgets, Copilot and more, with interactive diagrams and quizzes.",
                inputSchema: TARGET_SCHEMA,
                actions: [
                    {
                        name: "list_modules",
                        description: "List every module with its lessons, ids and estimated minutes.",
                        handler: async () =>
                            MODULES.map((m) => ({ id: m.id, title: m.title, minutes: m.time, summary: m.summary, lessons: m.lessons.map((l, i) => ({ number: i + 1, title: l.title })) })),
                    },
                    {
                        name: "go_to",
                        description: "Navigate the open academy panel to a module, lesson or page.",
                        inputSchema: TARGET_SCHEMA,
                        handler: async (ctx) => {
                            const route = routeFor(ctx.input || {});
                            academy.broadcast({ type: "navigate", route }, ctx.instanceId);
                            return { route };
                        },
                    },
                    {
                        name: "get_progress",
                        description: "Summarize the learner's saved progress: lessons, quizzes and flashcards.",
                        handler: async () => progressSummary(),
                    },
                    {
                        name: "check_for_updates",
                        description: "Check GitHub for a newer version of the academy. Content updates install automatically; set install to true to also install engine (Node) changes the learner approved.",
                        inputSchema: { type: "object", additionalProperties: false, properties: { install: { type: "boolean" } } },
                        handler: async (ctx) => {
                            const result = await updater.check({ apply: ctx.input?.install ? true : undefined, includeEngine: Boolean(ctx.input?.install) });
                            return { result, status: await updater.status() };
                        },
                    },
                    {
                        name: "get_whats_new",
                        description: "Recent GitHub Changelog entries tagged with the academy modules they affect, plus the installed version's release notes.",
                        inputSchema: {
                            type: "object",
                            additionalProperties: false,
                            properties: {
                                days: { type: "integer", minimum: 1, maximum: 120, description: "Look-back window (default 14)" },
                                module: { type: "string", description: "Only entries tagged with this module id" },
                                refresh: { type: "boolean", description: "Fetch the live feed first" },
                            },
                        },
                        handler: async (ctx) => {
                            const { days = 14, module, refresh } = ctx.input || {};
                            const data = await feed.get({ force: Boolean(refresh) });
                            const cutoff = Date.now() - days * 864e5;
                            const items = data.items.filter((i) => Date.parse(i.date) >= cutoff && (!module || i.modules.includes(module)));
                            const status = await updater.status();
                            return { version: status.current, factsChecked: status.factsChecked, notes: status.notes, fetchedAt: data.fetchedAt, count: items.length, items: items.slice(0, 50) };
                        },
                    },
                    {
                        name: "share_info",
                        description: "Links and commands for sharing the academy: the public web edition, the downloadable release zip and install commands.",
                        handler: async () => shareInfo(),
                    },
                    {
                        name: "export_zip",
                        description: "Save a zip of the installed academy to the user's Downloads folder so it can be shared directly.",
                        handler: async () => exportZip(),
                    },
                    {
                        name: "reset_progress",
                        description: "Clear lesson, quiz and flashcard progress (keeps display preferences).",
                        inputSchema: { type: "object", additionalProperties: false, required: ["confirm"], properties: { confirm: { const: true } } },
                        handler: async () => {
                            const prev = await readProgress();
                            await writeProgress({ version: 1, lessons: {}, quiz: {}, cards: {}, last: null, prefs: { theme: prev.prefs?.theme } });
                            academy.broadcast({ type: "reload", message: "Progress reset" });
                            return { reset: true };
                        },
                    },
                ],
                open: async (ctx) => {
                    const route = routeFor(ctx.input || {});
                    const { url } = await academy.ensureServer();
                    open.add(ctx.instanceId);
                    return { url: `${url}?instance=${encodeURIComponent(ctx.instanceId)}${route}`, title: "GitHub Enterprise Academy" };
                },
                onClose: async (ctx) => {
                    open.delete(ctx.instanceId);
                    await academy.closeIfIdle(open.size);
                },
            }),
        ],
    },
});

updater.start().catch((err) => log(`ghe-academy: updater did not start: ${err.message}`, { level: "warning", ephemeral: true }));
