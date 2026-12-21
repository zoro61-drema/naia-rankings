// Answers the ballot questions: is each outlier vote or move supported by results?
import { ctx } from "./ctx.js";
import { ballotOutliers, boardMatch, othersMedian, outlierQuestion, raterLogicChecks, rk } from "./ballots.js";
import { blankWrestler } from "./board-parser.js";
import { compare } from "./criteria.js";
import { NON_CONTEST, fmtMatch } from "./flo-parser.js";
import { beat } from "./head-to-head.js";
import { profileOf, sameWrestler } from "./profiles.js";
import { explain, judgePair } from "./ranking.js";


// evidence from rater ballots: outlier votes, and raters applying their logic unevenly
export function ballotEvidence(rows, raters, board, homeRater) {
  const items = [];
  const add = (level, kind, question, facts, names, conf) => items.push({ level, kind, question, facts,
    wrestlers: names.map(n => ({ name: n })), conferences: conf, id: kind + ":" + question });
  for (const o of ballotOutliers(rows, raters)) {
    const q = outlierQuestion(o);
    const a = answerOutlier(o, rows, raters, board || []);
    const level = o.rater === homeRater ? "context" : VERDICT_LEVEL[a.verdict];
    add(level, `Outlier vote by ${o.rater}`, q.question,
      [`Answer: ${VERDICT[a.verdict][0]}.`, ...a.lines, ...q.facts, o.rater === homeRater ? "This is your conference's own ballot; expect to be asked about it." : ""].filter(Boolean),
      [o.w.name], [o.rater]);
    items[items.length - 1].verdict = a.verdict;
  }
  if (board && board.length) {
    for (const c of raterLogicChecks(rows, raters, board)) {
      const others = c.by.filter(r => r !== homeRater);
      if (!others.length) continue;
      const what = c.inv.better.map(r => r.label.replace(/\s*\(.*\)$/, "").toLowerCase()).join(" and ");
      const per = c.by.map(r => `${r}: ${c.hi.name} #${c.hiRow.ranks[r]}, ${c.lo.name} ${c.loRow.ranks[r] ? "#" + c.loRow.ranks[r] : "left off"}`);
      add("worth", "Same logic not applied",
        `${others.length} of ${raters.length - 1} other raters put ${c.hi.name} ahead of ${c.lo.name}, though ${c.lo.name} has the stronger ${what}. If ${c.hi.name}'s resume earns that spot, why doesn't ${c.lo.name}'s?`,
        [...c.inv.rows.map(r => `${r.label}: ${c.lo.name} ${r.showLo}; ${c.hi.name} ${r.showHi}`), `Ballots: ${per.join("; ")}.`],
        [c.hi.name, c.lo.name], others);
    }
  }
  return items;
}


// ================================================= Answering the ballot questions
export function wrestlerFor(row, board) {
  const b = boardMatch(board, row);
  if (b) return b;
  const w = blankWrestler(); w.name = row.name; w.team = row.team; w.boardRank = row.pub || 99; w.id = "ballot-" + row.name;
  return w;
}


// verdict on one outlier vote: compare him with the wrestlers this rater moved him past (or below)
export function answerOutlier(o, rows, raters, board) {
  const rt = o.rater, him = o.w, H = wrestlerFor(him, board);
  const hisRater = rk(him.ranks[rt]), hisRoom = othersMedian(him, rt, raters);
  const high = o.gap < 0;
  let others = rows.filter(a => a !== him).filter(a => {
    const ar = rk(a.ranks[rt]), am = othersMedian(a, rt, raters);
    return high ? (ar > hisRater && am < hisRoom && am <= 26) : (ar < hisRater && am > hisRoom && ar <= 26);
  });
  others = others.sort((a, b) => Math.abs(rk(a.ranks[rt]) - hisRater) - Math.abs(rk(b.ranks[rt]) - hisRater)).slice(0, 6);
  const sup = [], against = [], missing = new Set();
  for (const a of others) {
    const A = wrestlerFor(a, board);
    const j = judgePair(H, A);
    const where = `${rt} has ${him.name} ${him.ranks[rt] ? "#" + him.ranks[rt] : "off the ballot"} and ${a.name} ${a.ranks[rt] ? "#" + a.ranks[rt] : "off the ballot"}`;
    if (!j.fav) { (j.missing || []).forEach(w => missing.add(w.name)); continue; }
    const forHim = j.fav === H;
    const line = { text: `${j.text}. ${where}.`, strong: j.strong };
    ((high ? forHim : !forHim) ? sup : against).push(line);
  }
  const score = l => l.reduce((n, x) => n + (x.strong ? 2 : 1), 0);
  let verdict;
  if (!sup.length && !against.length) verdict = "unknown";
  else if (score(against) > score(sup)) verdict = "no";
  else if (score(sup) > score(against)) verdict = against.length ? "mixed" : "yes";
  else verdict = "mixed";
  const decided = sup.length + against.length;
  const lines = [...against, ...sup].map(x => x.text);
  if (others.length) lines.unshift(`Checked against the ${others.length} wrestler${others.length > 1 ? "s" : ""} on the other side of this vote; ${decided ? `${decided} had enough results to compare` : "none had enough results to compare yet"}.`);
  if (missing.size) lines.push(`No results loaded yet for ${[...missing].slice(0, 5).join(", ")}${missing.size > 5 ? ", …" : ""}. Capturing their FloWrestling profiles would firm this up.`);
  if (!others.length) lines.push("No wrestlers sit on the other side of this vote, so there's nothing to compare against.");
  return { verdict, lines, compared: others.length };
}


// verdict on a rater moving someone out of step with the room since the previous rating
export function answerMove(m, prev, board) {
  const W = wrestlerFor(m.w, board);
  const p = profileOf(W);
  if (!p) return { verdict: "unknown", lines: [`No FloWrestling results captured for ${m.w.name}, so it can't be checked what happened since "${prev.label}".`] };
  const since = p.parsed.matches.filter(x => { const t = Date.parse(x.date); return !isNaN(t) && t >= prev.importedAt - 86400000; });
  const contested = since.filter(x => !NON_CONTEST.has(x.winType));
  const ls = contested.filter(x => x.result === "L"), ws = contested.filter(x => x.result === "W");
  const fmt = x => `${fmtMatch(x)} vs ${x.opponent} (${x.date})`;
  if (!since.length) return { verdict: "no", lines: [`${m.w.name} hasn't wrestled since "${prev.label}" according to his captured results, so nothing new explains the move.`] };
  if (m.own > 0) {   // dropped
    if (!ls.length) return { verdict: "no", lines: [`Since "${prev.label}" he went ${ws.length}-0: ${ws.map(fmt).join("; ")}. No losses to explain a drop.`] };
    return { verdict: "mixed", lines: [`Since "${prev.label}" he lost ${ls.map(fmt).join("; ")}, which may explain some of the drop, but the other raters didn't move him as much.`] };
  }
  const big = ws.filter(x => ctx.board.some(o => sameWrestler(x.opponent, o)));
  if (big.length) return { verdict: "mixed", lines: [`Since "${prev.label}" he beat ${big.map(fmt).join("; ")}, which may explain some of the rise, but the other raters didn't move him as much.`] };
  return { verdict: "no", lines: [`Since "${prev.label}": ${contested.map(fmt).join("; ") || "no contested matches"}. No wins over ranked wrestlers to explain a rise.`] };
}

export const VERDICT = { yes: ["Supported by results", "good"], no: ["Not supported by results", "bad"], mixed: ["Partly supported", "warn"], unknown: ["Can't tell yet", ""] };

export const VERDICT_LEVEL = { no: "strong", mixed: "worth", unknown: "worth", yes: "context" };
