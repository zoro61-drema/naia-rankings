// The Compare two tab.
import { opponents } from "../core/board-parser.js";
import { compare } from "../core/criteria.js";
import { fmtMatch } from "../core/flo-parser.js";
import { commonOpponents, profileMatchesVs, profileOf } from "../core/profiles.js";
import { $, esc } from "./dom.js";
import { state } from "./state.js";


export function renderCompareSelectors() {
  const opts = state.board.map(w => `<option value="${esc(w.id)}">#${w.boardRank} ${esc(w.name)}</option>`).join("");
  for (const [id, def] of [["cmpA", 0], ["cmpB", 1]]) {
    const sel = $(id), cur = sel.value;
    sel.innerHTML = opts;
    if (state.board.some(w => w.id === cur)) sel.value = cur;
    else if (state.board[def]) sel.value = state.board[def].id;
  }
}


export function renderCompare() {
  const a = state.board.find(w => w.id === $("cmpA").value), b = state.board.find(w => w.id === $("cmpB").value);
  if (!a || !b || a === b) { $("compareWrap").innerHTML = '<p class="hint">Pick two different wrestlers.</p>'; return; }
  const r = compare(a, b);
  let html = `<div class="crit head"><div></div>
    <div><b>#${a.boardRank} ${esc(a.name)}</b><div class="team">${esc(a.team)}</div></div>
    <div><b>#${b.boardRank} ${esc(b.name)}</b><div class="team">${esc(b.team)}</div></div></div>`;
  let lastTier = null;
  for (const row of r.rows) {
    if (row.tier && row.tier !== lastTier) { html += `<h3>${row.tier === "primary" ? "Primary criteria" : "Secondary criteria"}</h3>`; lastTier = row.tier; }
    html += `<div class="crit"><div class="lbl">${esc(row.label)}</div>
      <div class="${row.edge === "a" ? "win" : ""}">${esc(row.a)}</div>
      <div class="${row.edge === "b" ? "win" : ""}">${esc(row.b)}</div></div>`;
  }
  html += `<div class="verdict-box"><div class="verdict">${r.winner ? "Criteria favor " + esc(r.winner.name) : "Toss-up"}
    ${r.basis ? `<span class="hint">(${esc(r.basis)})</span>` : ""}</div>
    <ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
    ${compareProfilesHtml(a, b)}
    <h3>Rater comments</h3><div class="side">
    <div><b>${esc(a.name)}</b><div class="comment">${esc(a.comment) || '<span class="none">No comment</span>'}</div></div>
    <div><b>${esc(b.name)}</b><div class="comment">${esc(b.comment) || '<span class="none">No comment</span>'}</div></div></div>`;
  $("compareWrap").innerHTML = html;
}


export function compareProfilesHtml(a, b) {
  const pa = profileOf(a), pb = profileOf(b);
  if (!pa && !pb) return '<p class="hint" style="margin-top:12px">Attach FloWrestling results to both wrestlers in Deep dive to see their actual head-to-head and common opponents.</p>';
  if (!pa || !pb) return `<p class="hint" style="margin-top:12px">FloWrestling results are attached for ${esc((pa ? a : b).name)} only. Attach ${esc((pa ? b : a).name)}'s too to see common opponents.</p>`;
  let html = "<h3>Head-to-head on FloWrestling</h3>";
  const h = profileMatchesVs(a, b);
  const h2 = profileMatchesVs(b, a).map(x => ({ ...x, result: x.result === "W" ? "L" : "W" }));
  const all = h.length ? h : h2;
  html += all.length ? all.map(x => `<div>${x.result === "W" ? '<span class="chip good">' + esc(a.name) + " won</span>" : '<span class="chip bad">' + esc(b.name) + " won</span>"}
      ${esc(x.winType)} ${esc(x.score)}, ${esc(x.round)} <span class="muted">at ${esc(x.event)}, ${esc(x.date)}</span></div>`).join("") : '<p class="hint">They haven\'t wrestled in the pasted results.</p>';
  const co = commonOpponents(a, b);
  html += `<h3>Common opponents (${co.length})</h3>`;
  if (!co.length) return html + '<p class="hint">None in the pasted results.</p>';
  html += `<table><thead><tr><th>Opponent</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead><tbody>`;
  for (const c of co) {
    const cell = list => list.map(x => `<span class="chip ${x.result === "W" ? "good" : "bad"}">${esc(fmtMatch(x))}</span>`).join("");
    html += `<tr><td>${esc(c.opponent)} <span class="team">${esc(c.team)}</span></td><td>${cell(c.a)}</td><td>${cell(c.b)}</td></tr>`;
  }
  return html + "</tbody></table>";
}
