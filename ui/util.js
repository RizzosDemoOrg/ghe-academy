import { OCTICONS } from "./icons.js";

export const ic = (name, cls = "oct") => {
  const o = OCTICONS[name] || OCTICONS["dot-fill"];
  return `<svg class="${cls}" viewBox="${o.vb}" fill="currentColor" aria-hidden="true">${o.d}</svg>`;
};

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

// Escape first, then apply a tiny safe subset of Markdown.
const inline = (t) =>
  t
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?![*\w])/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

export const md = (s) =>
  esc(s)
    .split(/(`[^`]+`)/g)
    .map((part) => (/^`[^`]+`$/.test(part) ? `<code>${part.slice(1, -1)}</code>` : inline(part)))
    .join("");

export const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
