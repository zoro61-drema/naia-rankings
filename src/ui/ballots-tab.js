// The Ballots tab.
import { ctx } from "../core/ctx.js";
import { answerMove, answerOutlier } from "../core/answers.js";
import { ballotMoves, ballotOutliers, fmtMedian, isHomeTeam, leanSummary, moveQuestion, othersMedian, outlierQuestion, parseBallotSheet, raterAgreement, raterStats, raterTrend, relevant, rk } from "../core/ballots.js";
import { opponents } from "../core/board-parser.js";
import { median } from "../core/util.js";
import { $, answerHtml, esc, fmtGap, heatColor } from "./dom.js";
import { renderAll } from "./render.js";
import { ballotHistory, ballotPrev, ballotsStore, homeSettings, loadStore, saveStore, state, ui, viewIndex } from "./state.js";


export function renderBallots() {
  const b = ballotsStore();
  $("ballotInput").classList.toggle("hidden", !!b && !ui.ballotEditing);
  $("ballotNewBtn").classList.toggle("hidden", !b || ui.ballotEditing);
  const wrap = $("ballotWrap");
  if (!b) { wrap.innerHTML = ""; return; }
  const home = homeSettings();
  const stats = raterStats(b, home.teams);
  const agree = raterAgreement(b);
  const weightsLoaded = Object.keys(b.weights).sort((x, y) => x - y);

  const hist = ballotHistory(), vi = viewIndex(), prev = ballotPrev();
  const opts = sel => hist.map((h, i) => `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(h.label)}, ${new Date(h.importedAt).toLocaleDateString()}</option>`).join("");
  let html = `<div class="row" style="margin:6px 0 4px; gap:18px">
    <label>Viewing <select id="ballotViewSel">${opts(vi)}</select></label>
    <label>Compare with <select id="ballotCmpSel"><option value="">${vi > 0 ? "The rating before it" : "Nothing earlier"}</option>${hist.map((h, i) => i === vi ? "" : `<option value="${i}" ${ui.ballotCompare === i ? "selected" : ""}>${esc(h.label)}</option>`).join("")}</select></label>
    <span class="status">${hist.length} rating${hist.length > 1 ? "s" : ""} saved</span>
    <button class="small secondary" id="ballotDelBtn" type="button">Delete this rating</button>
  </div>
  <div class="row" style="margin:14px 0 4px; gap:18px">
    <label>Your conference's rater <select id="homeRater">${b.raters.map(r => `<option ${r === home.rater ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
    <label style="flex:1; min-width:280px">Teams in your conference (comma-separated; check this list)
      <input type="text" id="homeTeams" value="${esc(home.teams.join(", "))}"></label>
  </div>
  <p class="hint">Loaded ${weightsLoaded.length} weights: ${weightsLoaded.join(", ")}. Imported ${new Date(b.importedAt).toLocaleDateString()}.</p>`;

  // rater summary
  const worstVsHome = [...stats].filter(x => x.rater !== home.rater).sort((x, y) => y.homeRelative - x.homeRelative);
  html += `<h3>How each rater votes, all weights</h3>
  <table class="rater-table"><thead><tr><th>Rater</th><th>Avg spots off the others</th><th>Your conference's wrestlers vs. his others</th><th>Consensus top 20 left off</th><th>Votes most like</th></tr></thead><tbody>`;
  for (const st of [...stats].sort((x, y) => y.avgOff - x.avgOff)) {
    const like = agree.filter(p => p.a === st.rater || p.b === st.rater)[0];
    const likeName = like ? (like.a === st.rater ? like.b : like.a) : "";
    const hr = st.homeRelative;
    const hrText = Math.abs(hr) < 0.25 ? "about even" : hr > 0 ? `${hr.toFixed(1)} spots lower` : `${(-hr).toFixed(1)} spots higher`;
    html += `<tr${st.rater === home.rater ? ' class="home"' : ""}><td><b>${esc(st.rater)}</b>${st.rater === home.rater ? ' <span class="chip gold">your conference</span>' : ""}</td>
      <td>${st.avgOff.toFixed(1)}</td>
      <td><span class="chip ${hr >= 1 ? "bad" : hr <= -1 ? "good" : ""}">${hrText}</span></td>
      <td>${st.leftOff.length}${st.leftOff.length ? ` <span class="muted">${esc(st.leftOff.slice(0, 3).map(x => `${x.w.name} (${x.wt})`).join(", "))}${st.leftOff.length > 3 ? ", …" : ""}</span>` : ""}</td>
      <td>${esc(likeName)}${like ? ` <span class="muted">(${like.avg.toFixed(1)} apart)</span>` : ""}</td></tr>`;
  }
  html += `</tbody></table>
  <p class="hint" style="margin-top:8px">"Your conference's wrestlers vs. his others" compares how far a rater sits from the room on your conference's wrestlers with how far he sits on everyone else. A rater who is consistently tougher on your wrestlers shows a red number here.
  ${worstVsHome[0] && worstVsHome[0].homeRelative >= 1 ? `The clearest case is ${esc(worstVsHome[0].rater)}.` : "No other rater is more than a spot tougher on your conference's wrestlers than on others."}</p>`;

  // season trend: lean against your conference, per rating
  if (hist.length >= 2) {
    const trend = raterTrend(hist, home.teams);
    html += `<h3>Season trend: how each rater treats your conference's wrestlers</h3>
      <p class="hint">Spots lower (red) or higher (green) than the rater ranks everyone else, compared with the room, in each rating.</p>
      <div style="overflow-x:auto"><table class="heat"><thead><tr><th class="l">Rater</th>${trend.map(t => `<th>${esc(t.label)}</th>`).join("")}<th class="l">Over the season</th></tr></thead><tbody>`;
    for (const rt of b.raters) {
      const ls = leanSummary(trend, rt);
      html += `<tr${rt === home.rater ? ' class="home"' : ""}><td class="l"><b>${esc(rt)}</b></td>` + trend.map(t => {
        const st = t.stats[rt]; if (!st) return "<td>–</td>";
        const v = st.homeRelative;
        return `<td style="${heatColor(v * 3)}" title="${esc(t.label)}: ${v >= 0 ? v.toFixed(1) + " spots lower" : (-v).toFixed(1) + " spots higher"}">${fmtGap(v)}</td>`;
      }).join("") + `<td class="l">${ls ? `${ls.avg >= 0 ? ls.avg.toFixed(1) + " lower" : (-ls.avg).toFixed(1) + " higher"} on average${ls.lower ? `; lower in ${ls.lower} of ${ls.n}` : ""}` : ""}</td></tr>`;
    }
    html += `</tbody></table></div>`;
  }

  // current weight heatmap
  const rows = b.weights[state.weight];
  html += `<h3>${esc(state.weight)} lb: every ballot</h3>`;
  if (!rows) html += `<p class="hint">No ballots for ${esc(state.weight)} lb in the loaded sheet.</p>`;
  else {
    html += `<div class="legend"><span><i style="background:rgba(30,107,69,.45)"></i>Rated higher than the other raters</span>
      <span><i style="background:rgba(166,50,42,.45)"></i>Rated lower</span><span>Outlined: 8 or more spots off</span><span>— left off the ballot</span></div>
      <div style="overflow-x:auto"><table class="heat"><thead><tr><th class="l">Wrestler</th><th>Pub.</th>${b.raters.map(r => `<th>${esc(r)}</th>`).join("")}</tr></thead><tbody>`;
    for (const w of rows) {
      const isHome = isHomeTeam(w.team, home.teams);
      html += `<tr${isHome ? ' class="home"' : ""}><td class="l"><b>${esc(w.name)}</b> <span class="team">${esc(w.team)}</span></td><td>${w.pub ?? "–"}</td>`;
      for (const r of b.raters) {
        const v = rk(w.ranks[r]), m = othersMedian(w, r, b.raters), gap = v - m;
        const show = relevant(v, m);
        html += `<td class="${show && Math.abs(gap) >= 8 ? "off" : ""}" style="${show ? heatColor(gap) : ""}" title="${esc(r)}: ${w.ranks[r] ? "#" + w.ranks[r] : "left off"}; others' median ${fmtMedian(m)}">${w.ranks[r] ?? "—"}</td>`;
      }
      html += "</tr>";
    }
    html += "</tbody></table></div>";
    if (prev && prev.weights[state.weight]) {
      const moves = ballotMoves(prev.weights[state.weight], rows, b.raters);
      html += `<h3>${esc(state.weight)} lb: moved out of step with the room since "${esc(prev.label)}" (${moves.length})</h3>` + (moves.length
        ? moves.slice(0, 15).map(m => { const q = moveQuestion(m, prev.label); const a = answerMove(m, prev, state.board); return answerHtml(q.question, a, m.rater === home.rater); }).join("")
        : '<p class="hint">No rater moved anyone 4 or more spots differently from the rest of the room.</p>');
    }
    ctx.board = state.board;
    const outl = ballotOutliers(rows, b.raters);
    html += `<h3>Outlier votes at ${esc(state.weight)} lb, answered (${outl.length})</h3>
      <p class="hint">Each vote is checked against the wrestlers that rater moved him past (or below): head-to-head first, then significant wins, prior nationals and common opponents. The more wrestlers with captured results, the firmer the answers.</p>` + (outl.length
      ? outl.slice(0, 15).map(o => { const q = outlierQuestion(o); const a = answerOutlier(o, rows, b.raters, state.board); return answerHtml(q.question, { ...a, lines: [...a.lines, q.facts[0]] }, o.rater === home.rater); }).join("")
      + `<p class="hint" style="margin-top:8px">These also appear in the Evidence tab, where you can copy them.</p>`
      : '<p class="hint">No votes 8 or more spots away from the other raters.</p>');
  }

  // pair agreement
  html += `<h3>Who votes like whom</h3><div class="side">
    <div><b>Most alike</b>${agree.slice(0, 5).map(p => `<div class="line">${esc(p.a)} and ${esc(p.b)} <span class="muted">${p.avg.toFixed(1)} spots apart on average</span></div>`).join("")}</div>
    <div><b>Least alike</b>${agree.slice(-5).reverse().map(p => `<div class="line">${esc(p.a)} and ${esc(p.b)} <span class="muted">${p.avg.toFixed(1)} spots apart on average</span></div>`).join("")}</div></div>`;
  wrap.innerHTML = html;
}

export function loadBallotText(text) {
  const parsed = parseBallotSheet(text);
  if (!parsed || !Object.keys(parsed.weights).length) { $("ballotMsg").textContent = "That doesn't look like a ballot sheet. The first row should start with Weight, Rank, First Name, Last Name, Team, then the rater columns."; return; }
  const hist = ballotHistory();
  const last = hist[hist.length - 1];
  if (last && JSON.stringify(last.weights) === JSON.stringify(parsed.weights)) {
    $("ballotMsg").textContent = `This sheet is identical to "${last.label}", so it wasn't added again.`; return;
  }
  const label = $("ballotLabel").value.trim() || `Rating ${hist.length + 1}`;
  const s = loadStore();
  s.ballotHistory = [...hist, { ...parsed, label, importedAt: Date.now() }];
  saveStore(s);
  ui.ballotEditing = false; ui.ballotView = null; ui.ballotCompare = null; $("ballotPaste").value = ""; $("ballotLabel").value = "";
  const n = Object.values(parsed.weights).reduce((a, x) => a + x.length, 0);
  $("ballotMsg").textContent = `Saved "${label}": ${parsed.raters.length} raters' ballots for ${n} wrestlers.`;
  renderAll();
}
