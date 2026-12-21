// The Changes tab and saved snapshots.
import { diffBoards } from "../core/evidence.js";
import { $, esc } from "./dom.js";
import { loadStore, snapshotsFor, state } from "./state.js";


export function renderChanges() {
  const snaps = snapshotsFor(state.weight);
  const sel = $("changesBase"), cur = sel.value;
  sel.innerHTML = snaps.map((s, i) => `<option value="${i}">${esc(s.label || "Untitled")}, ${new Date(s.savedAt).toLocaleDateString()}</option>`).reverse().join("");
  if (cur && snaps[cur]) sel.value = cur;
  const wrap = $("changesWrap");
  if (!snaps.length) { wrap.innerHTML = `<p class="hint">No saved snapshots for ${esc(state.weight)} lbs yet. Save one from the Board tab, then next week paste the new board to see what changed.</p>`; return; }
  if (!state.board.length) { wrap.innerHTML = '<p class="hint">Paste the current board first.</p>'; return; }
  const base = snaps[sel.value ?? snaps.length - 1];
  const d = diffBoards(base.board, state.board);
  let html = "";
  html += `<h3>Rank moves</h3>` + (d.moves.length ? d.moves.map(m => {
    const up = m.from > m.to;
    return `<div>${up ? '<span class="chip good">▲ ' + (m.from - m.to) + "</span>" : '<span class="chip bad">▼ ' + (m.to - m.from) + "</span>"}
      ${esc(m.w.name)}: #${m.from} → #${m.to}</div>`; }).join("") : '<p class="hint">No movement.</p>');
  html += `<h3>New on the board</h3>` + (d.added.length ? d.added.map(w => `<div><span class="chip good">new</span> #${w.boardRank} ${esc(w.name)} (${esc(w.team)})</div>`).join("") : '<p class="hint">None.</p>');
  html += `<h3>Dropped off</h3>` + (d.dropped.length ? d.dropped.map(w => `<div><span class="chip bad">out</span> was #${w.boardRank} ${esc(w.name)} (${esc(w.team)})</div>`).join("") : '<p class="hint">None.</p>');
  html += `<h3>New evidence in comments</h3>` + (d.newEvidence.length ? d.newEvidence.map(e => `<div style="margin:4px 0">
      <b>${esc(e.w.name)}</b>
      ${e.freshWins.map(o => `<span class="chip good">new win: #${o.rank ?? "?"} ${esc(o.name)}</span>`).join("")}
      ${e.freshLoss.map(l => `<span class="chip bad">new loss: ${esc(l)}</span>`).join("")}
      ${!e.freshWins.length && !e.freshLoss.length ? '<span class="chip">comment edited</span>' : ""}
    </div>`).join("") : '<p class="hint">No comment changes.</p>');
  wrap.innerHTML = html;
}


export function renderSaved() {
  const store = loadStore();
  const weights = Object.keys(store.snapshots).filter(k => store.snapshots[k].length).sort((a, b) => a - b);
  if (!weights.length) { $("savedWrap").innerHTML = '<p class="hint">No snapshots saved yet.</p>'; return; }
  let html = "<table><thead><tr><th>Weight</th><th>Label</th><th>Saved</th><th>Wrestlers</th><th></th></tr></thead><tbody>";
  for (const wt of weights) store.snapshots[wt].forEach((s, i) => {
    html += `<tr><td>${esc(wt)}</td><td>${esc(s.label || "Untitled")}</td><td>${new Date(s.savedAt).toLocaleString()}</td>
      <td>${s.board.length}</td><td style="white-space:nowrap">
      <button class="small secondary" data-act="loadSnap" data-w="${esc(wt)}" data-i="${i}">Open</button>
      <button class="small secondary" data-act="delSnap" data-w="${esc(wt)}" data-i="${i}">Delete</button></td></tr>`;
  });
  $("savedWrap").innerHTML = html + "</tbody></table>";
}
