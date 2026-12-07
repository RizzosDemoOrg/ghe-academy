import { ic, esc, md, RM, money } from "./util.js";

// ---------- shared helpers ----------
const ul = (a) => `<ul>${a.map((x) => `<li>${md(x)}</li>`).join("")}</ul>`;
const setPanel = (el, icon, title, body) => {
  el.innerHTML = `<b class="t">${ic(icon)}${esc(title)}</b>${body}`;
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
};
const seg = (items, on, attr = "data-v") =>
  `<div class="seg">${items.map(([v, label]) => `<button type="button" ${attr}="${v}" class="${v === on ? "on" : ""}">${label}</button>`).join("")}</div>`;
const segOn = (root, btn) => {
  root.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === btn));
};
const arrow = `<span class="dg-arrow">${ic("arrow-right")}</span>`;
const every = (el, ms, fn) => {
  const id = setInterval(() => (el.isConnected ? fn() : clearInterval(id)), ms);
  return () => clearInterval(id);
};

// Draw curved SVG links between parent and child nodes inside a .tree.
function linker(tree, pairs, hot) {
  const svg = tree.querySelector("svg.links");
  const draw = () => {
    const r = tree.getBoundingClientRect();
    if (!r.width) return;
    svg.innerHTML = pairs
      .map(([a, b]) => {
        const A = a.getBoundingClientRect();
        const B = b.getBoundingClientRect();
        const x1 = A.left + A.width / 2 - r.left, y1 = A.bottom - r.top;
        const x2 = B.left + B.width / 2 - r.left, y2 = B.top - r.top;
        const my = (y1 + y2) / 2;
        return `<path class="${hot.has(b.dataset.id) ? "hot" : ""}" data-c="${b.dataset.id}" d="M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}"/>`;
      })
      .join("");
  };
  let raf;
  const ro = new ResizeObserver(() => {
    if (!tree.isConnected) return ro.disconnect();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  });
  ro.observe(tree);
  requestAnimationFrame(draw);
  return () => svg.querySelectorAll("path").forEach((p) => p.classList.toggle("hot", hot.has(p.dataset.c)));
}

const nodeBtn = (n) =>
  `<button type="button" class="node${n.cls ? " " + n.cls : ""}" data-id="${n.id}">${ic(n.i)}${esc(n.n)}${n.tag ? `<span class="tag">${esc(n.tag)}</span>` : ""}</button>`;

// ---------- diagrams ----------
export const DIAGRAMS = {
  platform(el) {
    const P = [
      { id: "collab", n: "Collaborate", i: "git-pull-request", d: "Where code lives and teams work together.", items: ["**Repositories** with full Git history", "**Pull requests** and code review", "**Issues**, **Projects** and **Discussions**", "**Codespaces** — cloud development environments"] },
      { id: "auto", n: "Automate", i: "workflow", d: "Build, test and ship automatically.", items: ["**GitHub Actions** for CI/CD", "**Packages** registry", "GitHub-hosted and self-hosted **runners**", "**Artifact attestations** for provenance"] },
      { id: "secure", n: "Secure", i: "shield-lock", d: "Find and fix security issues where developers already work.", items: ["**Secret Protection** — secret scanning and push protection", "**Code Security** — CodeQL, Copilot Autofix, campaigns", "**Dependabot** and the dependency graph (free)", "**Security overview** across every repo"] },
      { id: "ai", n: "AI", i: "copilot", d: "Copilot helps across the whole developer workflow.", items: ["Completions, chat and agent mode in the IDE", "**Copilot cloud agent** turns issues into pull requests", "**Copilot code review**", "Governed centrally with **AI Controls**"] },
      { id: "govern", n: "Govern", i: "organization", d: "The enterprise layer that ties everything together.", items: ["**Enterprise account**, organizations and teams", "**Identity**: SSO, SCIM and Enterprise Managed Users", "**Policies**, rulesets and the **audit log**", "**Billing**: licenses, budgets and cost centers"] },
    ];
    el.innerHTML = `<div class="tree" style="gap:36px"><svg class="links"></svg>
      <div class="tier">${nodeBtn({ id: "root", n: "GitHub Enterprise", i: "mark-github", cls: "ent" })}</div>
      <div class="tier">${P.map((x) => nodeBtn({ ...x })).join("")}</div></div><div class="dg-panel"></div>`;
    const tree = el.querySelector(".tree");
    const root = tree.querySelector('[data-id="root"]');
    const hot = new Set();
    const refresh = linker(tree, P.map((x) => [root, tree.querySelector(`[data-id="${x.id}"]`)]), hot);
    const panel = el.querySelector(".dg-panel");
    const pick = (id) => {
      const x = P.find((q) => q.id === id);
      tree.querySelectorAll(".node").forEach((n) => n.classList.toggle("sel", n.dataset.id === id));
      hot.clear(); hot.add(id); refresh();
      setPanel(panel, x.i, x.n, `<div>${md(x.d)}</div>${ul(x.items)}`);
    };
    tree.addEventListener("click", (e) => {
      const b = e.target.closest(".node");
      if (!b) return;
      if (b.dataset.id === "root") {
        tree.querySelectorAll(".node").forEach((n) => n.classList.toggle("sel", n === b));
        P.forEach((x) => hot.add(x.id)); refresh();
        setPanel(panel, "mark-github", "One platform", `<div>${md("GitHub Enterprise brings **all five pillars** together in one place, with a single enterprise account for identity, policy, security and billing. Click a pillar to explore it.")}</div>`);
      } else pick(b.dataset.id);
    });
    pick("collab");
  },

  hierarchy(el) {
    const N = [
      { id: "e", t: "ent", n: "Avocado Corp", tag: "Enterprise", i: "globe", cls: "ent" },
      { id: "o1", t: "org", n: "octocorp-web", p: "e", i: "organization" },
      { id: "o2", t: "org", n: "octocorp-mobile", p: "e", i: "organization" },
      { id: "o3", t: "org", n: "octocorp-data", p: "e", i: "organization" },
      { id: "t1", t: "team", n: "frontend", p: "o1", i: "people", cls: "small", tag: "team" },
      { id: "r1", t: "repo", n: "storefront", p: "o1", i: "repo", cls: "small", tag: "repo" },
      { id: "t2", t: "team", n: "ios-devs", p: "o2", i: "people", cls: "small", tag: "team" },
      { id: "r2", t: "repo", n: "ios-app", p: "o2", i: "repo", cls: "small", tag: "repo" },
      { id: "t3", t: "team", n: "analysts", p: "o3", i: "people", cls: "small", tag: "team" },
      { id: "r3", t: "repo", n: "pipelines", p: "o3", i: "repo", cls: "small", tag: "repo" },
    ];
    const INFO = {
      ent: ["Enterprise account", "globe", "The top of the tree. **Enterprise owners** set policies, identity (SSO and SCIM), billing and security for every organization below — and can see the **audit log** for all of them.", ["One bill for everything", "Policies flow down to every org", "Enterprise teams can span orgs"]],
      org: ["Organization", "organization", "A shared space for a business unit or product group. It has its own **owners**, **members**, **teams** and **repositories** — all within the limits of enterprise policy.", ["Most enterprises have a handful of orgs, not hundreds", "Org owners manage day-to-day settings", "Base permissions apply to every member"]],
      team: ["Team", "people", "A group of people inside an organization. Give **teams** access to repositories instead of individuals — and sync them from IdP groups.", ["Teams can be nested", "Mention a whole team with @org/team", "Linked to IdP groups with EMU or team sync"]],
      repo: ["Repository", "repo", "Where code, issues, pull requests and Actions workflows live. Visibility can be **public**, **internal** (everyone in the enterprise) or **private**.", ["Owned by an organization", "Access granted through roles", "Protected by rulesets"]],
    };
    const tier = (f) => `<div class="tier">${N.filter(f).map(nodeBtn).join("")}</div>`;
    el.innerHTML = `<div class="tree" style="gap:38px"><svg class="links"></svg>${tier((n) => n.t === "ent")}${tier((n) => n.t === "org")}${tier((n) => n.t === "team" || n.t === "repo")}</div><div class="dg-panel"></div>`;
    const tree = el.querySelector(".tree");
    const get = (id) => tree.querySelector(`[data-id="${id}"]`);
    const hot = new Set();
    const refresh = linker(tree, N.filter((n) => n.p).map((n) => [get(n.p), get(n.id)]), hot);
    const panel = el.querySelector(".dg-panel");
    const pick = (id) => {
      const n = N.find((x) => x.id === id);
      hot.clear();
      for (let c = n; c && c.p; c = N.find((x) => x.id === c.p)) hot.add(c.id);
      refresh();
      tree.querySelectorAll(".node").forEach((b) => b.classList.toggle("sel", b.dataset.id === id));
      const [title, icon, d, items] = INFO[n.t];
      setPanel(panel, icon, `${title}: ${n.n}`, `<div>${md(d)}</div>${ul(items)}`);
    };
    tree.addEventListener("click", (e) => { const b = e.target.closest(".node"); if (b) pick(b.dataset.id); });
    pick("e");
  },

  personas(el) {
    const P = [
      { id: "admin", n: "Platform admin", i: "gear", c: ["Setting up orgs, policies and integrations", "Keeping developers productive", "Automating at scale"], s: ["Enterprise policies and rulesets", "Runners and reusable workflows", "Enterprise teams and custom properties"] },
      { id: "sec", n: "Security team", i: "shield-lock", c: ["Leaked secrets and vulnerabilities", "Coverage across every repo", "Time to fix"], s: ["Push protection", "Security overview and campaigns", "Copilot Autofix"] },
      { id: "iam", n: "Identity (IAM)", i: "passkey-fill", c: ["Single sign-on and MFA", "Automatic joiners and leavers", "Least privilege"], s: ["Enterprise Managed Users and SCIM", "Conditional Access with OIDC", "Custom roles"] },
      { id: "fin", n: "Finance & procurement", i: "credit-card", c: ["Predictable spend", "Charging costs back to business units", "Unused licenses"], s: ["Budgets and alerts", "Cost centers", "Licensing and usage pages"] },
      { id: "dev", n: "Developers", i: "terminal", c: ["Staying in the flow", "Fast feedback, not gates", "AI help"], s: ["Copilot in the IDE and cloud agent", "PR checks with Autofix", "Actions and Codespaces"] },
      { id: "lead", n: "Engineering leadership", i: "graph", c: ["Speed and quality", "Risk and compliance", "Return on AI investment"], s: ["Copilot usage metrics", "Security risk trends", "Audit log and compliance reports"] },
    ];
    el.innerHTML = `<div class="tier">${P.map((x) => nodeBtn(x)).join("")}</div><div class="dg-panel"></div>`;
    const panel = el.querySelector(".dg-panel");
    const pick = (id) => {
      const x = P.find((q) => q.id === id);
      el.querySelectorAll(".node").forEach((b) => b.classList.toggle("sel", b.dataset.id === id));
      setPanel(panel, x.i, x.n, `<div class="dg-two"><div><div class="dg-sub">What they care about</div>${ul(x.c)}</div><div><div class="dg-sub">What to show them</div>${ul(x.s)}</div></div>`);
    };
    el.addEventListener("click", (e) => { const b = e.target.closest(".node"); if (b) pick(b.dataset.id); });
    pick("admin");
  },

  deployments(el) {
    const C = [
      { n: "GHEC on github.com", s: "GitHub-hosted, multi-tenant", i: "cloud" },
      { n: "GHE.com", s: "GitHub-hosted with data residency", i: "globe" },
      { n: "GHES", s: "Self-hosted by the customer", i: "server" },
    ];
    const R = [
      { id: "fast", n: "No servers to run", w: [3, 3, 0] },
      { id: "res", n: "Data stored in a chosen region", w: [0, 3, 2], out: [1, 0, 0], why: "Data is stored in the US" },
      { id: "air", n: "Air-gapped / no internet", w: [0, 0, 3], out: [1, 1, 0], why: "Needs internet access" },
      { id: "oss", n: "Same account for open source", w: [3, 0, 1], out: [0, 1, 0], why: "Requires EMU — no public contributions" },
      { id: "ai", n: "Newest AI features first", w: [3, 2, 1] },
      { id: "ctrl", n: "Control upgrade timing", w: [0, 0, 3] },
      { id: "emu", n: "Company-owned accounts", w: [2, 3, 2] },
    ];
    const on = new Set(["fast"]);
    el.innerHTML = `<div class="toggles">${R.map((r) => `<button type="button" class="tg" data-id="${r.id}">${ic("check")}${esc(r.n)}</button>`).join("")}</div>
      <div class="cmp">${C.map((c, i) => `<div class="cmp-card" data-i="${i}"><h5>${ic(c.i)}${esc(c.n)}</h5><div class="sub">${esc(c.s)}</div><div class="meter"><i></i></div><div class="why"></div></div>`).join("")}</div>`;
    const render = () => {
      el.querySelectorAll(".tg").forEach((b) => b.classList.toggle("on", on.has(b.dataset.id)));
      const act = R.filter((r) => on.has(r.id));
      const max = act.length * 3 || 1;
      const res = C.map((_, i) => {
        const out = act.find((r) => r.out && r.out[i]);
        const score = act.reduce((s, r) => s + r.w[i], 0);
        const strong = act.filter((r) => r.w[i] === 3).map((r) => r.n);
        return { out, score, strong };
      });
      const best = act.length ? Math.max(...res.filter((r) => !r.out).map((r) => r.score), -1) : -1;
      el.querySelectorAll(".cmp-card").forEach((card, i) => {
        const r = res[i];
        card.classList.toggle("out", !!r.out);
        card.classList.toggle("best", !r.out && r.score === best && best > 0);
        card.querySelector(".meter i").style.setProperty("--p", r.out ? 0.04 : (r.score / max).toFixed(3));
        card.querySelector(".why").innerHTML = !act.length
          ? "Pick requirements above."
          : r.out
            ? `${ic("x-circle")} Ruled out: ${esc(r.out.why)}`
            : r.strong.length ? `Strong on: ${esc(r.strong.slice(0, 2).join(", "))}` : "Partial fit";
      });
    };
    el.querySelector(".toggles").addEventListener("click", (e) => {
      const b = e.target.closest(".tg");
      if (!b) return;
      on.has(b.dataset.id) ? on.delete(b.dataset.id) : on.add(b.dataset.id);
      render();
    });
    render();
  },

  seatWho(el) {
    const P = [
      { n: "Active developer", i: "person", tag: "License", why: "Every member of an organization in the enterprise uses a license." },
      { n: "Dormant user", i: "hourglass", tag: "License", why: "Still counts until removed. Use the **dormant users report** to find and remove them — that frees seats." },
      { n: "Outside collaborator (private repo)", i: "person-add", tag: "License", why: "Anyone with access to a **private** repository uses a license." },
      { n: "Outside collaborator (public repo only)", i: "repo", tag: "Free", why: "Access to public repositories is free." },
      { n: "Pending invitation", i: "bell", tag: "Depends", why: "Counts only for enterprises **not** using EMU that pay with **volume (invoiced) licensing**. Otherwise it's free until accepted." },
      { n: "Billing manager", i: "credit-card", tag: "Free", why: "Billing managers don't use a license — unless they're also an org member." },
      { n: "EMU setup user", i: "gear", tag: "Free", why: "The `SHORTCODE_admin` setup user doesn't use a license." },
      { n: "GitHub App / bot", i: "apps", tag: "Free", why: "GitHub Apps aren't people, so they don't use licenses." },
      { n: "Same person on GHES and GHEC", i: "sync", tag: "1 license", why: "With **license sync** through GitHub Connect, they're counted **once**." },
    ];
    el.innerHTML = `<div class="tier">${P.map((x, i) => `<button type="button" class="node" data-i="${i}">${ic(x.i)}${esc(x.n)}<span class="tag">?</span></button>`).join("")}</div>
      <div class="seq-controls"><button type="button" class="btn btn-ghost btn-sm" data-all>${ic("eye")}Reveal all</button><button type="button" class="btn btn-ghost btn-sm" data-reset>${ic("undo")}Reset</button></div>
      <div class="dg-panel"><b class="t">${ic("question")}Does it use a license?</b>Guess first, then click a person to check.</div>`;
    const panel = el.querySelector(".dg-panel");
    const reveal = (b) => { const x = P[b.dataset.i]; b.querySelector(".tag").textContent = x.tag; return x; };
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".node");
      if (b) {
        const x = reveal(b);
        el.querySelectorAll(".node").forEach((n) => n.classList.toggle("sel", n === b));
        setPanel(panel, x.tag === "Free" ? "check-circle" : "id-badge", `${x.n}: ${x.tag}`, `<div>${md(x.why)}</div>`);
      } else if (e.target.closest("[data-all]")) {
        el.querySelectorAll(".node").forEach(reveal);
        setPanel(panel, "id-badge", "Rule of thumb", `<div>${md("**People with access to private or internal content use a license.** Bots, billing-only roles and public-only collaborators don't.")}</div>`);
      } else if (e.target.closest("[data-reset]")) {
        el.querySelectorAll(".node").forEach((n) => { n.classList.remove("sel"); n.querySelector(".tag").textContent = "?"; });
      }
    });
  },

  seatCalc(el) {
    const S = { users: 500, ghes: false, ghesUsers: 300, overlap: 60, sync: true, sp: 200, cs: 150, plan: "business", cp: 400 };
    const PLANS = { none: ["None", 0], business: ["Copilot Business", 19], enterprise: ["Copilot Enterprise", 39], access: ["Copilot access", 0] };
    const slider = (k, label, min, max, step, hint = "") =>
      `<div class="slider"><label>${esc(label)} <output data-o="${k}"></output></label><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}" aria-label="${esc(label)}">${hint ? `<small>${esc(hint)}</small>` : ""}</div>`;
    el.innerHTML = `<div class="calc"><div>
        ${slider("users", "GitHub Enterprise users", 10, 5000, 10, "Everyone who needs a GitHub Enterprise license")}
        <label class="switch"><input type="checkbox" data-s="ghes"> Also running GitHub Enterprise Server</label>
        <div data-ghes hidden>
          ${slider("ghesUsers", "GHES users", 0, 3000, 10)}
          ${slider("overlap", "…also using the cloud (%)", 0, 100, 5)}
          <label class="switch"><input type="checkbox" data-s="sync" checked> License sync (GitHub Connect)</label>
        </div>
        ${slider("sp", "Secret Protection committers", 0, 5000, 10, "Active committers — pushed in the last 90 days")}
        ${slider("cs", "Code Security committers", 0, 5000, 10)}
        <div class="slider"><label>Copilot plan</label>${seg(Object.entries(PLANS).map(([k, v]) => [k, v[0]]), S.plan)}</div>
        ${slider("cp", "Copilot seats", 0, 5000, 10)}
      </div>
      <div class="result"><div class="cap">Estimated monthly list price</div><div class="big" data-total></div><div class="lines" data-lines></div><div class="stack-bar" data-bar></div>
        <div class="legend"><span><i style="background:var(--g5)"></i>Enterprise</span><span><i style="background:var(--teal)"></i>Secret Prot.</span><span><i style="background:var(--g7)"></i>Code Sec.</span><span><i style="background:var(--plum)"></i>Copilot</span></div>
        <small style="display:block;margin-top:10px;color:var(--muted);font-size:12px">List prices in USD before discounts. Excludes metered usage such as Actions minutes and extra AI credits.</small>
      </div></div>`;
    const q = (s) => el.querySelector(s);
    const render = () => {
      const overlapN = S.ghes ? Math.min(Math.round((S.ghesUsers * S.overlap) / 100), S.users) : 0;
      const lic = S.users + (S.ghes ? S.ghesUsers - (S.sync ? overlapN : 0) : 0);
      ["sp", "cs", "cp"].forEach((k) => {
        const inp = q(`[data-k="${k}"]`);
        inp.max = lic;
        S[k] = Math.min(S[k], lic);
        inp.value = S[k];
      });
      el.querySelectorAll("output[data-o]").forEach((o) => {
        const k = o.dataset.o;
        o.textContent = k === "overlap" ? `${S[k]}%` : S[k].toLocaleString("en-US");
      });
      q("[data-ghes]").hidden = !S.ghes;
      const [plan, price] = PLANS[S.plan];
      const cpN = S.plan === "none" ? 0 : S.cp;
      q('[data-k="cp"]').closest(".slider").style.opacity = S.plan === "none" ? 0.45 : 1;
      const parts = [
        [`GHE licenses · ${lic.toLocaleString("en-US")} × $21`, lic * 21, "var(--g5)"],
        [`Secret Protection · ${S.sp} × $19`, S.sp * 19, "var(--teal)"],
        [`Code Security · ${S.cs} × $30`, S.cs * 30, "var(--g7)"],
        [S.plan === "none" ? "Copilot · none" : `${plan} · ${cpN} × $${price}${S.plan === "access" ? " + AI credits" : ""}`, cpN * price, "var(--plum)"],
      ];
      const total = parts.reduce((s, p) => s + p[1], 0);
      q("[data-total]").textContent = money(total);
      const saved = S.ghes && S.sync && overlapN ? `<div><span>License sync saves ${overlapN} seats</span><b>−${money(overlapN * 21)}</b></div>` : "";
      q("[data-lines]").innerHTML = parts.map(([l, v]) => `<div><span>${esc(l)}</span><b>${money(v)}</b></div>`).join("") + saved + `<div class="tot"><span>Per year</span><b>${money(total * 12)}</b></div>`;
      q("[data-bar]").innerHTML = parts.map(([, v, c]) => `<i style="width:${total ? (v / total) * 100 : 0}%;background:${c}"></i>`).join("");
    };
    el.addEventListener("input", (e) => {
      const k = e.target.dataset.k;
      if (k) { S[k] = Number(e.target.value); render(); }
    });
    el.addEventListener("change", (e) => {
      const s = e.target.dataset.s;
      if (s) { S[s] = e.target.checked; render(); }
    });
    el.querySelector(".seg").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      segOn(b.parentElement, b);
      S.plan = b.dataset.v;
      render();
    });
    render();
  },

  accountModel(el) {
    const M = {
      personal: {
        flow: [["person", "@mona", "owned by the developer"], ["link", "SAML identity", "mona@octocorp.com"], ["organization", "Enterprise orgs", "access granted"]],
        caps: [1, 1, 1, 0, 1, 0, 0],
        title: "Personal accounts + SAML SSO",
        d: "Developers bring their own GitHub account. SAML SSO checks with the IdP before they can reach the enterprise's resources.",
        best: "Companies that want developers active in open source with one identity.",
      },
      emu: {
        flow: [["passkey-fill", "Identity provider", "Entra ID · Okta · Ping"], ["sync", "SCIM", "creates & removes"], ["person", "mona_octocorp", "owned by the company"]],
        caps: [0, 0, 0, 1, 1, 1, 1],
        title: "Enterprise Managed Users",
        d: "The IdP creates, updates and removes every account through SCIM. Accounts can only work inside the enterprise.",
        best: "Regulated or security-focused companies that want full central control.",
      },
    };
    const CAPS = ["Create public repos and gists", "Contribute to open source", "Developer chooses the username", "Accounts created and removed by the IdP", "Read public repositories", "Available with data residency (GHE.com)", "Conditional Access Policies (Entra ID OIDC)"];
    el.innerHTML = `${seg([["personal", "Personal accounts + SAML"], ["emu", "Enterprise Managed Users"]], "personal")}
      <div class="tier dg-flow" style="margin-top:16px"></div><div class="caps"></div><div class="dg-panel"></div>`;
    const render = (k) => {
      const m = M[k];
      el.querySelector(".dg-flow").innerHTML = m.flow.map(([i, n, s]) => `<div class="node${k === "emu" && i === "passkey-fill" ? " ent" : ""}">${ic(i)}<span>${esc(n)}<br><small style="font-weight:500;opacity:.75">${esc(s)}</small></span></div>`).join(arrow);
      el.querySelector(".caps").innerHTML = CAPS.map((c, i) => `<div class="cap${m.caps[i] ? " yes" : ""}">${ic(m.caps[i] ? "check" : "x")}${esc(c)}</div>`).join("");
      setPanel(el.querySelector(".dg-panel"), k === "emu" ? "shield-lock" : "person", m.title, `<div>${md(m.d)}</div><div style="margin-top:6px">${md("**Best for:** " + m.best)}</div>`);
    };
    el.querySelector(".seg").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      segOn(b.parentElement, b);
      render(b.dataset.v);
    });
    render("personal");
  },

  authFlow(el) {
    const MODES = {
      saml: {
        label: "SAML (personal accounts)",
        lanes: [["person", "Developer"], ["mark-github", "GitHub"], ["passkey-fill", "Company IdP"]],
        steps: [
          [0, 1, "Request", "The developer signs in to their **personal GitHub account** and opens an enterprise resource."],
          [1, 2, "SAML request", "GitHub sees the enterprise requires SSO and **redirects to the company IdP**."],
          [2, 2, "Password + MFA", "The developer signs in at the IdP with their company credentials and MFA."],
          [2, 1, "Signed assertion", "The IdP sends a **signed SAML response** confirming who they are."],
          [1, 0, "Access granted", "GitHub links the **SAML identity** to the account and grants access for the session."],
        ],
      },
      emu: {
        label: "EMU + OIDC",
        lanes: [["person", "Managed user"], ["mark-github", "GitHub"], ["passkey-fill", "Entra ID"]],
        steps: [
          [0, 1, "Sign in", "The user visits GitHub and chooses **Sign in with SSO** — managed users have no GitHub password."],
          [1, 2, "OIDC request", "GitHub redirects to **Entra ID** using OpenID Connect."],
          [2, 2, "Checks", "Entra ID checks credentials, MFA and **Conditional Access Policies** (for example, a compliant device)."],
          [2, 1, "ID token", "Entra ID returns a signed **ID token**."],
          [1, 0, "mona_octocorp", "The user is signed in as their **managed account**. GitHub keeps enforcing IP conditions from CAP for web, API and Git."],
        ],
      },
      scim: {
        label: "SCIM provisioning",
        lanes: [["briefcase", "HR system"], ["passkey-fill", "IdP"], ["mark-github", "GitHub"]],
        steps: [
          [0, 1, "New starter", "HR adds a new starter. The IdP account is created and **assigned to the GitHub app**."],
          [1, 2, "POST /Users", "The IdP sends a **SCIM request** — with EMU, GitHub creates the managed account automatically."],
          [1, 2, "Group change", "When IdP group membership changes, SCIM **updates team membership** in GitHub."],
          [0, 1, "Leaver", "Later, HR marks the person as a leaver and the IdP deactivates them."],
          [1, 2, "Deactivate", "SCIM **suspends the GitHub account** — access is removed immediately, with no manual clean-up."],
        ],
      },
    };
    let mode = "saml", i = -1, stop = null;
    el.innerHTML = `${seg(Object.entries(MODES).map(([k, m]) => [k, m.label]), mode)}
      <div class="seq" style="margin-top:14px"><div class="seq-head"></div><div class="seq-canvas"><div class="rail"></div><div class="packet" style="opacity:0"></div></div><div class="seq-steps"></div>
      <div class="seq-controls"><button type="button" class="btn btn-primary btn-sm" data-play>${ic("play")}Play</button><button type="button" class="btn btn-ghost btn-sm" data-prev>${ic("chevron-left")}Back</button><button type="button" class="btn btn-ghost btn-sm" data-next>Next${ic("chevron-right")}</button><button type="button" class="btn btn-ghost btn-sm" data-reset>${ic("undo")}Reset</button></div></div>`;
    const head = el.querySelector(".seq-head"), canvas = el.querySelector(".seq-canvas"), packet = el.querySelector(".packet"), stepsEl = el.querySelector(".seq-steps"), playBtn = el.querySelector("[data-play]");
    const laneX = (k) => {
      const n = MODES[mode].lanes.length, w = canvas.clientWidth, col = (w - 8 * (n - 1)) / n;
      return k * (col + 8) + col / 2;
    };
    const build = () => {
      const m = MODES[mode];
      head.style.gridTemplateColumns = `repeat(${m.lanes.length}, 1fr)`;
      head.innerHTML = m.lanes.map(([icn, n]) => `<div class="lane">${ic(icn)}${esc(n)}</div>`).join("");
      stepsEl.innerHTML = m.steps.map((s, k) => `<div class="seq-step" data-k="${k}"><span class="sn">${k + 1}</span><span>${md(s[3])}</span></div>`).join("");
      i = -1;
      packet.style.opacity = 0;
    };
    const show = (k) => {
      const m = MODES[mode];
      i = Math.max(-1, Math.min(k, m.steps.length - 1));
      stepsEl.querySelectorAll(".seq-step").forEach((s, n) => { s.classList.toggle("on", n === i); s.classList.toggle("past", n < i); });
      if (i < 0) { packet.style.opacity = 0; head.querySelectorAll(".lane").forEach((l) => l.classList.remove("active")); return; }
      const [from, to, label] = m.steps[i];
      head.querySelectorAll(".lane").forEach((l, n) => l.classList.toggle("active", n === from || n === to));
      packet.innerHTML = `${ic(to === from ? "shield-check" : "arrow-right")}${esc(label)}`;
      packet.style.transition = "none";
      packet.style.setProperty("--x", `${laneX(from)}px`);
      packet.style.opacity = 1;
      void packet.offsetWidth;
      packet.style.transition = "";
      requestAnimationFrame(() => packet.style.setProperty("--x", `${laneX(to)}px`));
    };
    const pause = () => { if (stop) stop(); stop = null; playBtn.innerHTML = `${ic("play")}Play`; };
    const play = () => {
      if (stop) return pause();
      if (i >= MODES[mode].steps.length - 1) show(-1);
      playBtn.innerHTML = `${ic("circle")}Pause`;
      show(i + 1);
      stop = every(el, RM() ? 900 : 1900, () => {
        if (i >= MODES[mode].steps.length - 1) return pause();
        show(i + 1);
      });
    };
    el.addEventListener("click", (e) => {
      const t = e.target;
      const sb = t.closest(".seg button");
      if (sb) { pause(); segOn(sb.parentElement, sb); mode = sb.dataset.v; build(); return; }
      if (t.closest("[data-play]")) return play();
      if (t.closest("[data-next]")) { pause(); return show(i + 1); }
      if (t.closest("[data-prev]")) { pause(); return show(i - 1); }
      if (t.closest("[data-reset]")) { pause(); return show(-1); }
      const st = t.closest(".seq-step");
      if (st) { pause(); show(Number(st.dataset.k)); }
    });
    build();
  },

  roleLadder(el) {
    const R = [
      ["Read", "View and clone code, open issues and comment.", "Stakeholders and other teams"],
      ["Triage", "Manage issues and pull requests without write access.", "Project managers"],
      ["Write", "Push code and merge pull requests.", "Developers"],
      ["Maintain", "Manage the repository without access to sensitive or destructive actions.", "Team leads"],
      ["Admin", "Full control, including security, access and deleting the repository.", "Repository owners"],
    ];
    const CAPS = [["Read and clone code", 0], ["Open and comment on issues", 0], ["Label, assign and close issues and PRs", 1], ["Push to branches", 2], ["Merge pull requests", 2], ["Manage topics, wikis and Pages settings", 3], ["Manage rulesets and branch protection", 4], ["Manage access and security settings", 4], ["Delete or transfer the repository", 4]];
    el.innerHTML = `<div class="ladder">${R.map((r, k) => `<button type="button" class="rung" data-k="${k}" style="height:${56 + k * 26}px">${esc(r[0])}</button>`).join("")}</div><div class="caps"></div><div class="dg-panel"></div>`;
    const pick = (k) => {
      el.querySelectorAll(".rung").forEach((b, n) => b.classList.toggle("lit", n <= k));
      el.querySelector(".caps").innerHTML = CAPS.map(([c, min]) => `<div class="cap${k >= min ? " yes" : ""}">${ic(k >= min ? "check" : "lock")}${esc(c)}</div>`).join("");
      setPanel(el.querySelector(".dg-panel"), "person", R[k][0], `<div>${md(R[k][1])}</div><div style="margin-top:4px;color:var(--muted)">Typical: ${esc(R[k][2])}</div>`);
    };
    el.addEventListener("click", (e) => { const b = e.target.closest(".rung"); if (b) pick(Number(b.dataset.k)); });
    pick(2);
  },

  policyCascade(el) {
    const POL = [["fork", "Forking private repos"], ["public", "Creating public repos"], ["cloud", "Copilot in the cloud"]];
    const ORGS = ["octocorp-web", "octocorp-mobile", "octocorp-data"];
    const state = { pol: "fork", ent: "none", org: { fork: ["Allowed", "Blocked", "Allowed"], public: ["Blocked", "Allowed", "Blocked"], cloud: ["Allowed", "Allowed", "Blocked"] } };
    el.innerHTML = `<div class="casc">
      <div class="casc-ent"><div class="lbl">${ic("globe")}Enterprise policy</div>
        <div class="dg-row" style="margin-top:10px;align-items:center">${seg(POL, state.pol, "data-pol")}${seg([["allow", "Enforce: Allowed"], ["block", "Enforce: Blocked"], ["none", "No policy"]], state.ent, "data-ent")}</div></div>
      <div class="casc-arrows"><span></span><span></span><span></span></div>
      <div class="casc-orgs">${ORGS.map((o, k) => `<div class="org-card" data-k="${k}"><div class="on">${ic("organization")}${esc(o)}</div><select aria-label="${esc(o)} setting"><option>Allowed</option><option>Blocked</option></select><div class="state"></div></div>`).join("")}</div>
    </div><div class="dg-panel"></div>`;
    const render = (bump) => {
      const locked = state.ent !== "none";
      const forced = state.ent === "allow" ? "Allowed" : "Blocked";
      el.querySelector(".casc-arrows").classList.toggle("locked", locked);
      el.querySelectorAll(".org-card").forEach((card, k) => {
        const sel = card.querySelector("select");
        card.classList.toggle("locked", locked);
        sel.disabled = locked;
        sel.value = locked ? forced : state.org[state.pol][k];
        card.querySelector(".state").innerHTML = locked ? `${ic("lock")}Locked by enterprise` : `${ic("unlock")}Org decides`;
        if (bump) { card.classList.remove("bump"); void card.offsetWidth; card.classList.add("bump"); }
      });
      const name = POL.find((p) => p[0] === state.pol)[1];
      setPanel(el.querySelector(".dg-panel"), locked ? "lock" : "unlock", locked ? `${name}: enforced` : `${name}: no policy`,
        `<div>${md(locked ? `The enterprise enforces **${forced}** for every organization. Org owners see the setting but **can't change it**.` : "The enterprise leaves it to each organization. Org owners can choose — try changing an org's setting.")}</div>`);
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".seg button");
      if (!b) return;
      segOn(b.parentElement, b);
      if (b.dataset.pol) state.pol = b.dataset.pol;
      if (b.dataset.ent) state.ent = b.dataset.ent;
      render(!!b.dataset.ent);
    });
    el.addEventListener("change", (e) => {
      const card = e.target.closest(".org-card");
      if (card) state.org[state.pol][card.dataset.k] = e.target.value;
    });
    render(false);
  },

  rulesetStack(el) {
    const RULES = [["pr", "Require a pull request"], ["a1", "Require 1 approval"], ["a2", "Require 2 approvals"], ["ci", "Require status checks"], ["cq", "Require code scanning results"], ["ff", "Block force pushes"], ["sig", "Require signed commits"], ["path", "Block .env files (push rule)"]];
    const LV = [["ent", "Enterprise", "globe"], ["org", "Organization", "organization"], ["repo", "Repository", "repo"]];
    const on = { ent: new Set(["ff", "cq"]), org: new Set(["pr", "a1"]), repo: new Set(["a2", "ci"]) };
    const rule = (lv, [k, n]) => `<div class="rs-rule" data-lv="${lv}" data-k="${k}" role="checkbox" tabindex="0"><span class="bx">${ic("check")}</span>${esc(n)}</div>`;
    el.innerHTML = `<div class="rs">${LV.map(([lv, n, i]) => `<div class="rs-col"><h6>${ic(i)}${n}</h6>${RULES.map((r) => rule(lv, r)).join("")}</div>`).join("")}<div class="rs-col rs-eff"><h6>${ic("shield-check")}Effective rules</h6><div data-eff></div></div></div><div class="dg-panel"></div>`;
    const render = () => {
      el.querySelectorAll(".rs-col:not(.rs-eff) .rs-rule").forEach((r) => {
        const v = on[r.dataset.lv].has(r.dataset.k);
        r.classList.toggle("on", v);
        r.setAttribute("aria-checked", v);
      });
      const has = (k) => LV.filter(([lv]) => on[lv].has(k)).map(([, n]) => n.slice(0, 3));
      const eff = RULES.filter(([k]) => has(k).length && !(k === "a1" && has("a2").length));
      el.querySelector("[data-eff]").innerHTML = eff.length
        ? eff.map(([k, n]) => `<div class="rs-rule on"><span class="bx">${ic("check")}</span>${esc(n)}<span class="from">${has(k).join("+")}</span></div>`).join("")
        : `<div style="font-size:12.5px;color:var(--muted);padding:6px">No rules — anything goes!</div>`;
      const superseded = has("a1").length && has("a2").length;
      setPanel(el.querySelector(".dg-panel"), "shield-check", `${eff.length} rules apply to this branch`,
        `<div>${md("Rulesets from every level **apply together**. Where rules overlap, the **most restrictive** wins.")}</div>${superseded ? `<div style="margin-top:4px">${md("Here, **2 approvals** beats 1 approval.")}</div>` : ""}`);
    };
    const toggle = (r) => { const s = on[r.dataset.lv]; s.has(r.dataset.k) ? s.delete(r.dataset.k) : s.add(r.dataset.k); render(); };
    el.addEventListener("click", (e) => { const r = e.target.closest(".rs-rule[data-lv]"); if (r) toggle(r); });
    el.addEventListener("keydown", (e) => { const r = e.target.closest(".rs-rule[data-lv]"); if (r && (e.key === " " || e.key === "Enter")) { e.preventDefault(); toggle(r); } });
    render();
  },

  ghasPipeline(el) {
    const ST = [
      { n: "Code", s: "In the IDE", i: "file-code", d: "The cheapest place to fix anything — while the developer is typing.", f: [["cp", "Copilot completions, chat and agent mode"], ["cp", "Ask Copilot to explain and fix code"]] },
      { n: "Push", s: "Commit & push", i: "git-commit", d: "Stop problems before they ever reach the repository.", f: [["sp", "Push protection blocks secrets"], ["sp", "Delegated bypass for exceptions"], ["free", "Push rulesets block risky files"]] },
      { n: "Pull request", s: "Review", i: "git-pull-request", d: "Findings appear right in the pull request, with fixes.", f: [["cs", "CodeQL code scanning alerts"], ["cs", "Copilot Autofix suggestions"], ["cs", "Dependency review"], ["cp", "Copilot code review"]] },
      { n: "Merge", s: "Default branch", i: "git-branch", d: "Keep the main branch healthy over time.", f: [["sp", "Secret scanning of full history"], ["cs", "Code scanning on the default branch"], ["free", "Dependabot alerts and security updates"], ["free", "Rulesets require checks before merge"]] },
      { n: "At scale", s: "Across the org", i: "telescope", d: "Security teams see and reduce risk everywhere.", f: [["free", "Security overview: coverage and risk"], ["cs", "Security campaigns for existing debt"], ["sp", "Validity checks prioritise live secrets"], ["free", "Security configurations and SBOM export"]] },
    ];
    const LEG = { sp: ["Secret Protection", "var(--teal)"], cs: ["Code Security", "var(--g5)"], free: ["Free / platform", "var(--sage)"], cp: ["Copilot", "var(--plum)"] };
    let cur = 0, stop = null;
    el.innerHTML = `<div class="pipe"><div class="pipe-track"><i></i></div>${ST.map((s, k) => `<div class="stage" data-k="${k}" role="button" tabindex="0"><div class="si">${ic(s.i)}</div><b>${esc(s.n)}</b><small>${esc(s.s)}</small></div>`).join("")}</div>
      <div class="legend">${Object.values(LEG).map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>
      <div class="dg-panel"></div><div class="seq-controls"><button type="button" class="btn btn-primary btn-sm" data-play>${ic("play")}Play the journey</button></div>`;
    const pick = (k) => {
      cur = k;
      el.querySelectorAll(".stage").forEach((s, n) => { s.classList.toggle("on", n === k); s.classList.toggle("past", n < k); });
      el.querySelector(".pipe-track i").style.setProperty("--p", (k / (ST.length - 1)).toFixed(3));
      const s = ST[k];
      setPanel(el.querySelector(".dg-panel"), s.i, `${s.n} — ${s.s}`, `<div style="margin-bottom:6px">${md(s.d)}</div>${s.f.map(([t, n]) => `<span class="feat ${t}">${ic(t === "cp" ? "copilot" : t === "free" ? "check-circle" : "shield")}${esc(n)}</span>`).join("")}`);
    };
    const halt = () => { if (stop) stop(); stop = null; };
    el.addEventListener("click", (e) => {
      const s = e.target.closest(".stage");
      if (s) { halt(); return pick(Number(s.dataset.k)); }
      if (e.target.closest("[data-play]")) {
        halt();
        pick(0);
        stop = every(el, RM() ? 800 : 1600, () => (cur >= ST.length - 1 ? halt() : pick(cur + 1)));
      }
    });
    el.addEventListener("keydown", (e) => { const s = e.target.closest(".stage"); if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(Number(s.dataset.k)); } });
    pick(0);
  },

  budgetSim(el) {
    const PROD = {
      actions: ["Actions minutes", "New jobs that need paid minutes won't start until the budget is raised or the month resets."],
      ai: ["AI credits (Copilot)", "Paid AI credit usage stops. Code completions keep working because they don't use credits."],
      codespaces: ["Codespaces", "Codespaces can't be created or resumed until the budget is raised or the month resets."],
    };
    const S = { prod: "actions", budget: 1000, spend: 600, stop: true };
    const C = 2 * Math.PI * 88;
    el.innerHTML = `${seg(Object.entries(PROD).map(([k, v]) => [k, v[0]]), S.prod)}
      <div class="budget" style="margin-top:14px">
        <svg class="gauge" viewBox="0 0 210 210" role="img" aria-label="Budget used"><circle class="track" cx="105" cy="105" r="88" fill="none" stroke-width="16"/><circle class="fill" cx="105" cy="105" r="88" fill="none" stroke-width="16" stroke-linecap="round" transform="rotate(-90 105 105)" stroke-dasharray="${C}" stroke-dashoffset="${C}"/><text x="105" y="108" font-size="36" font-weight="800" fill="currentColor" data-pct>0%</text><text x="105" y="134" font-size="12.5" fill="currentColor" opacity=".6" data-sub></text></svg>
        <div>
          <div class="slider"><label>Monthly budget <output data-o="budget"></output></label><input type="range" data-k="budget" min="100" max="5000" step="50" value="${S.budget}" aria-label="Monthly budget"></div>
          <div class="slider"><label>Usage this month <output data-o="spend"></output></label><input type="range" data-k="spend" min="0" max="${S.budget * 1.5}" step="10" value="${S.spend}" aria-label="Usage this month"></div>
          <label class="switch"><input type="checkbox" data-s="stop" checked> Stop usage when budget is reached</label>
          <button type="button" class="btn btn-ghost btn-sm" data-play>${ic("play")}Simulate the month</button>
          <div class="alerts">
            <div class="alert-row" data-t="75">${ic("bell")}75% — email alert to budget owners</div>
            <div class="alert-row" data-t="90">${ic("bell")}90% — second alert</div>
            <div class="alert-row stop" data-t="100">${ic("alert")}<span data-stoptext></span></div>
          </div>
        </div>
      </div><div class="dg-panel"></div>`;
    const q = (s) => el.querySelector(s);
    const render = () => {
      const used = S.stop ? Math.min(S.spend, S.budget) : S.spend;
      const pct = (used / S.budget) * 100;
      const fill = q("circle.fill");
      fill.style.strokeDashoffset = C * (1 - Math.min(pct, 100) / 100);
      fill.style.stroke = pct >= 100 ? "var(--rose)" : pct >= 75 ? "var(--amber)" : "var(--g5)";
      q("[data-pct]").textContent = `${Math.round(pct)}%`;
      q("[data-sub]").textContent = `${money(used)} of ${money(S.budget)}`;
      q('[data-o="budget"]').textContent = money(S.budget);
      q('[data-o="spend"]').textContent = money(S.spend);
      el.querySelectorAll(".alert-row").forEach((r) => r.classList.toggle("fired", pct >= Number(r.dataset.t)));
      q("[data-stoptext]").textContent = `100% — budget reached · ${S.stop ? "usage stopped" : "usage continues (alerts only)"}`;
      const [name, stopMsg] = PROD[S.prod];
      const panel = q(".dg-panel");
      if (S.spend >= S.budget && S.stop) setPanel(panel, "shield-x", `${name}: usage stopped`, `<div>${md(stopMsg)}</div>`);
      else if (S.spend > S.budget) setPanel(panel, "alert", `${name}: over budget by ${money(S.spend - S.budget)}`, `<div>${md("Alerts were sent, but **stop usage is off**, so usage — and the bill — keeps growing.")}</div>`);
      else setPanel(panel, "graph", `${name}: within budget`, `<div>${md(pct >= 75 ? "Alerts have gone to the budget owners. Usage continues." : "All good. Alerts fire at **75%**, **90%** and **100%**.")}</div>`);
    };
    let raf;
    el.addEventListener("input", (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      cancelAnimationFrame(raf);
      S[k] = Number(e.target.value);
      if (k === "budget") { const sp = q('[data-k="spend"]'); sp.max = S.budget * 1.5; S.spend = Math.min(S.spend, S.budget * 1.5); sp.value = S.spend; }
      render();
    });
    el.addEventListener("change", (e) => { if (e.target.dataset.s) { S.stop = e.target.checked; render(); } });
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".seg button");
      if (b) { segOn(b.parentElement, b); S.prod = b.dataset.v; render(); return; }
      if (!e.target.closest("[data-play]")) return;
      cancelAnimationFrame(raf);
      const target = S.budget * 1.3, dur = RM() ? 1 : 3200, t0 = performance.now(), sp = q('[data-k="spend"]');
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        S.spend = Math.round(target * k / 10) * 10;
        sp.value = S.spend;
        render();
        if (k < 1 && el.isConnected) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    render();
  },

  costCenters(el) {
    const T = [
      { id: "u1", n: "mona", i: "person", d: "Copilot Business", a: 19 },
      { id: "u2", n: "octocat", i: "person", d: "Copilot Enterprise", a: 39 },
      { id: "u3", n: "jdoe", i: "person", d: "Extra AI credits", a: 55 },
      { id: "o1", n: "web-platform", i: "organization", d: "Actions minutes", a: 420 },
      { id: "o2", n: "data-science", i: "organization", d: "Codespaces", a: 180 },
      { id: "r1", n: "ml-pipeline", i: "repo", d: "Larger runners", a: 310 },
      { id: "r2", n: "mobile-app", i: "repo", d: "macOS minutes", a: 260 },
    ];
    const BOX = [["pool", "Unassigned — enterprise pays"], ["pay", "Payments BU"], ["mob", "Mobile BU"]];
    const where = Object.fromEntries(T.map((t) => [t.id, "pool"]));
    let target = "pay";
    el.innerHTML = `<div class="cc">${BOX.map(([k, n]) => `<div class="${k === "pool" ? "cc-pool" : "cc-box"}" data-box="${k}"><h6><span>${esc(n)}</span><b></b></h6><div data-toks></div></div>`).join("")}</div>
      <div class="dg-panel"><b class="t">${ic("light-bulb")}How to play</b>Click a cost center to target it, then click users, orgs or repos to move them in. Click again to send them back.</div>`;
    const render = () => {
      BOX.forEach(([k]) => {
        const box = el.querySelector(`[data-box="${k}"]`);
        box.classList.toggle("target", k === target);
        const items = T.filter((t) => where[t.id] === k);
        box.querySelector("[data-toks]").innerHTML = items.map((t) => `<button type="button" class="tok${k !== "pool" ? " picked" : ""}" data-id="${t.id}">${ic(t.i)}${esc(t.n)} <em>${esc(t.d)} · ${money(t.a)}</em></button>`).join("") || `<div style="font-size:12px;color:var(--muted)">Empty</div>`;
        box.querySelector("h6 b").textContent = money(items.reduce((s, t) => s + t.a, 0));
      });
    };
    el.addEventListener("click", (e) => {
      const tok = e.target.closest(".tok");
      if (tok) {
        const id = tok.dataset.id;
        where[id] = where[id] === "pool" ? target : "pool";
        render();
        const t = T.find((x) => x.id === id);
        const name = BOX.find((b) => b[0] === where[id])[1];
        setPanel(el.querySelector(".dg-panel"), "credit-card", `${t.n} → ${name}`, `<div>${md(where[id] === "pool" ? "Back to the enterprise's default bill." : `Its **${t.d}** spend is now attributed to **${name}**. A resource can belong to only **one** cost center.`)}</div>${ul(["Cost centers can hold **users**, **organizations** and **repositories**", "Each cost center can have its own **budget**", "Cost centers can be billed to a separate **Azure subscription**"])}`);
        return;
      }
      const box = e.target.closest("[data-box]");
      if (box && box.dataset.box !== "pool") { target = box.dataset.box; render(); }
    });
    render();
  },

  auditStream(el) {
    const SRC = [["person-add", "Member added", "`org.add_member`"], ["law", "Policy changed", "Enterprise or org setting updated"], ["repo", "Repository deleted", "`repo.destroy`"], ["git-commit", "Git push", "`git.push` (Git events)"], ["key", "Token used", "Token data shows which token acted"]];
    const DST = [
      ["Amazon S3", "database", "A bucket plus access keys — or OIDC, so no long-lived keys are stored."],
      ["Azure Blob Storage", "database", "A container and a SAS URL."],
      ["Azure Event Hubs", "pulse", "An event hub namespace and connection string — great for Microsoft Sentinel."],
      ["Datadog", "graph", "A Datadog API key and site."],
      ["Google Cloud Storage", "database", "A bucket and service-account JSON credentials."],
      ["Splunk", "search", "An HTTP Event Collector (HEC) endpoint and token."],
    ];
    el.innerHTML = `<div class="stream"><div class="src-list">${SRC.map(([i, n], k) => `<button type="button" class="src" data-s="${k}">${ic(i)}${esc(n)}</button>`).join("")}</div>
      <div class="hub"><div class="core2">${ic("log")}<br>Audit log stream</div>${[0, 1, 2, 3, 4].map((k) => `<span class="dot" style="animation-delay:${k * 0.32}s;top:${30 + k * 10}%"></span>`).join("")}</div>
      <div class="dst-list">${DST.map(([n, i], k) => `<button type="button" class="dst" data-d="${k}">${ic(i)}${esc(n)}</button>`).join("")}</div></div><div class="dg-panel"></div>`;
    const panel = el.querySelector(".dg-panel");
    const pickD = (k) => {
      el.querySelectorAll(".dst").forEach((d, n) => d.classList.toggle("on", n === k));
      const [n, i, d] = DST[k];
      setPanel(panel, i, `Stream to ${n}`, `<div>${md(d)}</div>${ul(["Events arrive within minutes", "Keep data as long as **your** policy requires", "Streaming to multiple endpoints is in **preview**"])}`);
    };
    el.addEventListener("click", (e) => {
      const d = e.target.closest(".dst");
      if (d) return pickD(Number(d.dataset.d));
      const s = e.target.closest(".src");
      if (s) {
        const [i, n, d2] = SRC[s.dataset.s];
        setPanel(panel, i, `Event: ${n}`, `<div>${md(d2)}</div><div style="margin-top:4px">${md("Every event records **who** (actor), **what** (action), **where** (org/repo) and **when**.")}</div>`);
      }
    });
    pickD(5);
  },

  ghesArch(el) {
    el.innerHTML = `<div class="arch">
      <div class="box wide"><span class="badge">Users</span><h6>${ic("people")}Developers, CI and integrations</h6><p>Connect to ghes.octocorp.com</p><div class="wire"></div></div>
      <div class="box" data-b="primary"><span class="badge">Primary</span><h6>${ic("server")}Primary appliance</h6><p>Serves all reads and writes</p></div>
      <div class="box" data-b="replica"><span class="badge">Replica</span><h6>${ic("sync")}HA replica</h6><p>Passive · continuously replicated</p></div>
      <div class="box wide"><span class="badge">Backups</span><h6>${ic("history")}backup-utils host</h6><p>Regular snapshots to separate storage</p></div>
    </div>
    <div class="seq-controls"><button type="button" class="btn btn-primary btn-sm" data-fail>${ic("zap")}Simulate a failure</button><button type="button" class="btn btn-ghost btn-sm" data-promote disabled>${ic("terminal")}Run ghe-repl-promote</button><button type="button" class="btn btn-ghost btn-sm" data-reset>${ic("undo")}Reset</button></div>
    <div class="dg-panel"></div>`;
    const q = (s) => el.querySelector(s);
    const P = q('[data-b="primary"]'), R = q('[data-b="replica"]'), panel = q(".dg-panel");
    const reset = () => {
      P.className = "box"; R.className = "box";
      P.querySelector(".badge").textContent = "Primary"; R.querySelector(".badge").textContent = "Replica";
      R.querySelector("p").textContent = "Passive · continuously replicated";
      q("[data-promote]").disabled = true; q("[data-fail]").disabled = false;
      setPanel(panel, "check-circle", "All healthy", `<div>${md("The primary serves users while the **replica** stays in sync. **backup-utils** takes snapshots in case of data loss or corruption.")}</div>`);
    };
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-fail]")) {
        P.classList.add("down"); P.querySelector(".badge").textContent = "Down";
        q("[data-promote]").disabled = false; q("[data-fail]").disabled = true;
        setPanel(panel, "alert", "The primary is down", `<div>${md("Users see errors. The replica has an up-to-date copy of the data, but it's **passive** — it won't take over on its own.")}</div>`);
      } else if (e.target.closest("[data-promote]")) {
        R.classList.add("promoted"); R.querySelector(".badge").textContent = "New primary";
        R.querySelector("p").textContent = "Promoted · serving traffic";
        q("[data-promote]").disabled = true;
        setPanel(panel, "check-circle", "Replica promoted", `${ul(["An admin runs `ghe-repl-promote` on the replica", "Update **DNS** (or the load balancer) so users reach it", "Afterwards, set up a **new replica** to restore protection"])}`);
      } else if (e.target.closest("[data-reset]")) reset();
    });
    reset();
  },

  runnerPicker(el) {
    const Q = {
      q1: ["Is the customer on GitHub Enterprise Server (self-hosted)?", [["Yes", "r_ghes"], ["No — Enterprise Cloud", "q2"]]],
      q2: ["Do jobs need to reach private resources, like internal databases or APIs?", [["Yes", "q3"], ["No", "q4"]]],
      q3: ["Are those resources in Azure?", [["Yes, Azure", "r_vnet"], ["No, elsewhere", "q3b"]]],
      q3b: ["Can their firewall allow a fixed list of IP addresses?", [["Yes", "r_static"], ["No", "r_self"]]],
      q4: ["Do builds need more power — more CPU or memory, GPUs or ARM?", [["Yes", "r_larger"], ["No", "q5"]]],
      q5: ["Do they want runners on their own Kubernetes, with their own images?", [["Yes", "r_arc"], ["No", "r_std"]]],
    };
    const RES = {
      r_ghes: ["Self-hosted runners (or ARC)", "server", "GHES uses self-hosted runners in the customer's network. **Actions Runner Controller** can autoscale them on Kubernetes."],
      r_vnet: ["Larger runners + Azure private networking", "cloud", "GitHub-managed runners placed inside the customer's **Azure virtual network**. No servers to patch."],
      r_static: ["Larger runners with static IPs", "globe", "Runners use IP addresses from a fixed range the firewall can allow."],
      r_self: ["Self-hosted runners in their network", "server", "Run runners next to the resources. Use **ARC** to autoscale and **ephemeral** runners for security."],
      r_larger: ["Larger runners", "cpu", "GitHub-hosted machines with more CPU and memory, plus GPU and ARM options. Their cost can use included compute on eligible plans; public-repository use is billed."],
      r_arc: ["Actions Runner Controller (ARC)", "container", "Autoscaling self-hosted runners on Kubernetes, with the customer's own images."],
      r_std: ["Standard GitHub-hosted runners", "check-circle", "Zero maintenance, a fresh VM for every job and included minutes. **The right default.**"],
    };
    let trail = [];
    const render = (id) => {
      const t = trail.length ? `<div class="dt-trail">${trail.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "";
      if (Q[id]) {
        const [q, opts] = Q[id];
        el.innerHTML = `${t}<div class="dt-q">${esc(q)}</div><div class="dt-opts">${opts.map(([l, n]) => `<button type="button" class="btn btn-ghost" data-n="${n}" data-l="${esc(l)}">${esc(l)}</button>`).join("")}</div>`;
      } else {
        const [n, i, d] = RES[id];
        el.innerHTML = `${t}<div class="dt-result"><b>${ic(i)}${esc(n)}</b><div style="margin-top:6px">${md(d)}</div></div><div class="seq-controls"><button type="button" class="btn btn-ghost btn-sm" data-restart>${ic("undo")}Start again</button></div>`;
      }
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-n]");
      if (b) { trail.push(b.dataset.l); return render(b.dataset.n); }
      if (e.target.closest("[data-restart]")) { trail = []; render("q1"); }
    });
    render("q1");
  },

  migrationPath(el) {
    const P = [
      ["Discover", "search", ["Inventory repos, sizes, pipelines, integrations and users", "Decide what to **archive** instead of migrating", "Choose account model and deployment"]],
      ["Pilot", "beaker", ["Migrate a few representative repos for a friendly team", "Validate SSO, permissions, Actions and integrations", "Collect feedback and fix gaps"]],
      ["Dry run", "sync", ["Run trial migrations for each wave", "**Time them** to plan freeze windows", "Fix blockers like very large files"]],
      ["Waves", "stack", ["Migrate in planned waves with clear communication", "Lock source repos during cut-over", "**Reclaim mannequins** afterwards"]],
      ["Optimize", "rocket", ["Turn on GHAS, Copilot and rulesets", "Decommission the old system", "Measure adoption and celebrate"]],
    ];
    el.innerHTML = `<div class="tl"><div class="tl-line"></div>${P.map(([n, i], k) => `<div class="tl-step" data-k="${k}" role="button" tabindex="0"><div class="dot2">${ic(i)}</div><b>${k + 1}. ${esc(n)}</b></div>`).join("")}</div><div class="dg-panel"></div>`;
    const pick = (k) => {
      el.querySelectorAll(".tl-step").forEach((s, n) => s.classList.toggle("on", n <= k));
      const [n, i, items] = P[k];
      setPanel(el.querySelector(".dg-panel"), i, `Phase ${k + 1}: ${n}`, ul(items));
    };
    el.addEventListener("click", (e) => { const s = e.target.closest(".tl-step"); if (s) pick(Number(s.dataset.k)); });
    el.addEventListener("keydown", (e) => { const s = e.target.closest(".tl-step"); if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(Number(s.dataset.k)); } });
    pick(0);
  },
};
