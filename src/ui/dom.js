// Page helpers: element lookup, escaping, icons, copy and download.
import { VERDICT } from "../core/answers.js";
import { median } from "../core/util.js";

export const $ = id => document.getElementById(id);

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


export const ICON = {
  up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10l4-4 4 4"/></svg>',
  down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg>',
  edit: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10.5 2.5l3 3L6 13H3v-3z"/></svg>',
  dive: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>',
};

export function alertMsg(t) { $("parseMsg").textContent = t; $("parseMsg2").textContent = t; }


export function floSearchUrl(name) {
  return "https://www.google.com/search?q=" + encodeURIComponent(`site:flowrestling.org/people "${name}"`);
}


export function chips(list, cls, fmt) {
  if (!list.length) return '<span class="none">none</span>';
  return list.map(x => `<span class="chip ${cls}">${esc(fmt ? fmt(x) : x)}</span>`).join("");
}


export function natChip(e) {
  const cls = e.tier === "champion" ? "gold" : e.tier === "placer" ? "good" : "warn";
  return `<span class="chip ${cls}">${esc(e.year + " " + e.label)}</span>`;
}

export function heatColor(gap) {
  // gap = rater minus others' median; negative = rated higher than the room
  const g = Math.max(-10, Math.min(10, gap));
  if (Math.abs(g) < 2) return "";
  const a = (Math.abs(g) - 1) / 9 * 0.55 + 0.08;
  return g < 0 ? `background: rgba(30,107,69,${a.toFixed(2)})` : `background: rgba(166,50,42,${a.toFixed(2)})`;
}

export function fmtGap(x) { return (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(1); }

export function answerHtml(question, a, isHome) {
  const [label, cls] = VERDICT[a.verdict];
  return `<div class="answer"><div class="q"><span class="chip ${cls}">${label}</span> ${esc(question)}${isHome ? ' <span class="chip gold">your conference</span>' : ""}</div>
    <ul>${a.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>`;
}


export function download(filename, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}

export function sheetMsg(t) { $("sheetMsg").textContent = t; }

export async function copyOut(text, fallbackName, msgEl) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { download(fallbackName, text, "text/plain"); $(msgEl).textContent = "Clipboard is blocked here, so it was downloaded as a file."; return false; }
}


export function showTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".tabpane").forEach(p => p.classList.toggle("hidden", p.id !== "tab-" + name));
}
