// The Board tab (our ranking) and the weight-class strip.
import { ctx } from "../core/ctx.js";
import { fmtNatEdit, fmtOppsEdit, opponents } from "../core/board-parser.js";
import { computeFlags } from "../core/head-to-head.js";
import { profileOf } from "../core/profiles.js";
import { suggestOrder } from "../core/ranking.js";
import { PART_LABEL, seasonRecord } from "../core/resume.js";
import { lastName, round1 } from "../core/util.js";
import { $, ICON, esc } from "./dom.js";
import { WEIGHTS, ballotsStore, homeSettings, loadStore, state, ui } from "./state.js";

export function renderWeightStrip() {
  const st = loadStore(), snaps = st.snapshots, boards = st.boards || {};
  $("weightStrip").innerHTML = WEIGHTS.map(w => {
    const n = (snaps[w] || []).length;
    const count = w === state.weight ? state.board.length : ((boards[w] || {}).board || []).length;
    const sub = count ? `${count} ranked` : n ? `${n} saved` : "&nbsp;";
    return `<button type="button" data-weight="${w}" aria-pressed="${w === state.weight}">${w}<small>${sub}</small></button>`;
  }).join("");
}

export function updatePastePanel() {
  const loaded = state.board.length > 0 && !ui.pasting;
  $("loadedBar").classList.toggle("hidden", !loaded);
  $("pasteArea").classList.toggle("hidden", loaded);
  $("cancelPasteBtn").classList.toggle("hidden", !state.board.length);
  $("loadedTitle").textContent = `${state.weight} lb board, ${state.board.length} wrestlers`;
}


// our order: the suggestion, unless it was adjusted by hand
export function ourRanking() {
  const sug = suggestOrder(state.board);
  const byId = new Map(sug.map(x => [x.w.id, x]));
  const manual = state.ourOrder && state.ourOrder.length === sug.length && state.ourOrder.every(id => byId.has(id));
  if (!manual) return { list: sug, manual: false };
  const list = state.ourOrder.map((id, i) => ({ ...byId.get(id), suggested: byId.get(id).to, to: i + 1 }));
  return { list, manual: list.some(x => x.to !== x.suggested) };
}


export function renderBoard() {
  const wrap = $("boardWrap");
  if (!state.board.length) { wrap.innerHTML = '<p class="hint">Nothing loaded for this weight yet.</p>'; $("resetOrderBtn").classList.add("hidden"); ui.lastRanking = []; return; }
  const { list, manual } = ourRanking();
  ui.lastRanking = list;
  $("resetOrderBtn").classList.toggle("hidden", !manual);
  const flagged = new Set(computeFlags(state.board).filter(f => f.level !== "info").flatMap(f => [f.a.id, f.b && f.b.id]));
  const bal = ballotsStore(), home = homeSettings(), balRows = bal && bal.weights[state.weight];
  const homeRank = w => { if (!balRows || !home.rater) return undefined; const r = balRows.find(x => lastName(x.name) === lastName(w.name)); return r ? (r.ranks[home.rater] || null) : undefined; };
  const moved = list.filter(x => x.to !== x.from).length, nodata = list.filter(x => x.noData).length;
  let html = nodata > list.length / 2 ? `<div class="flag warn">More than half this board has no results loaded, so most of this order just follows the room. Paste the full rankings board with rater comments, and capture FloWrestling profiles in Deep dive, to firm it up.</div>` : "";
  html += `<p class="status" style="margin:4px 0 8px">${moved} wrestler${moved === 1 ? "" : "s"} placed differently from the room; ${list.length - nodata} of ${list.length} have results to judge${manual ? "; adjusted by hand" : ""}.</p>`;
  html += `<table><thead><tr><th></th><th>Ours</th><th>Room</th><th>Wrestler</th>${balRows ? `<th>${esc(home.rater)} ballot</th>` : ""}
    <th>Resume</th><th></th></tr></thead><tbody>`;
  list.forEach((x, k) => {
    const w = x.w, i = state.board.indexOf(w);
    const conf = w.sources.map(s => `${s.name.replace(/^NAIA\s*-\s*/, "").replace(/\s*Ranking$/, "")} #${s.rank}`).join(", ");
    if (state.editing === w.id) {
      html += `<tr><td></td><td class="rank">${x.to}</td><td colspan="${balRows ? 5 : 4}" class="edit-area">
        <div class="name">${esc(w.name)} <span class="team">${esc(w.team)}</span></div>
        <div class="elbl">Prior nationals (e.g. "2026 3rd, 2025 NQ, 2024 Round of 12, 2023 Champion")</div>
        <input id="e-nat" value="${esc(fmtNatEdit(w.nationals))}">
        <div class="elbl">Significant wins over ranked opponents (e.g. "#12 Ramon (Life), #19 Valencia")</div>
        <input id="e-h2h" value="${esc(fmtOppsEdit(w.h2hWins))}">
        <div class="elbl">Common-opponent wins</div>
        <input id="e-com" value="${esc(fmtOppsEdit(w.commonWins))}">
        <div class="elbl">Losses (comma-separated names)</div>
        <input id="e-los" value="${esc(w.losses.join(", "))}">
        <div class="elbl">Tournament finishes this season (comma-separated)</div>
        <input id="e-trn" value="${esc(w.tournaments.join(", "))}">
        <div class="comment">Original comment: ${esc(w.comment)}</div>
        <div class="row" style="margin-top:8px"><button class="small" data-act="saveEdit" data-i="${i}">Save</button>
        <button class="small secondary" data-act="cancelEdit">Cancel</button>
        <button class="small secondary" data-act="reparse" data-i="${i}">Re-read from comment</button></div>
      </td></tr>`;
      return;
    }
    const d = x.from - x.to;
    const mv = d > 0 ? ` <span class="chip good">▲ ${d}</span>` : d < 0 ? ` <span class="chip bad">▼ ${-d}</span>` : "";
    const hr = homeRank(w);
    const rec = seasonRecord(w);
    html += `<tr>
      <td><div class="move"><button class="icon" data-act="up" data-k="${k}" ${k === 0 ? "disabled" : ""} aria-label="Move ${esc(w.name)} up">${ICON.up}</button>
        <button class="icon" data-act="down" data-k="${k}" ${k === list.length - 1 ? "disabled" : ""} aria-label="Move ${esc(w.name)} down">${ICON.down}</button></div></td>
      <td class="rank">${x.to}</td>
      <td style="white-space:nowrap">#${x.from}${mv}</td>
      <td class="who-cell"><div class="name">${esc(w.name)}${profileOf(w) ? ' <span class="chip flo" title="FloWrestling results attached">FLO</span>' : ""}</div><div class="team">${esc(w.team)}</div>
        <div class="team">${esc(conf)}${w.previousRank ? `, previously #${esc(w.previousRank)}` : ""}</div>
        <p class="story">${x.suggested && x.suggested !== x.to ? `<b>Placed by hand</b>; the evidence suggests #${x.suggested}. ` : ""}${esc(x.suggested && x.suggested !== x.to ? x.story.replace(/^We have /, "The evidence alone puts ") : x.story)}</p>
        ${x.evidence.length ? `<details class="evid"><summary>Evidence (${x.evidence.length})</summary><ul>${x.evidence.map(e => `<li>${esc(e)}</li>`).join("")}</ul></details>` : ""}
        ${state.showComments ? `<div class="comment">${esc(w.comment)}</div>` : ""}</td>
      ${balRows ? `<td>${hr === undefined ? '<span class="none">–</span>' : hr === null ? '<span class="none">left off</span>' : "#" + hr + (list.length >= 20 && Math.abs(hr - x.to) >= 4 ? `<div><span class="chip warn">${hr > x.to ? "lower" : "higher"} than ours</span></div>` : "")}</td>` : ""}
      <td class="resume-cell"><div class="score">${x.parts.total}<span> pts</span></div>
        ${Object.keys(ctx.weights).filter(k => x.parts[k].items.length).map(k => `<div class="pl"><span>${PART_LABEL[k]}</span><b>${round1((ctx.weights[k] ?? 1) * x.parts[k].pts)}</b></div>`).join("") || '<div class="pl muted">No results loaded</div>'}</td>
      <td><div class="move"><button class="icon" data-act="edit" data-i="${i}" aria-label="Fix what was read for ${esc(w.name)}" title="Fix what was read">${ICON.edit}</button>
        <button class="icon" data-act="dive" data-id="${esc(w.id)}" aria-label="Deep dive on ${esc(w.name)}" title="Deep dive">${ICON.dive}</button></div></td>
    </tr>`;
  });
  wrap.innerHTML = html + "</tbody></table>";
}
