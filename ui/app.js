import { MODULES, GLOSSARY, CHEATSHEET } from "./content/index.mjs";
import { DIAGRAMS } from "./diagrams.js";
import { ic, esc, md, RM } from "./util.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const shell = $("#shell"), side = $("#side"), main = $("#main"), view = $("#view"), toastEl = $("#toast");
const INSTANCE = new URLSearchParams(location.search).get("instance") || "";
const LS_KEY = "ghe-academy-progress";
// Inside the Copilot app the page is served by the extension on loopback; the
// public web edition (GitHub Pages) is static, so it reads JSON files instead.
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
const REPO_URL = "https://github.com/RizzosDemoOrg/ghe-academy";
const RELEASE_ZIP = `${REPO_URL}/releases/latest/download/ghe-academy.zip`;
const INSTALL_URL = `${REPO_URL}/tree/main`;
const GIST_URL = "https://gist.github.com/RizvanRashik/44e93c8f24cf6c9f1a5286aa50b8e14c";
const PAGES_URL = "https://rizzosdemoorg.github.io/ghe-academy/";
const TITLE = "Everything a Solutions Engineer needs to know about GitHub Enterprise";
let META = null;
let FEED = { items: [], fetchedAt: null };
let LIVE_UPDATE = null;
const LETTERS = "ABCDEFGH";

// ---------- progress ----------
// In the Copilot app, progress lives in a file on disk (artifacts/progress.json)
// so it survives restarts even though the loopback port (and so the browser
// storage origin) changes each time. The web edition keeps it in localStorage.
const EMPTY = () => ({ version: 1, lessons: {}, quiz: {}, cards: {}, last: "", prefs: {}, resetAt: null, updatedAt: null });
let P = EMPTY();
let saveTimer = 0;
let savePending = false;

const hasProgress = (p) => ["lessons", "quiz", "cards"].some((k) => Object.keys(p?.[k] || {}).length);
function readLocal() {
  try { return { ...EMPTY(), ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") }; } catch { return EMPTY(); }
}
async function loadProgress() {
  if (!LOCAL) { P = readLocal(); P.prefs ||= {}; return; }
  try {
    const r = await fetch("api/progress", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    P = { ...EMPTY(), ...(await r.json()) };
    // Adopt a browser copy only when the file is empty and that copy was
    // saved after the last reset, so a reset never comes back.
    const ls = readLocal();
    if (!hasProgress(P) && hasProgress(ls) && (!P.resetAt || (ls.updatedAt && ls.updatedAt > P.resetAt))) {
      P = { ...ls, resetAt: P.resetAt, prefs: { ...ls.prefs, ...P.prefs } };
      save();
    }
  } catch {
    P = readLocal();
  }
  P.prefs ||= {};
}
function postProgress(keepalive = false) {
  savePending = false;
  return fetch("api/progress", { method: "POST", keepalive, headers: { "Content-Type": "application/json" }, body: JSON.stringify(P) }).catch(() => {});
}
function save() {
  P.updatedAt = new Date().toISOString();
  try { localStorage.setItem(LS_KEY, JSON.stringify(P)); } catch {}
  clearTimeout(saveTimer);
  if (!LOCAL) return;
  savePending = true;
  saveTimer = setTimeout(postProgress, 250);
}
// Flush a pending save if the panel closes inside the debounce window.
addEventListener("pagehide", () => { if (savePending) { clearTimeout(saveTimer); postProgress(true); } });

async function resetProgress() {
  clearTimeout(saveTimer);
  savePending = false;
  if (LOCAL) {
    const r = await fetch("api/progress/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from: INSTANCE }) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    P = { ...EMPTY(), ...(await r.json()) };
  } else {
    P = { ...EMPTY(), prefs: P.prefs, resetAt: new Date().toISOString() };
  }
  P.prefs ||= {};
  try { localStorage.setItem(LS_KEY, JSON.stringify(P)); } catch {}
  QA = null;
  FC = null;
}

function confirmReset() {
  const prev = document.activeElement;
  const box = document.createElement("div");
  box.className = "modal-scrim";
  box.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="rsT" aria-describedby="rsD">
    <span class="modal-ic">${ic("history")}</span>
    <h2 id="rsT">Reset your progress?</h2>
    <p id="rsD">This clears <b>${doneLessons()} completed lesson${doneLessons() === 1 ? "" : "s"}</b>, <b>${Object.keys(P.quiz || {}).length} quiz answer${Object.keys(P.quiz || {}).length === 1 ? "" : "s"}</b> and <b>${Object.keys(P.cards || {}).length} known flashcard${Object.keys(P.cards || {}).length === 1 ? "" : "s"}</b>${LOCAL ? "" : " in this browser"}. Your theme stays the same. This can't be undone.</p>
    <div class="modal-actions">
      <button class="btn" type="button" data-m="cancel">Keep my progress</button>
      <button class="btn btn-danger" type="button" data-m="ok">${ic("history")}Reset progress</button>
    </div>
  </div>`;
  const close = () => { box.remove(); document.removeEventListener("keydown", onKey, true); prev?.focus?.(); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Tab") {
      const f = $$("button", box), i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  box.addEventListener("click", async (e) => {
    if (e.target === box || e.target.closest("[data-m=cancel]")) return close();
    const ok = e.target.closest("[data-m=ok]");
    if (!ok) return;
    ok.disabled = true;
    try {
      await resetProgress();
      close();
      location.hash === "#/home" ? render() : (location.hash = "#/home");
      toast("Progress reset. Fresh start!", "history");
    } catch (err) {
      ok.disabled = false;
      toast(`Couldn't reset: ${err.message}`, "alert");
    }
  });
  document.addEventListener("keydown", onKey, true);
  document.body.append(box);
  $("[data-m=cancel]", box).focus();
}

async function getJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function loadMeta() {
  try {
    const m = await getJson(LOCAL ? "api/meta" : "meta.json");
    META = LOCAL ? m : { ...m, current: m.version, local: false };
  } catch { META ||= null; }
}
async function loadFeed(force = false) {
  try {
    const data = await getJson(LOCAL ? `api/feed${force ? "?refresh=1" : ""}` : "data/feed.json");
    if (Array.isArray(data.items)) FEED = data;
    return data;
  } catch (err) { return { error: err.message }; }
}
async function postJson(url, body = {}) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const ta = Object.assign(document.createElement("textarea"), { value: text });
  ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  ta.remove();
  return ok;
}

// ---------- derived data ----------
const QUIZZES = MODULES.flatMap((m) =>
  m.lessons.flatMap((l, li) => l.blocks.map((b, bi) => (b.t === "quiz" ? { ...b, key: `${m.id}/${l.id}/${bi}`, mod: m, li } : null)).filter(Boolean))
);
const lessonKey = (m, l) => `${m.id}/${l.id}`;
const modDone = (m) => m.lessons.filter((l) => P.lessons[lessonKey(m, l)]).length;
const modComplete = (m) => modDone(m) === m.lessons.length;
const totalLessons = MODULES.reduce((a, m) => a + m.lessons.length, 0);
const doneLessons = () => MODULES.reduce((a, m) => a + modDone(m), 0);
const totalMinutes = MODULES.reduce((a, m) => a + (m.time || 0), 0);
const quizRight = () => QUIZZES.filter((q) => P.quiz[q.key] === true).length;
const modById = (id) => MODULES.find((m) => m.id === id);
const DAY = 864e5;
const recent = (days, modId) => FEED.items.filter((i) => Date.now() - Date.parse(i.date) <= days * DAY && (!modId || i.modules?.includes(modId)));
const unseenCount = () => FEED.items.filter((i) => !P.prefs.feedSeen || i.date > P.prefs.feedSeen).length;
const fmtDay = (iso) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const fmtMonth = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "");
function ago(iso) {
  if (!iso) return "never";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
const TYPE_STYLE = { Release: ["rocket", "t-release"], Improvement: ["sparkle-fill", "t-improve"], Retired: ["alert", "t-retired"], Announcement: ["megaphone", "t-announce"] };

// ---------- theme ----------
function hostDark() {
  const a = document.documentElement.getAttribute("data-color-mode") || document.body?.getAttribute("data-color-mode");
  if (a === "dark") return true;
  if (a === "light") return false;
  const tone = document.documentElement.getAttribute("data-theme-tone");
  if (tone === "dark" || tone === "light") return tone === "dark";
  return matchMedia("(prefers-color-scheme: dark)").matches;
}
function applyTheme() {
  const t = P.prefs.theme || "auto";
  const dark = t === "dark" || (t === "auto" && hostDark());
  document.documentElement.classList.toggle("dark", dark);
  const btn = $("#themeBtn");
  if (btn) { btn.innerHTML = ic(dark ? "sun" : "moon"); btn.title = dark ? "Switch to light mode" : "Switch to dark mode"; }
}
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-color-mode", "data-theme-tone"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

// ---------- feedback ----------
let toastTimer = 0;
function toast(msg, icon = "check-circle-fill") {
  toastEl.innerHTML = `${ic(icon)}<span>${esc(msg)}</span>`;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}
function confetti(n = 90) {
  if (RM()) return;
  const colors = ["#2da160", "#57c785", "#a7e3be", "#1f7a4a", "#f4c15b", "#6fc3b2"];
  const box = document.createElement("div");
  box.className = "confetti";
  box.innerHTML = Array.from({ length: n }, () => {
    const x = (Math.random() * 2 - 1) * 180;
    return `<i style="left:${Math.random() * 100}%;background:${colors[(Math.random() * colors.length) | 0]};--x:${x}px;--r:${360 + Math.random() * 720}deg;--d:${1.4 + Math.random() * 1.6}s;animation-delay:${Math.random() * 0.4}s"></i>`;
  }).join("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3800);
}

// ---------- rings ----------
function ring(frac, label) {
  const r = 19, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 46 46" aria-hidden="true"><circle class="bgc" cx="23" cy="23" r="${r}"/><circle class="fgc" cx="23" cy="23" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - frac)).toFixed(2)}"/><text x="23" y="23">${esc(label)}</text></svg>`;
}

// ---------- sidebar ----------
const REVISE = [
  ["glossary", "Glossary", "book"],
  ["flashcards", "Flashcards", "iterations"],
  ["quiz", "Quiz arena", "trophy"],
  ["cheatsheet", "Cheat sheet", "file-badge"],
];
function renderSide(route) {
  const pct = doneLessons() / totalLessons;
  const activeMod = route.name === "module" || route.name === "lesson" ? route.mod?.id : "";
  side.innerHTML = `
    <a class="brand" href="#/home" aria-label="${TITLE}: home" title="${TITLE}">
      <span class="brand-logo">
        <svg class="brand-octo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1C5.923 1 1 5.923 1 12c0 4.867 3.149 8.979 7.521 10.436.55.096.756-.233.756-.522 0-.262-.013-1.128-.013-2.049-2.764.509-3.479-.674-3.699-1.292-.124-.317-.66-1.293-1.127-1.554-.385-.207-.936-.715-.014-.729.866-.014 1.485.797 1.691 1.128.99 1.663 2.571 1.196 3.204.907.096-.715.385-1.196.701-1.471-2.448-.275-5.005-1.224-5.005-5.432 0-1.196.426-2.186 1.128-2.956-.111-.275-.496-1.402.11-2.915 0 0 .921-.288 3.024 1.128a10.193 10.193 0 0 1 2.75-.371c.936 0 1.871.123 2.75.371 2.104-1.43 3.025-1.128 3.025-1.128.605 1.513.221 2.64.111 2.915.701.77 1.127 1.747 1.127 2.956 0 4.222-2.571 5.157-5.019 5.432.399.344.743 1.004.743 2.035 0 1.471-.014 2.654-.014 2.94 0 .289.206.632.756.522C19.851 20.979 23 16.854 23 12c0-6.077-4.922-11-11-11Z"/></svg>
        <span class="brand-word" aria-hidden="true">GitHub</span>
      </span>
    </a>
    <div class="side-progress">
      <div class="row"><span>Your progress</span><span>${Math.round(pct * 100)}%</span></div>
      <div class="bar"><i style="--p:${pct}"></i></div>
      <div class="row" style="margin-top:6px;font-weight:500"><span>${doneLessons()} / ${totalLessons} lessons</span><span>${quizRight()} / ${QUIZZES.length} quizzes</span></div>
      <div class="side-progress-foot"><span title="${LOCAL ? "Saved to your Copilot folder, so it survives restarts" : "Saved in this browser"}">${ic("check-circle")}Saved automatically</span><button type="button" class="link-btn" id="resetBtn">${ic("history")}Reset</button></div>
    </div>
    <nav class="side-nav">
      <a class="nav-item ${route.name === "home" ? "active" : ""}" href="#/home"><span class="nav-num">${ic("home")}</span><span class="nav-text">Welcome</span></a>
      <div class="nav-label">Learning path</div>
      ${MODULES.map((m, i) => {
        const d = modDone(m), done = d === m.lessons.length;
        return `<a class="nav-item ${m.id === activeMod ? "active" : ""} ${done ? "done" : ""}" href="#/m/${m.id}">
          <span class="nav-num">${done ? ic("check") : i + 1}</span>
          <span class="nav-text">${esc(m.title)}<div class="nav-mini">${d}/${m.lessons.length} lessons · ${m.time} min</div></span></a>`;
      }).join("")}
      <div class="nav-label">Revise</div>
      ${REVISE.map(([id, t, icon]) => `<a class="nav-item ${route.name === id ? "active" : ""}" href="#/${id}"><span class="nav-num">${ic(icon)}</span><span class="nav-text">${t}</span></a>`).join("")}
      <div class="nav-label">Stay current</div>
      <a class="nav-item ${route.name === "whatsnew" ? "active" : ""}" href="#/whatsnew"><span class="nav-num">${ic("rss")}</span><span class="nav-text">What's new</span>${unseenCount() ? `<span class="nav-badge" title="New GitHub changelog entries">${Math.min(unseenCount(), 99)}</span>` : ""}</a>
      <a class="nav-item ${route.name === "share" ? "active" : ""}" href="#/share"><span class="nav-num">${ic("share")}</span><span class="nav-text">Share & download</span></a>
    </nav>
    <div class="side-foot">
      <button class="icon-btn" id="themeBtn" type="button" aria-label="Toggle theme"></button>
      <a class="icon-btn" href="https://docs.github.com/en/enterprise-cloud@latest" target="_blank" rel="noopener" title="GitHub Enterprise Cloud docs" aria-label="GitHub docs">${ic("link-external")}</a>
      <a class="side-ver" href="#/whatsnew" title="Version and update status">${META ? `v${esc(META.current)} · Facts checked<br>${esc(fmtMonth(META.factsChecked) || "Dec 2026")}` : "Facts checked<br>Dec 2026"}</a>
    </div>`;
  $("#resetBtn").onclick = confirmReset;
  $("#themeBtn").onclick = () => {
    const dark = document.documentElement.classList.contains("dark");
    P.prefs.theme = dark ? "light" : "dark";
    save();
    applyTheme();
  };
  applyTheme();
  const act = $(".nav-item.active", side);
  if (act) act.scrollIntoView({ block: "nearest" });
}

// ---------- hero ----------
const hero = ({ crumbs = [], icon, title, lead = "", chips = [] }) => `
  <header class="hero">
    <div class="blob b1"></div><div class="blob b2"></div>
    <div class="hero-inner">
      <div class="crumbs">${[["#/home", "Academy"], ...crumbs].map(([h, t], i, a) => (h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join(`<span>${ic("chevron-right")}</span>`)}</div>
      <div class="hero-top">${icon ? `<div class="hero-icon">${ic(icon)}</div>` : ""}<h1>${esc(title)}</h1></div>
      ${lead ? `<p class="lead" style="margin-top:12px">${md(lead)}</p>` : ""}
      ${chips.length ? `<div class="chips">${chips.map(([icon2, t, g]) => `<span class="chip ${g ? "green" : ""}">${ic(icon2)}${esc(t)}</span>`).join("")}</div>` : ""}
    </div>
  </header>`;

const ATTRIB = `<div class="attrib">Screenshots from <a href="https://docs.github.com" target="_blank" rel="noopener">GitHub Docs</a> (CC BY 4.0). Icons: <a href="https://primer.style/octicons" target="_blank" rel="noopener">Primer Octicons</a> (MIT). Typeface: Mona Sans (OFL). Prices are list prices for learning — always confirm with current GitHub pricing.</div>`;

// ---------- home ----------
function renderHome() {
  const next = P.last && P.last !== "#/home" ? P.last : "";
  const firstOpen = MODULES.find((m) => !modComplete(m)) || MODULES[0];
  const sats = ["shield-lock", "copilot", "workflow", "passkey-fill", "credit-card", "law", "server", "people"];
  const pct = doneLessons() / totalLessons;
  return `
  <header class="hero home-hero">
    <div class="blob b1"></div><div class="blob b2"></div>
    <div class="hero-inner">
      <div>
        <span class="chip green">${ic("mortar-board")}Learn as you go · ${MODULES.length} modules</span>
        <h1 style="margin-top:14px">Everything a Solutions Engineer needs to know about <span style="color:var(--g6)">GitHub Enterprise</span></h1>
        <p class="lead">Short, friendly lessons with real screenshots, interactive diagrams and quick checks — from licensing and identity to Advanced Security, policies, budgets and Copilot.</p>
        <div class="chips" style="margin-top:20px">
          <a class="btn btn-primary" href="${next || `#/m/${firstOpen.id}`}">${ic(next ? "play" : "rocket")}${next ? "Continue where you left off" : "Start learning"}</a>
          <a class="btn" href="#/cheatsheet">${ic("file-badge")}Cheat sheet</a>
        </div>
      </div>
      <div class="orbit" aria-hidden="true">
        <div class="ring-path"></div><div class="ring-path r2"></div>
        <div class="core">${ic("mark-github")}</div>
        ${sats.map((s, i) => `<div class="sat" style="--dur:32s;--delay:${(-(i / sats.length) * 32).toFixed(2)}s">${ic(s)}</div>`).join("")}
      </div>
    </div>
  </header>
  <div class="page page-enter">
    <div class="stats">
      <div class="stat reveal"><span class="s-ic">${ic("goal")}</span><div class="v">${Math.round(pct * 100)}%</div><div class="l">Course complete</div></div>
      <div class="stat reveal"><span class="s-ic">${ic("book")}</span><div class="v">${doneLessons()}<small style="font-size:15px;color:var(--muted)">/${totalLessons}</small></div><div class="l">Lessons done</div></div>
      <div class="stat reveal"><span class="s-ic">${ic("trophy")}</span><div class="v">${quizRight()}<small style="font-size:15px;color:var(--muted)">/${QUIZZES.length}</small></div><div class="l">Quiz answers right</div></div>
      <div class="stat reveal"><span class="s-ic">${ic("hourglass")}</span><div class="v">${Math.round(totalMinutes / 6) / 10}h</div><div class="l">Total learning time</div></div>
    </div>
    ${latestStrip()}
    <div class="section-title"><h2>How this works</h2><span>Bite-sized, in order, at your pace</span></div>
    <div class="how">
      <div class="how-card reveal"><div class="n">${ic("book")}</div><b>Read a short lesson</b><span>Plain-English explanations with analogies, real GitHub screenshots and "say this to a customer" tips.</span></div>
      <div class="how-card reveal"><div class="n">${ic("zap")}</div><b>Play with the diagram</b><span>Click, drag and toggle to see how seats, policies, identity and budgets actually behave.</span></div>
      <div class="how-card reveal"><div class="n">${ic("check-circle")}</div><b>Check yourself</b><span>A quick question per lesson, then flashcards and a quiz arena to lock it in. Progress saves automatically.</span></div>
    </div>
    <div class="section-title"><h2>Your learning path</h2><span>${MODULES.length} modules · ${totalLessons} lessons</span></div>
    <div class="path">
      ${MODULES.map((m, i) => {
        const d = modDone(m), f = d / m.lessons.length, fresh = recent(14, m.id).length;
        return `<button class="mod-card reveal ${f === 1 ? "complete" : ""}" data-go="#/m/${m.id}" type="button">
          <div class="mi">${ic(f === 1 ? "check" : m.icon)}</div>
          <div><div class="mt">${i + 1}. ${esc(m.title)}</div><div class="ms">${md(m.summary)}</div>
            <div class="mmeta"><span>${ic("hourglass")} ${m.time} min</span><span>${ic("list-unordered")} ${m.lessons.length} lessons</span>${fresh ? `<span class="new-chip" title="GitHub changelog entries in the last 14 days">${ic("broadcast")} ${fresh} new</span>` : ""}</div></div>
          ${ring(f, f === 1 ? "✓" : `${Math.round(f * 100)}%`)}
        </button>`;
      }).join("")}
    </div>
    ${ATTRIB}
  </div>`;
}

// ---------- module overview ----------
function renderModule(m) {
  const i = MODULES.indexOf(m);
  const quizzes = QUIZZES.filter((q) => q.mod === m).length;
  const firstTodo = Math.max(0, m.lessons.findIndex((l) => !P.lessons[lessonKey(m, l)]));
  const d = modDone(m);
  return `${hero({
    crumbs: [["", `Module ${i + 1}`]],
    icon: m.icon,
    title: m.title,
    lead: m.summary,
    chips: [["hourglass", `${m.time} min`, true], ["list-unordered", `${m.lessons.length} lessons`], ["question", `${quizzes} quick checks`], ...(d ? [["check-circle", `${d}/${m.lessons.length} done`, true]] : [])],
  })}
  <div class="page page-enter">
    <div class="section-title"><h2>What you'll be able to do</h2></div>
    <div class="outcomes">${(m.outcomes || []).map((o) => `<div class="outcome reveal">${ic("check-circle-fill")}<span>${md(o)}</span></div>`).join("")}</div>
    <div class="section-title"><h2>Lessons</h2><span>Tap any lesson to jump in</span></div>
    <div class="lesson-list">
      ${m.lessons.map((l, li) => {
        const done = P.lessons[lessonKey(m, l)];
        const diagrams = l.blocks.filter((b) => b.t === "diagram").length, shots = l.blocks.filter((b) => b.t === "shot").length;
        return `<button type="button" class="lesson-row reveal ${done ? "done" : ""}" data-go="#/m/${m.id}/${li}">
          <span class="ln">${done ? ic("check") : li + 1}</span><span class="lt">${esc(l.title)}</span>
          <span class="lm">${[diagrams ? `${diagrams} diagram${diagrams > 1 ? "s" : ""}` : "", shots ? `${shots} screenshot${shots > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ")}</span>${ic("chevron-right")}
        </button>`;
      }).join("")}
    </div>
    ${moduleRecent(m)}
    <div class="lesson-foot">
      ${i > 0 ? `<a class="btn btn-ghost" href="#/m/${MODULES[i - 1].id}">${ic("arrow-left")}${esc(MODULES[i - 1].title)}</a>` : ""}
      <span class="spacer"></span>
      <a class="btn btn-primary" href="#/m/${m.id}/${firstTodo}">${ic("play")}${d === 0 ? "Start module" : d === m.lessons.length ? "Review module" : "Continue"}</a>
    </div>
  </div>`;
}

// ---------- blocks ----------
const CALLOUT_ICONS = { tip: "light-bulb", analogy: "heart", warn: "alert", talk: "comment-discussion", ask: "question", new: "sparkle-fill" };
const cell = (c) => (c === "✓" ? `<span class="yes">✓</span>` : c === "—" || c === "-" ? `<span class="no">—</span>` : md(c));
function highlight(src) {
  return esc(src)
    .split("\n")
    .map((line) => {
      let code = line, comment = "";
      const m = line.match(/(^|\s)(#\s.*|#$)/);
      if (m) { code = line.slice(0, m.index + m[1].length); comment = `<span class="c">${line.slice(m.index + m[1].length)}</span>`; }
      code = code.replace(/^(\s*-?\s*)([A-Za-z_][\w.-]*)(:)(?=\s|$)/, '$1<span class="k">$2</span>$3').replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, '<span class="s">$1</span>');
      return code + comment;
    })
    .join("\n");
}

function renderBlock(b, ctx) {
  switch (b.t) {
    case "p": return `<p>${md(b.x)}</p>`;
    case "h": return `<h2>${md(b.x)}</h2>`;
    case "list": { const tag = b.ordered ? "ol" : "ul"; return `<${tag}>${b.items.map((x) => `<li>${md(x)}</li>`).join("")}</${tag}>`; }
    case "keys": return `<div class="keypoints"><h4>${ic("goal")}Key takeaways</h4><ul>${b.items.map((x) => `<li>${ic("check-circle-fill")}<span>${md(x)}</span></li>`).join("")}</ul></div>`;
    case "terms": return `<div class="terms">${b.items.map(([t, d]) => `<div class="term"><b>${md(t)}</b><span>${md(d)}</span></div>`).join("")}</div>`;
    case "table": return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${b.head.map((h) => `<th>${md(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    case "shot": return `<figure class="shot">
        <div class="shot-bar"><i></i><i></i><i></i><span class="url">${esc(b.url || "github.com")}</span></div>
        <div class="shot-img" role="button" tabindex="0" aria-label="Enlarge screenshot"><img src="shots/${esc(b.src)}.png" data-fallback="${PAGES_URL}shots/${esc(b.src)}.png" alt="${esc(String(b.cap).replace(/\*\*|`/g, ""))}" loading="lazy"><span class="zoom">${ic("search")}Click to zoom</span></div>
        <figcaption><span>${md(b.cap)}</span>${b.doc ? `<span class="src">Source: <a href="${esc(b.doc)}" target="_blank" rel="noopener">GitHub Docs</a> · CC BY 4.0</span>` : ""}</figcaption>
      </figure>`;
    case "diagram": return `<div class="diagram"><div class="diagram-head"><span class="dh-icon">${ic("zap")}</span><b>${esc(b.title)}</b><span class="hint">${ic("sparkle-fill")}${esc(b.hint || "Interactive")}</span></div><div class="diagram-body" data-dg="${esc(b.id)}"></div></div>`;
    case "quiz": return quizHtml(b, ctx.key);
    case "checklist": {
      const on = new Set(P.prefs.check?.[b.id] || []);
      return `<div class="checklist" data-check="${esc(b.id)}">${b.items.map((x, i) => `<button type="button" class="chk ${on.has(i) ? "on" : ""}" data-i="${i}"><span class="bx">${ic("check")}</span><span>${md(x)}</span></button>`).join("")}</div>`;
    }
    case "flips": return `<div class="flips">${b.items.map((f) => `<button type="button" class="flip" aria-label="Flip card: ${esc(f.front)}"><div class="fi"><div class="ff"><b>${md(f.front)}</b><small>${f.sub ? `${esc(f.sub)} · ` : ""}${ic("sync")}tap to flip</small></div><div class="fb">${md(f.back)}</div></div></button>`).join("")}</div>`;
    case "code": return `<div class="codeblock"><div class="cb-head">${ic("file-code")}<span>${esc(b.label || "Example")}</span><button type="button" class="cb-copy">${ic("copy")}Copy</button></div><pre><code>${highlight(b.x)}</code></pre></div>`;
    case "callout": {
      const body = Array.isArray(b.x) ? `<ul>${b.x.map((x) => `<li>${md(x)}</li>`).join("")}</ul>` : `<p>${md(b.x)}</p>`;
      return `<div class="callout ${esc(b.k)}"><div class="ci">${ic(CALLOUT_ICONS[b.k] || "info")}</div><div><div class="ct">${esc(b.title)}</div><div class="cbody">${body}</div></div></div>`;
    }
    default: return "";
  }
}

function quizHtml(q, key, { arena = false } = {}) {
  const solved = !arena && P.quiz[key] === true;
  return `<div class="quiz" data-quiz="${esc(key)}" data-a="${q.a}" ${arena ? 'data-arena="1"' : ""}>
    <div class="quiz-head">${ic("question")}${arena ? `${esc(q.mod.title)}` : "Quick check"}${solved ? `<span class="mod-badge" style="margin-left:auto">${ic("check")}Answered</span>` : ""}</div>
    <div class="quiz-q">${md(q.q)}</div>
    <div class="quiz-opts">${q.opts.map((o, i) => `<button type="button" class="opt ${solved && i === q.a ? "correct" : ""}" data-i="${i}" ${solved ? "disabled" : ""}><span class="letter">${LETTERS[i]}</span><span>${md(o)}</span></button>`).join("")}</div>
    <div class="quiz-why-slot">${solved ? `<div class="quiz-why"><b>Why:</b> ${md(q.why)}</div>` : ""}</div>
  </div>`;
}

// ---------- lesson ----------
function renderLesson(m, li) {
  const l = m.lessons[li], i = MODULES.indexOf(m);
  const done = !!P.lessons[lessonKey(m, l)];
  const last = li === m.lessons.length - 1;
  const nextHref = !last ? `#/m/${m.id}/${li + 1}` : MODULES[i + 1] ? `#/m/${MODULES[i + 1].id}` : "#/quiz";
  const nextLabel = !last ? "Next lesson" : MODULES[i + 1] ? `Next module: ${MODULES[i + 1].title}` : "Finish in the quiz arena";
  return `${hero({ crumbs: [[`#/m/${m.id}`, `${i + 1}. ${m.title}`], ["", `Lesson ${li + 1}`]], icon: m.icon, title: l.title })}
  <div class="page page-enter">
    <div class="stepper" aria-label="Lessons in this module">${m.lessons.map((x, k) => `<button type="button" class="step-dot ${k === li ? "current" : P.lessons[lessonKey(m, x)] ? "done" : ""}" data-go="#/m/${m.id}/${k}" title="${esc(x.title)}" aria-label="Lesson ${k + 1}: ${esc(x.title)}"></button>`).join("")}</div>
    <div class="lesson-kicker">Lesson ${li + 1} of ${m.lessons.length} · ${esc(m.title)}</div>
    <article class="prose" style="margin-top:14px">
      ${l.blocks.map((b, bi) => `<div class="block reveal">${renderBlock(b, { key: `${m.id}/${l.id}/${bi}` })}</div>`).join("")}
    </article>
    ${LOCAL ? `<form class="ask-box" id="askForm">
      <span class="ai">${ic("copilot")}</span>
      <input id="askInput" maxlength="600" placeholder="Still curious? Ask Copilot about “${esc(l.title)}”…" aria-label="Ask Copilot a question about this lesson">
      <button class="btn btn-sm" type="submit">${ic("arrow-right")}Ask</button>
    </form>` : ""}
    <div class="lesson-foot">
      ${li > 0 ? `<a class="btn btn-ghost" href="#/m/${m.id}/${li - 1}">${ic("arrow-left")}Previous</a>` : `<a class="btn btn-ghost" href="#/m/${m.id}">${ic("arrow-left")}Module overview</a>`}
      <span class="spacer"></span>
      <button type="button" class="btn ${done ? "" : "btn-primary"}" id="completeBtn" data-next="${nextHref}">${ic(done ? "check-circle-fill" : "check")}${done ? esc(nextLabel) : `Mark complete · ${esc(nextLabel)}`}</button>
    </div>
  </div>`;
}

function completeLesson(m, li) {
  const l = m.lessons[li];
  const wasComplete = modComplete(m);
  const k = lessonKey(m, l);
  if (!P.lessons[k]) {
    P.lessons[k] = true;
    save();
    if (!wasComplete && modComplete(m)) {
      confetti(doneLessons() === totalLessons ? 180 : 90);
      toast(doneLessons() === totalLessons ? "You finished the whole academy! 🎉" : `Module complete: ${m.title}`, "trophy");
    } else toast("Lesson complete — nice work!");
  }
}

// ---------- glossary ----------
function renderGlossary() {
  return `${hero({ crumbs: [["", "Glossary"]], icon: "book", title: "Glossary", lead: `${GLOSSARY.length} GitHub Enterprise terms in plain English. Each one links back to the module that explains it.` })}
  <div class="page page-enter">
    <label class="search">${ic("search")}<input id="glossSearch" placeholder="Search terms — try “EMU”, “seat” or “ruleset”" autocomplete="off"></label>
    <div class="gloss" id="glossList"></div>
  </div>`;
}
function fillGlossary(qs = "") {
  const q = qs.trim().toLowerCase();
  const items = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term)).filter((g) => !q || (g.term + " " + g.def).toLowerCase().includes(q));
  let letter = "";
  $("#glossList").innerHTML = items.length
    ? items.map((g) => {
        const L = g.term[0].toUpperCase(), head = L !== letter ? `<div class="letter-h">${(letter = L)}</div>` : "";
        const m = modById(g.mod);
        return `${head}<div class="gloss-item"><b>${esc(g.term)}</b><p>${md(g.def)}</p>${m ? `<a href="#/m/${m.id}">${ic("arrow-right")} ${esc(m.title)}</a>` : ""}</div>`;
      }).join("")
    : `<div class="empty">No terms match “${esc(qs)}”.</div>`;
}

// ---------- flashcards ----------
let FC = null;
function fcDeck(onlyLearning) {
  const all = GLOSSARY.map((g) => ({ ...g, k: g.term }));
  return onlyLearning ? all.filter((c) => !P.cards[c.k]) : all;
}
function renderFlashcards() {
  FC = { deck: fcDeck(false), i: 0, only: false };
  return `${hero({ crumbs: [["", "Flashcards"]], icon: "iterations", title: "Flashcards", lead: "Flip through every key term. Mark the ones you know and drill the rest. Keyboard: **Space** to flip, **← →** to move." })}
  <div class="page page-enter"><div class="fc-wrap" id="fcWrap"></div></div>`;
}
function drawFlashcard() {
  const wrap = $("#fcWrap");
  if (!wrap) return;
  const known = GLOSSARY.filter((g) => P.cards[g.term]).length;
  if (!FC.deck.length) {
    wrap.innerHTML = `<div class="score-card"><div class="big">${ic("trophy")}</div><h2>You know every card!</h2><p>${known} of ${GLOSSARY.length} terms marked as known.</p><button class="btn btn-primary" id="fcAll" type="button">${ic("undo")}Show all cards</button></div>`;
    $("#fcAll").onclick = () => { FC = { deck: fcDeck(false), i: 0, only: false }; drawFlashcard(); };
    return;
  }
  FC.i = (FC.i + FC.deck.length) % FC.deck.length;
  const c = FC.deck[FC.i], m = modById(c.mod), isKnown = !!P.cards[c.k];
  wrap.innerHTML = `
    <div class="seg" id="fcMode">${[["all", `All cards (${GLOSSARY.length})`], ["learning", `Still learning (${GLOSSARY.length - known})`]].map(([v, t]) => `<button type="button" data-v="${v}" class="${(FC.only ? "learning" : "all") === v ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="flashcard" id="fc" role="button" tabindex="0" aria-label="Flashcard, press space to flip">
      <div class="fc-inner">
        <div class="fc-face fc-front"><span class="fc-tag">${esc(m?.title || "Term")}</span><b>${esc(c.term)}</b></div>
        <div class="fc-face fc-back"><span class="fc-tag">Definition</span><div>${md(c.def)}</div></div>
      </div>
    </div>
    <div class="fc-controls">
      <button class="btn" type="button" id="fcPrev">${ic("arrow-left")}Prev</button>
      <span class="fc-count">${FC.i + 1} / ${FC.deck.length}</span>
      <button class="btn" type="button" id="fcNext">Next${ic("arrow-right")}</button>
    </div>
    <div class="fc-controls">
      <button class="btn btn-ghost btn-sm" type="button" id="fcShuffle">${ic("sync")}Shuffle</button>
      <button class="btn ${isKnown ? "" : "btn-primary"} btn-sm" type="button" id="fcKnow">${ic(isKnown ? "undo" : "check")}${isKnown ? "Mark as still learning" : "I know this one"}</button>
    </div>`;
  const card = $("#fc");
  card.onclick = () => card.classList.toggle("flipped");
  $("#fcPrev").onclick = () => { FC.i--; drawFlashcard(); };
  $("#fcNext").onclick = () => { FC.i++; drawFlashcard(); };
  $("#fcShuffle").onclick = () => { FC.deck.sort(() => Math.random() - 0.5); FC.i = 0; drawFlashcard(); toast("Shuffled", "sync"); };
  $("#fcKnow").onclick = () => {
    if (P.cards[c.k]) delete P.cards[c.k]; else P.cards[c.k] = true;
    save();
    if (FC.only && P.cards[c.k]) FC.deck.splice(FC.i, 1); else FC.i++;
    drawFlashcard();
  };
  $$("#fcMode button").forEach((b) => (b.onclick = () => { FC.only = b.dataset.v === "learning"; FC.deck = fcDeck(FC.only); FC.i = 0; drawFlashcard(); }));
}

// ---------- quiz arena ----------
let QA = null;
function renderArena() {
  return `${hero({ crumbs: [["", "Quiz arena"]], icon: "trophy", title: "Quiz arena", lead: `Test yourself with rounds of 10 questions drawn from all ${QUIZZES.length} quick checks — or focus on one module.` })}
  <div class="page page-enter"><div class="qa-filter" id="qaFilter"></div><div id="qaBody"></div></div>`;
}
function startArena(modId = QA?.modId || "") {
  const pool = QUIZZES.filter((q) => !modId || q.mod.id === modId).sort(() => Math.random() - 0.5).slice(0, 10);
  QA = { modId, pool, i: 0, score: 0, answered: false };
  $("#qaFilter").innerHTML = [["", "All modules"], ...MODULES.map((m) => [m.id, m.title])].map(([id, t]) => `<button type="button" class="chip ${id === modId ? "green" : ""}" data-mod="${id}" style="cursor:pointer">${esc(t)}</button>`).join("");
  $$("#qaFilter .chip").forEach((c) => (c.onclick = () => startArena(c.dataset.mod)));
  drawArena();
}
function drawArena() {
  const body = $("#qaBody");
  if (QA.i >= QA.pool.length) {
    const pct = QA.score / QA.pool.length;
    const msg = pct === 1 ? "Perfect round — you're customer-ready!" : pct >= 0.7 ? "Great job! Review the misses and go again." : "Good start — revisit the modules, then try another round.";
    body.innerHTML = `<div class="score-card page-enter"><div class="big">${QA.score}/${QA.pool.length}</div><h2 style="margin:6px 0">${msg}</h2><div class="chips" style="justify-content:center"><button class="btn btn-primary" id="qaAgain" type="button">${ic("sync")}New round</button>${QA.modId ? `<a class="btn" href="#/m/${QA.modId}">${ic("book")}Review module</a>` : ""}</div></div>`;
    $("#qaAgain").onclick = () => startArena(QA.modId);
    if (pct >= 0.8) confetti(70);
    return;
  }
  const q = QA.pool[QA.i];
  body.innerHTML = `
    <div class="row" style="display:flex;justify-content:space-between;font-size:13px;color:var(--muted);font-weight:600;margin-bottom:8px"><span>Question ${QA.i + 1} of ${QA.pool.length}</span><span>Score ${QA.score}</span></div>
    <div class="bar" style="margin-bottom:16px"><i style="--p:${QA.i / QA.pool.length}"></i></div>
    <div class="page-enter">${quizHtml(q, q.key, { arena: true })}</div>
    <div class="lesson-foot" style="margin-top:18px"><a class="btn btn-ghost btn-sm" href="#/m/${q.mod.id}/${q.li}">${ic("book")}Open the lesson</a><span class="spacer"></span><button class="btn btn-primary" id="qaNext" type="button" disabled>${QA.i === QA.pool.length - 1 ? "See score" : "Next question"}${ic("arrow-right")}</button></div>`;
  $("#qaNext").onclick = () => { QA.i++; QA.answered = false; drawArena(); };
}

// ---------- cheat sheet ----------
function renderCheat() {
  return `${hero({ crumbs: [["", "Cheat sheet"]], icon: "file-badge", title: "SE cheat sheet", lead: "The numbers and rules you'll be asked about most, on one page. List prices — always confirm current pricing before quoting." })}
  <div class="page page-enter">
    <div class="cheat">${CHEATSHEET.map((c) => `<div class="cheat-card reveal"><h4>${ic(c.icon || "info")}${esc(c.title)}</h4><ul>${c.items.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>`).join("")}</div>
    ${ATTRIB}
  </div>`;
}

// ---------- interactions (delegated) ----------
view.addEventListener("click", (e) => {
  const t = e.target;
  const go = t.closest("[data-go]");
  if (go) { location.hash = go.dataset.go; return; }

  const opt = t.closest(".opt");
  if (opt && !opt.disabled) return answer(opt);

  const flip = t.closest(".flip");
  if (flip) return flip.classList.toggle("on");

  const chk = t.closest(".chk");
  if (chk) {
    const id = chk.parentElement.dataset.check, i = +chk.dataset.i;
    chk.classList.toggle("on");
    P.prefs.check ||= {};
    const set = new Set(P.prefs.check[id] || []);
    chk.classList.contains("on") ? set.add(i) : set.delete(i);
    P.prefs.check[id] = [...set];
    save();
    const all = $$(".chk", chk.parentElement);
    if (all.every((c) => c.classList.contains("on"))) toast("Checklist complete!", "checklist");
    return;
  }

  const shotImg = t.closest(".shot-img");
  if (shotImg) return lightbox($("img", shotImg));

  const copy = t.closest(".cb-copy");
  if (copy) {
    const text = copy.closest(".codeblock").querySelector("code").textContent;
    copyText(text).then((ok) => toast(ok ? "Copied to clipboard" : "Copy not available here", ok ? "copy" : "alert"));
    return;
  }

  const complete = t.closest("#completeBtn");
  if (complete && ROUTE.name === "lesson") {
    completeLesson(ROUTE.mod, ROUTE.li);
    location.hash = complete.dataset.next;
  }
});
view.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("shot-img")) { e.preventDefault(); lightbox($("img", e.target)); }
});
view.addEventListener("submit", async (e) => {
  if (e.target.id !== "askForm") return;
  e.preventDefault();
  const input = $("#askInput"), q = input.value.trim();
  if (!q || ROUTE.name !== "lesson") return;
  const l = ROUTE.mod.lessons[ROUTE.li];
  const prompt = `I'm studying the lesson "${l.title}" in the "${TITLE}" course (module: ${ROUTE.mod.title}). Explain simply, as if I'm new to GitHub Enterprise and preparing to be a Solutions Engineer: ${q}`;
  try {
    const r = await fetch("api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
    if (!r.ok) throw new Error();
    input.value = "";
    toast("Sent to Copilot — check the chat", "copilot");
  } catch { toast("Couldn't reach Copilot right now", "alert"); }
});

function answer(opt) {
  const box = opt.closest(".quiz"), key = box.dataset.quiz, a = +box.dataset.a, i = +opt.dataset.i, arena = !!box.dataset.arena;
  const q = QUIZZES.find((x) => x.key === key);
  const slot = $(".quiz-why-slot", box);
  if (i === a) {
    opt.classList.add("correct");
    $$(".opt", box).forEach((o) => (o.disabled = true));
    slot.innerHTML = `<div class="quiz-why"><b>${ic("check-circle-fill")} Correct!</b> ${md(q.why)}</div>`;
    const first = arena ? !QA.answered : true;
    if (arena && first) QA.score++;
    if (!arena || first) { P.quiz[key] = true; save(); }
    if (!arena) toast("Correct!", "check-circle-fill");
  } else {
    opt.classList.add("wrong");
    opt.disabled = true;
    if (arena) {
      $$(".opt", box).forEach((o) => { o.disabled = true; if (+o.dataset.i === a) o.classList.add("correct"); });
      slot.innerHTML = `<div class="quiz-why"><b>Not quite.</b> ${md(q.why)}</div>`;
      if (P.quiz[key] !== true) { P.quiz[key] = false; save(); }
    } else {
      slot.innerHTML = `<div class="quiz-why"><b>Not quite — have another go.</b> Think about what the lesson said above.</div>`;
      if (P.quiz[key] !== true) { P.quiz[key] = false; save(); }
    }
  }
  if (arena) { QA.answered = true; $("#qaNext").disabled = false; }
  renderSide(ROUTE);
}

// Copies installed from a gist have no binary files, so load screenshots
// from the public web edition instead.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img?.tagName !== "IMG" || !img.dataset.fallback || img.dataset.fellBack) return;
  img.dataset.fellBack = "1";
  img.src = img.dataset.fallback;
}, true);

function lightbox(img) {
  if (!img) return;
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-label", "Screenshot preview");
  lb.innerHTML = `<img src="${img.getAttribute("src")}" alt="${esc(img.alt)}">`;
  const close = () => { lb.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => e.key === "Escape" && close();
  lb.onclick = close;
  document.addEventListener("keydown", onKey);
  document.body.appendChild(lb);
}

document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (ROUTE?.name === "flashcards" && FC) {
    if (e.key === " ") { e.preventDefault(); $("#fc")?.classList.toggle("flipped"); }
    else if (e.key === "ArrowRight") { FC.i++; drawFlashcard(); }
    else if (e.key === "ArrowLeft") { FC.i--; drawFlashcard(); }
  }
});

// ---------- reveal + diagrams ----------
let io = null;
function enhance() {
  const reveals = $$(".reveal", view);
  if (RM() || !("IntersectionObserver" in window)) reveals.forEach((r) => r.classList.add("in"));
  else {
    io?.disconnect();
    io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { root: main, rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
    reveals.forEach((r, i) => { r.style.transitionDelay = `${Math.min(i % 6, 5) * 40}ms`; io.observe(r); });
  }
  requestAnimationFrame(() => {
    $$("[data-dg]", view).forEach((el) => {
      const fn = DIAGRAMS[el.dataset.dg];
      if (!fn) { el.innerHTML = `<div class="empty">Diagram unavailable.</div>`; return; }
      try { fn(el); } catch (err) { el.innerHTML = `<div class="empty">Diagram failed to load: ${esc(err.message)}</div>`; }
    });
  });
}

// ---------- stay current: changelog, updates, sharing ----------
const INSTALL = {
  ask: `Install the Copilot canvas extension from ${INSTALL_URL} (name it ghe-academy), then open the ghe-academy canvas.`,
  mac: `mkdir -p ~/.copilot/extensions && curl -fsSL ${RELEASE_ZIP} -o /tmp/ghe-academy.zip && unzip -oq /tmp/ghe-academy.zip -d ~/.copilot/extensions`,
  gist: `Install the Copilot canvas extension from the gist ${GIST_URL} (name it ghe-academy), then open the ghe-academy canvas.`,
  win: `$d = "$HOME\\.copilot\\extensions"; New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest ${RELEASE_ZIP} -OutFile "$env:TEMP\\ghe-academy.zip"; Expand-Archive -Force "$env:TEMP\\ghe-academy.zip" $d`,
};
const WN = { type: "all", mod: "", q: "", seenAtEntry: null };
const webUrl = () => META?.webUrl || "https://rizzosdemoorg.github.io/ghe-academy/";

function feedItem(i, { compact = false, isNew = false } = {}) {
  const [icon, cls] = TYPE_STYLE[i.type] || ["info", "t-announce"];
  const mods = (i.modules || []).map(modById).filter(Boolean);
  return `<article class="feed-item reveal ${compact ? "compact" : ""}">
    <div class="fi-top"><span class="fi-type ${cls}">${ic(icon)}${esc(i.type)}</span>${isNew ? `<span class="fi-new">New</span>` : ""}<span class="fi-date">${esc(fmtDay(i.date))}</span></div>
    <a class="fi-title" href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.title)} ${ic("link-external")}</a>
    ${!compact && i.summary ? `<p class="fi-sum">${esc(i.summary)}</p>` : ""}
    ${mods.length ? `<div class="fi-mods">${mods.map((m) => `<button type="button" class="mod-badge" data-go="#/m/${m.id}" title="Open the ${esc(m.title)} module">${ic(m.icon)}${esc(m.title)}</button>`).join("")}</div>` : ""}
  </article>`;
}

function latestStrip() {
  const items = FEED.items.filter((i) => i.modules?.length).slice(0, 3);
  if (!items.length) return "";
  return `<div class="section-title"><h2>Latest from GitHub</h2><span>Fresh from the changelog, linked to your lessons</span><a class="see-all" href="#/whatsnew">See all ${ic("arrow-right")}</a></div>
    <div class="latest">${items.map((i) => feedItem(i, { compact: true })).join("")}</div>`;
}

function moduleRecent(m) {
  const items = recent(45, m.id).slice(0, 4);
  if (!items.length) return "";
  return `<div class="section-title"><h2>Recently changed on GitHub</h2><span>Last 45 days · ${items.length} update${items.length > 1 ? "s" : ""}</span><a class="see-all" href="#/whatsnew">All updates ${ic("arrow-right")}</a></div>
    <div class="latest">${items.map((i) => feedItem(i, { compact: true })).join("")}</div>`;
}

function updateCard() {
  if (!META) return "";
  if (!LOCAL) {
    return `<div class="upd-card reveal"><div class="upd-main"><div class="upd-ic">${ic("globe")}</div><div>
      <b>You're reading the web edition · v${esc(META.current)}</b>
      <div class="upd-sub">It always shows the latest published version. Facts checked ${esc(fmtMonth(META.factsChecked))}. Want it inside the GitHub Copilot app with auto-updates? <a href="#/share">Install it</a>.</div>
    </div></div></div>`;
  }
  const p = META.pending && META.pending.version !== META.current ? META.pending : null;
  return `<div class="upd-card reveal">
    <div class="upd-main"><div class="upd-ic">${ic("package")}</div><div>
      <b>You're on v${esc(META.current)}</b>${p ? ` <span class="chip green">${ic("gift")}v${esc(p.version)} available</span>` : !META.lastError && META.lastCheck ? ` <span class="chip green">${ic("check")}Up to date</span>` : ""}
      <div class="upd-sub">Facts checked ${esc(fmtMonth(META.factsChecked))} · Last checked ${esc(ago(META.lastCheck))} · Source <a href="https://github.com/${esc(META.repo)}" target="_blank" rel="noopener">${esc(META.repo)}</a></div>
    </div></div>
    <div class="upd-actions">
      <label class="switch"><input type="checkbox" id="autoUpd" ${META.autoUpdate ? "checked" : ""} ${META.gitMode ? "disabled" : ""}><span class="track"></span>Install content updates automatically</label>
      <span class="spacer"></span>
      <button class="btn btn-sm" type="button" data-act="check-update">${ic("sync")}Check now</button>
    </div>
    ${p ? pendingNote(p) : ""}
    ${META.lastError ? `<div class="upd-note warn">${ic("alert")}<span>Last check didn't finish: ${esc(META.lastError)}. The academy keeps working offline and will try again later.</span></div>` : ""}
    <div class="upd-how">${ic("info")}<span>Every week a Copilot automation reviews GitHub's changelog and docs and proposes lesson fixes as a pull request. Once merged, this copy picks them up within about 6 hours.</span></div>
  </div>`;
}

function pendingNote(p) {
  if (p.gitMode) return `<div class="upd-note">${ic("git-merge")}<span>This copy is a git checkout, so it updates with git instead: <code>git pull --ff-only</code></span><button class="btn btn-sm" type="button" data-act="copy" data-copy="git pull --ff-only">${ic("copy")}Copy</button></div>`;
  const engine = p.engine?.length;
  return `<div class="upd-note">${ic("upload")}<span><b>v${esc(p.version)}</b> changes ${p.files} file${p.files === 1 ? "" : "s"}${engine ? `, including ${engine} engine file${engine > 1 ? "s" : ""} that run inside Copilot, so it waits for your OK` : ""}.${p.notes?.length ? ` ${esc(p.notes[0])}` : ""}</span><button class="btn btn-primary btn-sm" type="button" data-act="install-update">${ic("download")}Install v${esc(p.version)}</button></div>`;
}

function releaseNotes() {
  if (!META) return "";
  const hist = (META.history || []).filter((h) => h.version !== META.current).slice(0, 5);
  return `<div class="section-title"><h2>What changed in the academy</h2><span>Release notes</span></div>
    <div class="notes reveal">
      <div class="note-ver"><span class="chip green">${ic("tag")}v${esc(META.current)}</span><span class="note-date">${esc(META.released ? fmtDay(META.released) : "")}</span></div>
      ${(META.notes || []).length ? `<ul>${META.notes.map((n) => `<li>${md(n)}</li>`).join("")}</ul>` : `<p class="upd-sub">No notes for this version.</p>`}
      ${hist.map((h) => `<div class="note-ver"><span class="chip">${ic("history")}v${esc(h.version)}</span><span class="note-date">installed ${esc(fmtDay(h.at))}</span></div>${h.notes?.length ? `<ul>${h.notes.map((n) => `<li>${md(n)}</li>`).join("")}</ul>` : ""}`).join("")}
    </div>`;
}

function renderWhatsNew() {
  const types = [...new Set(FEED.items.map((i) => i.type))];
  const mods = MODULES.filter((m) => FEED.items.some((i) => i.modules?.includes(m.id)));
  const week = recent(7).length;
  return `${hero({
    crumbs: [["", "Stay current"]],
    icon: "rss",
    title: "What's new",
    lead: "GitHub ships changes every week. Here's what changed recently, tagged with the lessons it affects, plus the academy's own release notes.",
    chips: [["broadcast", `${week} update${week === 1 ? "" : "s"} this week`, true], ["rss", `${FEED.items.length} changelog entries`], ...(META ? [["tag", `Academy v${META.current}`]] : [])],
  })}
  <div class="page page-enter">
    ${updateCard()}
    ${releaseNotes()}
    <div class="section-title"><h2>From the GitHub Changelog</h2><span>Updated ${esc(ago(FEED.fetchedAt))}</span></div>
    <div class="wn-tools">
      <label class="wn-search">${ic("search")}<input id="wnSearch" type="search" placeholder="Search updates…" value="${esc(WN.q)}" aria-label="Search changelog entries"></label>
      ${LOCAL ? `<button class="btn btn-sm" type="button" data-act="refresh-feed">${ic("sync")}Refresh</button>` : ""}
    </div>
    <div class="qa-filter" role="group" aria-label="Filter by type">${["all", ...types].map((t) => `<button type="button" class="chip ${WN.type === t ? "green" : ""}" data-wn-type="${esc(t)}">${t === "all" ? "All types" : esc(t)}</button>`).join("")}</div>
    <div class="qa-filter" role="group" aria-label="Filter by module"><button type="button" class="chip ${!WN.mod ? "green" : ""}" data-wn-mod="">All topics</button>${mods.map((m) => `<button type="button" class="chip ${WN.mod === m.id ? "green" : ""}" data-wn-mod="${m.id}">${ic(m.icon)}${esc(m.title)}</button>`).join("")}</div>
    <div id="wnList" class="feed"></div>
    <div class="attrib">Entries come from the <a href="https://github.blog/changelog/" target="_blank" rel="noopener">GitHub Changelog</a>. Topic tags are matched automatically, so treat them as a pointer, not a verdict. Lesson content is reviewed every week and changed only through reviewed pull requests.</div>
  </div>`;
}

function fillWhatsNew() {
  const box = $("#wnList");
  if (!box) return;
  const q = WN.q.trim().toLowerCase();
  const items = FEED.items.filter((i) => (WN.type === "all" || i.type === WN.type) && (!WN.mod || i.modules?.includes(WN.mod)) && (!q || `${i.title} ${i.summary} ${i.labels?.join(" ")}`.toLowerCase().includes(q)));
  if (!items.length) { box.innerHTML = `<div class="empty">${FEED.items.length ? "No updates match those filters." : "The changelog hasn't loaded yet. Check your connection and try Refresh."}</div>`; return; }
  const groups = new Map();
  for (const i of items) {
    const age = (Date.now() - Date.parse(i.date)) / DAY;
    const g = age <= 7 ? "This week" : age <= 14 ? "Last week" : new Date(i.date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(i);
  }
  const seen = WN.seenAtEntry;
  box.innerHTML = [...groups].map(([g, list]) => `<div class="feed-group"><div class="fg-head">${esc(g)}<span>${list.length}</span></div>${list.map((i) => feedItem(i, { isNew: Boolean(seen) && i.date > seen })).join("")}</div>`).join("");
  $$(".reveal", box).forEach((r) => r.classList.add("in"));
}

function markFeedSeen() {
  const newest = FEED.items[0]?.date;
  if (newest && newest > (P.prefs.feedSeen || "")) { P.prefs.feedSeen = newest; save(); renderSide(ROUTE); }
}

function renderShare() {
  const url = webUrl();
  return `${hero({
    crumbs: [["", "Stay current"]],
    icon: "share",
    title: "Share & download",
    lead: "Everything here is public, so anyone can use it, including people outside your GitHub org such as Microsoft colleagues. Send the web link, or have them install it in the GitHub Copilot app, where it keeps itself up to date.",
    chips: [["globe", "Public web link", true], ["copilot", "Copilot app canvas"], ["file-code", "Gist"], ["download", "Zip download"]],
  })}
  <div class="page page-enter">
    <div class="share-grid">
      <section class="share-card reveal">
        <div class="sc-head"><span class="sc-ic">${ic("globe")}</span><div><b>Web edition</b><span>The easiest way to share. Opens in any browser with no sign-in and nothing to install; progress saves in that browser.</span></div></div>
        <div class="url-box"><code>${esc(url)}</code><button class="btn btn-sm" type="button" data-act="copy" data-copy="${esc(url)}">${ic("copy")}Copy link</button></div>
        <a class="btn btn-ghost btn-sm" href="${esc(url)}" target="_blank" rel="noopener">${ic("link-external")}Open web edition</a>
      </section>
      <section class="share-card reveal">
        <div class="sc-head"><span class="sc-ic">${ic("download")}</span><div><b>Download a zip</b><span>A complete offline copy to send by email, Slack or a file share.</span></div></div>
        ${LOCAL ? `<button class="btn btn-primary btn-sm" type="button" data-act="export">${ic("download")}Save zip to Downloads</button><div id="exportResult"></div>` : ""}
        <a class="btn ${LOCAL ? "btn-ghost" : "btn-primary"} btn-sm" href="${RELEASE_ZIP}">${ic("package")}Latest release zip</a>
      </section>
    </div>
    <section class="share-card wide reveal">
      <div class="sc-head"><span class="sc-ic">${ic("copilot")}</span><div><b>Install in the GitHub Copilot app</b><span>Becomes a canvas in the Canvases list, with progress saved across restarts. It checks GitHub every 6 hours and installs lesson updates automatically.</span></div></div>
      <div class="tabs" role="tablist">
        <button class="tab on" type="button" role="tab" data-tab="ask">${ic("copilot")}Ask Copilot</button>
        <button class="tab" type="button" role="tab" data-tab="gist">${ic("file-code")}From the gist</button>
        <button class="tab" type="button" role="tab" data-tab="mac">${ic("terminal")}macOS / Linux</button>
        <button class="tab" type="button" role="tab" data-tab="win">${ic("terminal")}Windows</button>
      </div>
      ${["ask", "gist", "mac", "win"].map((k, n) => `<div class="tab-panel" data-panel="${k}" ${n ? "hidden" : ""}>
        ${k === "gist" ? `<p class="upd-sub" style="margin:0 0 10px">A public gist holds the canvas code: <a href="${GIST_URL}" target="_blank" rel="noopener">${esc(GIST_URL.replace("https://", ""))}</a>. Screenshots load from the web edition until the first update check adds them locally.</p>` : ""}
        <div class="codeblock"><div class="cb-head">${ic(k === "mac" || k === "win" ? "terminal" : "copilot")}${k === "mac" ? "Terminal" : k === "win" ? "PowerShell" : "Paste into any Copilot chat"}<button class="cb-copy" type="button">${ic("copy")}Copy</button></div><pre><code>${esc(INSTALL[k])}</code></pre></div>
      </div>`).join("")}
      <p class="upd-sub" style="margin:10px 0 0">After installing from a terminal, ask Copilot to <b>reload extensions</b>, then open <b>${TITLE}</b> from Canvases.</p>
    </section>
    <div class="section-title"><h2>How updates reach everyone</h2><span>Reviewed by a person, delivered automatically</span></div>
    <div class="flow-steps">
      ${[
        ["clock", "Every Monday", "A Copilot automation reads the changelog, docs and pricing pages."],
        ["git-merge", "Pull request", "Outdated facts get fixed in a PR that you review and merge."],
        ["tag", "Release", "Merging publishes a new release and refreshes the web edition."],
        ["sync", "Auto-install", "Installed copies check every 6 hours and update themselves."],
      ].map(([i, t, d], n) => `<div class="flow-step reveal"><span class="fs-n">${n + 1}</span><span class="fs-ic">${ic(i)}</span><b>${t}</b><span>${d}</span></div>`).join("")}
    </div>
    <section class="share-card reveal" style="margin-top:22px">
      <div class="sc-head"><span class="sc-ic">${ic("repo")}</span><div><b>Source on GitHub</b><span>Browse the lessons, suggest a fix in an issue, or watch the repo for new releases.</span></div></div>
      <a class="btn btn-sm" href="${REPO_URL}" target="_blank" rel="noopener">${ic("mark-github")}RizzosDemoOrg/ghe-academy</a>
    </section>
    ${ATTRIB}
  </div>`;
}

function renderBanner() {
  const el = $("#banner");
  if (!el) return;
  const box = (icon, title, text, actions, tone = "") => `<div class="banner ${tone}" role="status"><span class="bn-ic">${ic(icon)}</span><div class="bn-text"><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ""}</div><div class="bn-actions">${actions.join("")}</div></div>`;
  const p = META?.pending && META.pending.version !== META.current && !META.pending.gitMode ? META.pending : null;
  let html = "";
  if (LIVE_UPDATE) {
    html = box("gift", `Updated to v${LIVE_UPDATE.version}`, LIVE_UPDATE.notes?.[0] || "New lesson content is ready.", [`<button class="btn btn-primary btn-sm" type="button" data-act="reload-page">${ic("sync")}Refresh to see it</button>`]);
  } else if (META?.needsReload) {
    html = box("sync", "Finish the update", "Engine files were updated. Reload extensions so Copilot runs the new version.", [`<button class="btn btn-primary btn-sm" type="button" data-act="ask-reload">${ic("copilot")}Ask Copilot to reload</button>`]);
  } else if (p && (p.engine?.length || !META.autoUpdate)) {
    html = box("upload", `Version ${p.version} is ready`, p.notes?.[0] || "", [`<button class="btn btn-primary btn-sm" type="button" data-act="install-update">${ic("download")}Install</button>`, `<a class="btn btn-ghost btn-sm" href="#/whatsnew">Details</a>`]);
  } else if (META && P.prefs.seenVersion && P.prefs.seenVersion !== META.current) {
    html = box("gift", `The academy was updated to v${META.current}`, META.notes?.[0] || "", [`<a class="btn btn-sm" href="#/whatsnew" data-act="seen-version">${ic("rss")}What changed</a>`, `<button class="icon-btn" type="button" data-act="seen-version" aria-label="Dismiss">${ic("x")}</button>`], "soft");
  }
  el.innerHTML = html;
  el.hidden = !html;
}

async function runAction(a) {
  const act = a.dataset.act;
  if (act === "copy") return toast((await copyText(a.dataset.copy)) ? "Copied to clipboard" : "Copy not available here", "copy");
  if (act === "reload-page") return location.reload();
  if (act === "seen-version") { P.prefs.seenVersion = META?.current; save(); return renderBanner(); }
  if (!LOCAL) return;
  const label = a.innerHTML;
  a.disabled = true;
  try {
    if (act === "check-update" || act === "install-update") {
      a.innerHTML = `${ic("sync")}${act === "check-update" ? "Checking…" : "Installing…"}`;
      const { result, status } = await postJson("api/update/check", act === "install-update" ? { install: true } : {});
      META = { ...META, ...status };
      const msg = { "up-to-date": `You're up to date (v${status.current})`, updated: `Installed v${result.current}`, available: `v${result.latest?.version} is ready to install`, busy: "Another session is updating right now" }[result.status] || "Checked for updates";
      toast(msg, result.status === "updated" ? "gift" : "sync");
      if (result.status === "updated") LIVE_UPDATE = { version: result.current, notes: result.latest?.notes };
      render();
    } else if (act === "refresh-feed") {
      a.innerHTML = `${ic("sync")}Refreshing…`;
      const before = FEED.items.length;
      const data = await loadFeed(true);
      toast(data.error ? `Couldn't refresh: ${data.error}` : `Changelog refreshed · ${FEED.items.length - before} new`, data.error ? "alert" : "rss");
      render();
    } else if (act === "export") {
      a.innerHTML = `${ic("download")}Packing…`;
      const r = await postJson("api/export");
      $("#exportResult").innerHTML = `<div class="upd-note">${ic("check-circle-fill")}<span>Saved <b>${esc(r.path.split(/[\\/]/).pop())}</b> (${(r.bytes / 1048576).toFixed(1)} MB, ${r.files} files) to ${esc(r.path.replace(/[\\/][^\\/]+$/, ""))}</span><button class="btn btn-sm" type="button" data-act="reveal">${ic("link-external")}Show file</button></div>`;
      toast("Zip saved to Downloads", "download");
    } else if (act === "reveal") {
      await postJson("api/reveal");
    } else if (act === "ask-reload") {
      await postJson("api/ask", { prompt: `Please reload Copilot extensions (extensions_reload) so the "${TITLE}" academy update finishes installing, then reopen the ghe-academy canvas.` });
      toast("Asked Copilot — check the chat", "copilot");
    }
  } catch (err) {
    toast(`Something went wrong: ${err.message}`, "alert");
  } finally {
    if (a.isConnected) { a.disabled = false; a.innerHTML = label; }
  }
}

document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-act]");
  if (a) { if (a.tagName !== "A") e.preventDefault(); runAction(a); return; }
  const wt = e.target.closest("[data-wn-type]");
  if (wt) { WN.type = wt.dataset.wnType; $$("[data-wn-type]").forEach((c) => c.classList.toggle("green", c === wt)); return fillWhatsNew(); }
  const wm = e.target.closest("[data-wn-mod]");
  if (wm) { WN.mod = wm.dataset.wnMod; $$("[data-wn-mod]").forEach((c) => c.classList.toggle("green", c === wm)); return fillWhatsNew(); }
  const tab = e.target.closest("[data-tab]");
  if (tab) {
    const card = tab.closest(".share-card");
    $$("[data-tab]", card).forEach((t) => t.classList.toggle("on", t === tab));
    $$("[data-panel]", card).forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "wnSearch") { WN.q = e.target.value; fillWhatsNew(); }
});
document.addEventListener("change", async (e) => {
  if (e.target.id !== "autoUpd") return;
  try {
    META = { ...META, ...(await postJson("api/settings", { autoUpdate: e.target.checked })) };
    toast(e.target.checked ? "Content updates will install automatically" : "You'll be asked before updates install", "sync");
  } catch (err) { toast(`Couldn't save: ${err.message}`, "alert"); }
});

// ---------- router ----------
let ROUTE = null;
function parse(hash) {
  const parts = (hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "m") {
    const mod = modById(parts[1]);
    if (!mod) return { name: "home" };
    if (parts[2] === undefined) return { name: "module", mod };
    const li = Math.min(Math.max(parseInt(parts[2], 10) || 0, 0), mod.lessons.length - 1);
    return { name: "lesson", mod, li };
  }
  if (["glossary", "flashcards", "quiz", "cheatsheet", "whatsnew", "share"].includes(parts[0])) return { name: parts[0] };
  return { name: "home" };
}
const TITLES = { home: TITLE, glossary: "Glossary", flashcards: "Flashcards", quiz: "Quiz arena", cheatsheet: "Cheat sheet", whatsnew: "What's new", share: "Share & download" };

function render() {
  const prevName = ROUTE?.name;
  ROUTE = parse(location.hash);
  const r = ROUTE;
  shell.classList.remove("nav-open");
  renderSide(r);
  let html = "";
  if (r.name === "module") html = renderModule(r.mod);
  else if (r.name === "lesson") html = renderLesson(r.mod, r.li);
  else if (r.name === "glossary") html = renderGlossary();
  else if (r.name === "flashcards") html = renderFlashcards();
  else if (r.name === "quiz") html = renderArena();
  else if (r.name === "cheatsheet") html = renderCheat();
  else if (r.name === "whatsnew") html = renderWhatsNew();
  else if (r.name === "share") html = renderShare();
  else html = renderHome();
  view.innerHTML = html;
  main.scrollTop = 0;
  $(".topbar b").textContent = r.mod ? r.mod.title : TITLES[r.name];
  document.title = r.name === "home" ? TITLE : `${r.name === "lesson" ? r.mod.lessons[r.li].title : r.mod ? r.mod.title : TITLES[r.name]} · ${TITLE}`;

  if (r.name === "glossary") { fillGlossary(); $("#glossSearch").oninput = (e) => fillGlossary(e.target.value); }
  if (r.name === "flashcards") drawFlashcard();
  if (r.name === "quiz") startArena(QA?.modId || "");
  if (r.name === "whatsnew") {
    if (prevName !== "whatsnew") WN.seenAtEntry = P.prefs.feedSeen || null;
    fillWhatsNew();
    markFeedSeen();
  }
  renderBanner();
  if (r.name === "lesson" || r.name === "module") {
    const h = location.hash;
    if (P.last !== h) { P.last = h; save(); }
  }
  enhance();
}

// ---------- live updates from the extension ----------
function connectEvents() {
  if (!("EventSource" in window)) return;
  const es = new EventSource(`events${INSTANCE ? `?instance=${encodeURIComponent(INSTANCE)}` : ""}`);
  es.onmessage = async (e) => {
    let ev;
    try { ev = JSON.parse(e.data); } catch { return; }
    if (ev.type === "navigate" && typeof ev.route === "string") {
      if (location.hash === ev.route) render(); else location.hash = ev.route;
    } else if (ev.type === "updated") {
      LIVE_UPDATE = ev;
      renderBanner();
    } else if (ev.type === "update-available") {
      await loadMeta();
      renderBanner();
      if (ROUTE?.name === "whatsnew") render();
    } else if (ev.type === "reload" && !(ev.from && ev.from === INSTANCE)) {
      await loadProgress();
      applyTheme();
      render();
      if (ev.message) toast(ev.message, "sync");
    }
  };
}

// ---------- boot ----------
$("#menuBtn").innerHTML = ic("three-bars");
$("#menuBtn").onclick = () => shell.classList.toggle("nav-open");
$("#scrim").onclick = () => shell.classList.remove("nav-open");
side.addEventListener("click", (e) => { if (e.target.closest("a.nav-item, a.brand")) shell.classList.remove("nav-open"); });
window.addEventListener("hashchange", render);

await Promise.all([loadProgress(), loadMeta()]);
if (META && !P.prefs.seenVersion) { P.prefs.seenVersion = META.current; save(); }
applyTheme();
render();
if (LOCAL) connectEvents();
loadFeed().then(() => {
  if (!P.prefs.feedSeen && FEED.items.length) { P.prefs.feedSeen = new Date(Date.now() - 7 * DAY).toISOString(); save(); }
  if (["home", "module", "whatsnew"].includes(ROUTE?.name) && main.scrollTop < 40) render();
  else renderSide(ROUTE);
});
