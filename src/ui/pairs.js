// The Pair check tab.
import { compare } from "../core/criteria.js";
import { tag } from "../core/evidence.js";
import { $, esc } from "./dom.js";
import { state } from "./state.js";


export function pairHtml(a, b) {
  const r = compare(a, b);
  const agrees = r.winner === a, disagree = r.winner && r.winner === b;
  const verdict = !r.winner ? "Toss-up" : `Criteria favor ${esc(r.winner.name)}`;
  const tag = !r.winner ? "" : agrees ? ' <span class="chip good">agrees with board</span>' : ' <span class="chip bad">board disagrees</span>';
  return `<div class="pair ${disagree ? "disagree" : ""}">
    <div class="who">#${a.boardRank} <b>${esc(a.name)}</b> <span class="muted">over</span> #${b.boardRank} <b>${esc(b.name)}</b></div>
    <div class="actions"><button class="small secondary" data-act="cmp" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Compare</button></div>
    <div class="verdict">${verdict}${r.basis ? ` <span class="muted">(${esc(r.basis.toLowerCase())})</span>` : ""}${tag}</div>
    <ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  </div>`;
}


export function renderPairs() {
  const b = state.board;
  if (b.length < 2) { $("pairsWrap").innerHTML = '<p class="hint">Need at least two wrestlers.</p>'; return; }
  let html = "";
  for (let i = 0; i < b.length - 1; i++) html += pairHtml(b[i], b[i + 1]);
  $("pairsWrap").innerHTML = html;
}
