// Tiny helpers that build lesson blocks. Inline markup supported in text:
// **bold**, `code`, [label](https://url). Rendered safely by app.js.
export const p = (x) => ({ t: "p", x });
export const h = (x) => ({ t: "h", x });
export const list = (items, ordered = false) => ({ t: "list", items, ordered });
export const keys = (items) => ({ t: "keys", items });
export const terms = (items) => ({ t: "terms", items });
export const table = (head, rows) => ({ t: "table", head, rows });
export const shot = (src, cap, url, doc) => ({ t: "shot", src, cap, url, doc });
export const dg = (id, title, hint = "Interactive — click around") => ({ t: "diagram", id, title, hint });
export const quiz = (q, opts, a, why) => ({ t: "quiz", q, opts, a, why });
export const checklist = (id, items) => ({ t: "checklist", id, items });
export const flips = (items) => ({ t: "flips", items });
export const code = (x, label = "") => ({ t: "code", x, label });
const co = (k) => (title, x) => ({ t: "callout", k, title, x });
export const tip = co("tip");
export const analogy = co("analogy");
export const warn = co("warn");
export const talk = co("talk");
export const ask = co("ask");
export const fresh = co("new");

export const DOCS = "https://docs.github.com/en/enterprise-cloud@latest";
export const BILLING = "https://docs.github.com/en/billing";
export const GHES_DOCS = "https://docs.github.com/en/enterprise-server@latest";
