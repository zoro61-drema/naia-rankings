// Our ranking: orders the board on head-to-head and clear resume gaps, and writes the explanation for each wrestler.
import { ctx, resetResumeCache } from "./ctx.js";
import { opponents } from "./board-parser.js";
import { NON_CONTEST } from "./flo-parser.js";
import { beat, h2hFacts, latestH2H } from "./head-to-head.js";
import { commonOpponents, profileOf } from "./profiles.js";
import { PART_LABEL, PART_PHRASE, resumeParts } from "./resume.js";
import { listJoin, round1 } from "./util.js";

export function hasEvidence(w) { return resumeParts(w).hasData; }


// shared opponents with different outcomes, from both wrestlers' FloWrestling results
export function commonEdges(x, y) {
  const co = typeof commonOpponents === "function" ? commonOpponents(x, y) : null;
  const out = [];
  for (const c of co || []) {
    const xr = c.a.filter(m => !NON_CONTEST.has(m.winType)), yr = c.b.filter(m => !NON_CONTEST.has(m.winType));
    const xw = xr.some(m => m.result === "W") && !xr.some(m => m.result === "L");
    const yw = yr.some(m => m.result === "W") && !yr.some(m => m.result === "L");
    if (xw === yw || !xr.length || !yr.length) continue;
    const [win, lose, wm, lm] = xw ? [x, y, xr[0], yr[0]] : [y, x, yr[0], xr[0]];
    out.push({ fav: win, text: `${win.name} beat ${c.opponent} (${wm.winType} ${wm.score}, ${wm.event}); ${lose.name} lost to him (${lm.winType} ${lm.score}, ${lm.event})` });
  }
  return out;
}


// which of two wrestlers the results favor: head-to-head first (most recent if split), then the resume score
export function judgePair(x, y) {
  const xy = beat(x, y), yx = beat(y, x);
  const h2hText = (a, b) => { const f = h2hFacts(a, b).find(t => t.startsWith("FloWrestling")); return f ? f.replace(/^FloWrestling: /, "") : `${a.name} beat ${b.name} (rater comments)`; };
  if (xy && !yx) return { fav: x, strong: true, kind: "h2h", text: h2hText(x, y) };
  if (yx && !xy) return { fav: y, strong: true, kind: "h2h", text: h2hText(y, x) };
  if (xy && yx) {
    const r = latestH2H(x, y);
    if (r) return { fav: r.winner, strong: true, kind: "h2h", text: `${r.winner.name} won their most recent match, ${r.winType} ${r.score}, ${r.event} (${r.date})` };
  }
  const noData = [x, y].filter(w => !hasEvidence(w));
  if (noData.length) return { fav: null, missing: noData, text: "" };   // missing results aren't a weak resume
  const px = resumeParts(x), py = resumeParts(y);
  const edges = commonEdges(x, y);
  const edge = edges.reduce((a, e) => a + (e.fav === x ? 5 : -5), 0) * (ctx.weights.com ?? 1);
  const diff = px.total - py.total + edge;
  // a bigger resume needs a bigger gap; and when only one of them has FloWrestling results, ask for more
  const floGap = !!profileOf(x) !== !!profileOf(y) ? 2 : 1;
  const baseNeed = ctx.threshold, need = baseNeed * floGap;
  if (Math.abs(diff) >= baseNeed && Math.abs(diff) < need) {
    const [hi, lo] = diff > 0 ? [x, y] : [y, x];
    const withFlo = profileOf(x) ? x : y, without = withFlo === x ? y : x;
    return { fav: null, missing: [], kind: "coverage", hi, lo, withFlo, without,
             text: `${hi.name}'s resume scores higher (${resumeParts(hi).total} vs ${resumeParts(lo).total}), but only ${withFlo.name} has FloWrestling results captured` };
  }
  // same points: the one with more wins over ranked and common opponents goes higher
  if (Math.abs(diff) < 1 && px.wins !== py.wins) {
    const [win, lose] = px.wins > py.wins ? [x, y] : [y, x];
    const pw = resumeParts(win), pl = resumeParts(lose);
    return { fav: win, strong: false, kind: "wins", wTotal: pw.total, lTotal: pl.total, drivers: [], edges: [],
             text: `${win.name} and ${lose.name} have the same points (${pw.total}), but ${win.name} has more wins over ranked and common opponents (${pw.wins} to ${pl.wins})` };
  }
  if (Math.abs(diff) < need) return { fav: null, missing: [], kind: "close", text: `${x.name} and ${y.name} have similar resumes (${px.total} vs ${py.total} points)`, edges };
  const [win, lose, pw, pl] = diff > 0 ? [x, y, px, py] : [y, x, py, px];
  const drivers = Object.keys(ctx.weights).map(k => ({ k, d: (ctx.weights[k] ?? 1) * (pw[k].pts - pl[k].pts) })).filter(z => z.d >= 1).sort((a, b) => b.d - a.d).map(z => PART_PHRASE[z.k]);
  if (edges.some(e => e.fav === win)) drivers.push("results against common opponents");
  return { fav: win, strong: false, kind: "resume", wTotal: pw.total, lTotal: pl.total, drivers, edges: edges.filter(e => e.fav === win),
           text: `${win.name}'s resume is stronger, ${pw.total} points to ${pl.total}${drivers.length ? ", mostly from " + listJoin(drivers.slice(0, 2)) : ""}` };
}


// ================================================= Suggested ranking
// Start from the consensus order and move a wrestler up only where the evidence favors him
// (head-to-head counts 2, a clearly stronger resume counts 1). Every move strictly improves
// how well the order agrees with the evidence, so this always settles.
export function suggestOrder(board) {
  ctx.board = board; resetResumeCache();
  const n = board.length;
  const P = Array.from({ length: n }, () => new Array(n).fill(0));
  const J = Array.from({ length: n }, () => new Array(n).fill(null));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const jd = judgePair(board[i], board[j]);
    J[i][j] = J[j][i] = jd;
    if (!jd.fav) continue;
    const [a, b] = jd.fav === board[i] ? [i, j] : [j, i];
    P[a][b] = jd.strong ? 2 : 1;
  }
  let order = board.map((_, i) => i);
  for (let pass = 0; pass < 4 * n; pass++) {
    let moved = false;
    for (let k = 1; k < order.length; k++) {
      const x = order[k];
      let best = 0, bestPos = k, gain = 0;
      for (let p = k - 1; p >= 0; p--) {
        const y = order[p];
        if (P[y][x] === 2 && P[x][y] !== 2) break;          // never jump someone who beat him
        gain += P[x][y] - P[y][x];
        if (gain > best) { best = gain; bestPos = p; }
      }
      if (bestPos < k) { order.splice(k, 1); order.splice(bestPos, 0, x); moved = true; }
    }
    if (!moved) break;
  }
  return order.map((i, pos) => {
    const w = board[i];
    const passed = order.slice(pos + 1).filter(j => j < i && P[i][j]);       // started above him, now below
    const passedBy = order.slice(0, pos).filter(j => j > i && P[j][i]);      // started below him, now above
    const aboveIdx = pos > 0 ? order[pos - 1] : null;
    return { w, from: w.boardRank, to: pos + 1, noData: !hasEvidence(w), parts: resumeParts(w),
             reasons: passed.map(j => J[i][j].text), reasonsDown: passedBy.map(j => J[i][j].text),
             story: explain(w, i, pos, order, board, P, J), evidence: evidenceFor(w, i, passed, passedBy, aboveIdx, board, J) };
  });
}

// plain-English account of where he sits and why
export function explain(w, i, pos, order, board, P, J) {
  const from = w.boardRank, to = pos + 1, d = from - to;
  const S = [];
  S.push(d > 0 ? `We have ${w.name} at #${to}, ${d} spot${d > 1 ? "s" : ""} above the room (#${from}).`
       : d < 0 ? `We have ${w.name} at #${to}, ${-d} spot${d < -1 ? "s" : ""} below the room (#${from}).`
       : `We have ${w.name} at #${to}, the same as the room.`);
  if (!hasEvidence(w)) {
    S.push(`No results are loaded for him yet, so he stays where the room has him. Capture his FloWrestling profile to judge him.`);
    return S.join(" ");
  }
  const passed = order.slice(pos + 1).filter(j => j < i && P[i][j]);
  const passedBy = order.slice(0, pos).filter(j => j > i && P[j][i]);
  const beatThem = passed.filter(j => J[i][j].kind === "h2h").map(j => board[j].name);
  const resumeOver = passed.filter(j => J[i][j].kind === "resume");
  const winsOver = passed.filter(j => J[i][j].kind === "wins");
  if (beatThem.length) S.push(`He moves ahead of ${listJoin(beatThem)} because he beat ${beatThem.length > 1 ? "them" : "him"} head-to-head.`);
  if (resumeOver.length) {
    const j = resumeOver[0], jd = J[i][j];
    S.push(`He moves ahead of ${listJoin(resumeOver.map(k => board[k].name))} on resume: ${jd.wTotal} points to ${board[j].name}'s ${jd.lTotal}${jd.drivers.length ? ", mostly from his " + listJoin(jd.drivers.slice(0, 2)) : ""}.`);
  }
  if (winsOver.length) S.push(`He moves ahead of ${listJoin(winsOver.map(k => board[k].name))}: same points, but he has more wins over ranked and common opponents (${resumeParts(w).wins} to ${resumeParts(board[winsOver[0]]).wins}).`);
  const winsBy = passedBy.filter(j => J[i][j].kind === "wins");
  if (winsBy.length) S.push(`He drops below ${listJoin(winsBy.map(k => board[k].name))}: same points, but ${winsBy.length > 1 ? "they have" : "he has"} more wins over ranked and common opponents.`);
  const beatHim = passedBy.filter(j => J[i][j].kind === "h2h").map(j => board[j].name);
  const resumeBy = passedBy.filter(j => J[i][j].kind === "resume");
  if (beatHim.length) S.push(`He drops below ${listJoin(beatHim)}, who beat him head-to-head.`);
  if (resumeBy.length) {
    const j = resumeBy[0], jd = J[i][j];
    S.push(`He drops below ${listJoin(resumeBy.map(k => board[k].name))}, whose resume${resumeBy.length > 1 ? "s are" : " is"} clearly stronger (${board[j].name}: ${jd.wTotal} points to his ${jd.lTotal}${jd.drivers.length ? ", mostly " + listJoin(jd.drivers.slice(0, 2)) : ""}).`);
  }
  // why not higher
  if (pos > 0) {
    const a = order[pos - 1], A = board[a], jd = J[i][a];
    if (!passedBy.includes(a)) {
      if (P[a][i] === 2) S.push(`He stays behind ${A.name}, who beat him head-to-head.`);
      else if (P[a][i] === 1 && jd.kind === "wins") S.push(`He stays behind ${A.name}: same points (${jd.wTotal}), but ${A.name} has more wins over ranked and common opponents.`);
      else if (P[a][i] === 1) S.push(`He stays behind ${A.name}, whose resume is stronger (${jd.wTotal} points to ${jd.lTotal}).`);
      else if (!hasEvidence(A)) S.push(`He isn't moved past ${A.name} because ${A.name} has no results loaded yet.`);
      else if (jd && jd.kind === "coverage") S.push(jd.hi === w
        ? `He isn't moved past ${A.name} yet: his resume scores higher (${resumeParts(w).total} vs ${resumeParts(A).total} points), but only ${jd.withFlo.name} has FloWrestling results captured. Capture ${jd.without.name}'s profile to settle it.`
        : `He stays behind ${A.name}, as the room has it.`);
      else if (jd && jd.kind === "close") S.push(`He and ${A.name} are close (${resumeParts(w).total} vs ${resumeParts(A).total} points), so the room's order between them stands.`);
      else if (P[i][a]) S.push(`He has the edge on ${A.name}, but ${A.name} beat someone ranked between them, so the order holds.`);
    }
  }
  return S.join(" ");
}


// the facts behind the account: his resume items and the head-to-head and common-opponent results used
export function evidenceFor(w, i, passed, passedBy, aboveIdx, board, J) {
  const out = [];
  const parts = resumeParts(w);
  for (const k of Object.keys(ctx.weights)) for (const it of parts[k].items)
    out.push({ pts: (ctx.weights[k] ?? 1) * it.pts, counted: it.counted !== false, text: `${PART_LABEL[k]}: ${it.text}`, src: it.src });
  out.sort((a, b) => (b.counted - a.counted) || (b.pts - a.pts));
  const facts = out.slice(0, 8).map(x => `${x.text} (${x.src}), ${x.counted ? (x.pts >= 0 ? "+" : "") + round1(x.pts) + " pts" : "also counts for the tiebreak, no extra points"}`);
  const rel = [...passed, ...passedBy, ...(aboveIdx != null ? [aboveIdx] : [])];
  for (const j of rel) {
    const jd = J[i][j]; if (!jd) continue;
    if (jd.kind === "h2h") facts.push(`Head-to-head: ${jd.text}`);
    for (const e of jd.edges || []) facts.push(`Common opponent: ${e.text}`);
  }
  return [...new Set(facts)];
}
