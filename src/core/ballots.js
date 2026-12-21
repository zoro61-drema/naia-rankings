// Rater ballots: consensus, outlier votes, conference leans, agreement, and moves between ratings.
import { resumeInversion } from "./criteria.js";
import { beat } from "./head-to-head.js";
import { parseDelimited } from "./sheets.js";
import { fixMojibake, lastName, median, normName, titleCase } from "./util.js";


// ================================================= Rater ballots (every conference's ranking of every wrestler)
export const UNRANKED = 27;   // left off a ballot counts as just past the last spot

export const DEFAULT_HOME_TEAMS = ["Southern Oregon", "Eastern Oregon", "Corban", "Providence (Mont.)", "Montana State-Northern",
  "Evergreen State", "Simpson (Calif.)", "Embry-Riddle (Ariz.)", "Arizona Christian", "Westcliff", "Hope International"];


export function isBallotSheet(rows) {
  if (!rows.length) return false;
  const h = rows[0].map(x => x.trim().toLowerCase());
  return h[0] === "weight" && h.includes("team") && (h.includes("last name") || h.includes("wrestler")) && !h.includes("wins over ranked");
}


export function parseBallotSheet(text) {
  const rows = parseDelimited(text);
  if (!isBallotSheet(rows)) return null;
  const h = rows[0].map(x => x.trim());
  const lower = h.map(x => x.toLowerCase());
  const iW = lower.indexOf("weight"), iR = lower.indexOf("rank"), iF = lower.indexOf("first name"), iL = lower.indexOf("last name"),
        iN = lower.indexOf("wrestler"), iT = lower.indexOf("team");
  const fixed = new Set([iW, iR, iF, iL, iN, iT].filter(i => i >= 0));
  const raterCols = h.map((x, i) => ({ name: x, i })).filter(c => !fixed.has(c.i) && c.name);
  const weights = {};
  for (const r of rows.slice(1)) {
    const wt = String(r[iW] || "").trim();
    if (!/^\d{3}$/.test(wt)) continue;
    const name = fixMojibake(iN >= 0 ? String(r[iN] || "") : `${r[iF] || ""} ${r[iL] || ""}`).replace(/\s+/g, " ").trim();
    if (!name) continue;
    const pub = parseInt(String(r[iR] || ""), 10);
    const ranks = {};
    for (const c of raterCols) { const v = parseInt(String(r[c.i] || "").trim(), 10); ranks[c.name] = isNaN(v) || v <= 0 ? null : v; }
    (weights[wt] ||= []).push({ name: titleCase(name), team: fixMojibake(String(r[iT] || "").trim()), pub: isNaN(pub) || pub <= 0 ? null : pub, ranks });
  }
  return { raters: raterCols.map(c => c.name), weights };
}

export function rk(v) { return v || UNRANKED; }

export function othersMedian(w, rater, raters) { return median(raters.filter(r => r !== rater).map(r => rk(w.ranks[r]))); }

// only spots that matter: someone has him in the top 20
export function relevant(v, m) { return v <= 20 || m <= 20; }

export function isHomeTeam(team, homeTeams) { const t = team.toLowerCase(); return homeTeams.some(h => h && t.includes(h.toLowerCase().replace(/\s*\(.*\)$/, ""))); }


export function raterStats(ballots, homeTeams) {
  const { raters, weights } = ballots;
  return raters.map(rt => {
    const dev = [], home = [], away = [], leftOff = [];
    for (const [wt, ws] of Object.entries(weights)) for (const w of ws) {
      const v = rk(w.ranks[rt]), m = othersMedian(w, rt, raters);
      if (relevant(v, m)) { dev.push(Math.abs(v - m)); (isHomeTeam(w.team, homeTeams) ? home : away).push(v - m); }
      if (w.pub && w.pub <= 20 && !w.ranks[rt]) leftOff.push({ wt, w });
    }
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    return { rater: rt, avgOff: mean(dev), homeVsOthers: mean(home), awayVsOthers: mean(away),
             homeRelative: mean(home) - mean(away), nHome: home.length, leftOff };
  });
}


export function raterAgreement(ballots) {
  const { raters, weights } = ballots, out = [];
  for (let i = 0; i < raters.length; i++) for (let j = i + 1; j < raters.length; j++) {
    const a = raters[i], b = raters[j], d = [];
    for (const ws of Object.values(weights)) for (const w of ws) {
      const va = rk(w.ranks[a]), vb = rk(w.ranks[b]);
      if (Math.min(va, vb) <= 20) d.push(Math.abs(va - vb));
    }
    out.push({ a, b, avg: d.reduce((x, y) => x + y, 0) / (d.length || 1) });
  }
  return out.sort((x, y) => x.avg - y.avg);
}


// how a set of teams is treated by each rater, e.g. one school
export function teamTreatment(ballots, teamText) {
  const { raters, weights } = ballots, t = teamText.toLowerCase();
  return raters.map(rt => {
    const d = [];
    for (const ws of Object.values(weights)) for (const w of ws) if (w.team.toLowerCase().includes(t)) {
      const v = rk(w.ranks[rt]), m = othersMedian(w, rt, raters);
      if (relevant(v, m)) d.push(v - m);
    }
    return { rater: rt, avg: d.length ? d.reduce((x, y) => x + y, 0) / d.length : 0, n: d.length };
  });
}


export function ballotOutliers(rows, raters, minGap = 8) {
  const out = [];
  for (const w of rows) for (const rt of raters) {
    const v = rk(w.ranks[rt]), m = othersMedian(w, rt, raters);
    if (Math.abs(v - m) < minGap || Math.min(v, m) > 15) continue;
    const others = raters.filter(r => r !== rt);
    const rankedBy = others.filter(r => w.ranks[r]);
    out.push({ w, rater: rt, rank: w.ranks[rt], othersMedian: m, gap: v - m, rankedBy, others });
  }
  return out.sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));
}


export function fmtMedian(m) { return m >= UNRANKED ? "unranked" : Number.isInteger(m) ? `#${m}` : `#${Math.floor(m)}–${Math.ceil(m)}`; }

export function outlierQuestion(o) {
  const w = o.w, rt = o.rater;
  if (o.gap < 0 && o.othersMedian >= UNRANKED && o.rankedBy.length) {
    return { question: `Why did ${rt} rank ${w.name} of ${w.team} #${o.rank} when most other raters left him off (only ${o.rankedBy.join(", ")} ranked him)?`,
             facts: [`Other ballots: ${o.others.map(r => `${r} ${w.ranks[r] ? "#" + w.ranks[r] : "unranked"}`).join(", ")}.`] };
  }
  const theirs = o.others.map(r => `${r} ${w.ranks[r] ? "#" + w.ranks[r] : "unranked"}`).join(", ");
  if (o.gap < 0) {
    const q = o.rankedBy.length <= 2
      ? `Why did ${rt} rank ${w.name} of ${w.team} #${o.rank} when ${o.rankedBy.length ? "only " + o.rankedBy.join(" and ") + " ranked him at all" : "no other rater ranked him at all"}?`
      : `Why did ${rt} rank ${w.name} of ${w.team} #${o.rank} when the other raters' median is ${fmtMedian(o.othersMedian)}?`;
    return { question: q, facts: [`Other ballots: ${theirs}.`] };
  }
  const q = o.rank
    ? `Why did ${rt} rank ${w.name} of ${w.team} only #${o.rank} when the other raters' median is ${fmtMedian(o.othersMedian)}?`
    : `Why did ${rt} leave ${w.name} of ${w.team} off entirely when the other raters' median is ${fmtMedian(o.othersMedian)}?`;
  return { question: q, facts: [`Other ballots: ${theirs}.`] };
}


// a board wrestler for a ballot row (same last name, and team if it helps)
export function boardMatch(board, row) {
  const hits = board.filter(w => lastName(w.name) === lastName(row.name));
  if (hits.length <= 1) return hits[0] || null;
  const t = row.team.toLowerCase();
  return hits.find(w => w.team.toLowerCase().slice(0, 8) === t.slice(0, 8)) || hits[0];
}


// pairs where raters put X above Y (or leave Y off) although Y's resume is clearly stronger;
// one entry per pair, listing which raters do it
export function raterLogicChecks(rows, raters, board) {
  const out = [];
  const matched = rows.map(r => ({ r, b: boardMatch(board, r) })).filter(x => x.b);
  for (const hi of matched) for (const lo of matched) {
    if (hi === lo || beat(hi.b, lo.b) || beat(lo.b, hi.b)) continue;
    const inv = resumeInversion(hi.b, lo.b);
    if (!inv) continue;
    const by = raters.filter(rt => { const vh = hi.r.ranks[rt], vl = lo.r.ranks[rt]; return vh && vh <= 20 && (!vl || vl > vh); });
    if (!by.length) continue;
    out.push({ hi: hi.b, lo: lo.b, hiRow: hi.r, loRow: lo.r, by, inv });
  }
  return out.sort((x, y) => y.by.length - x.by.length);
}


// ================================================= Ballot history across ratings
export function ballotKey(w) { return normName(w.name) + "|" + w.team.toLowerCase().replace(/[^a-z]/g, "").slice(0, 10); }


// a rater moving a wrestler differently from how the rest of the room moved him
export function ballotMoves(prevRows, curRows, raters, minStep = 4) {
  const prev = new Map((prevRows || []).map(w => [ballotKey(w), w]));
  const out = [];
  for (const w of curRows || []) {
    const p = prev.get(ballotKey(w));
    if (!p) continue;
    for (const rt of raters) {
      if (!(rt in p.ranks)) continue;
      const before = rk(p.ranks[rt]), after = rk(w.ranks[rt]);
      if (Math.min(before, after) > 20) continue;
      const mBefore = othersMedian(p, rt, raters), mAfter = othersMedian(w, rt, raters);
      const own = after - before, room = mAfter - mBefore;   // positive = moved down
      if (Math.abs(own - room) < minStep) continue;
      out.push({ w, rater: rt, before: p.ranks[rt], after: w.ranks[rt], mBefore, mAfter, own, room, diff: own - room });
    }
  }
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}


export function moveQuestion(m, prevLabel) {
  const r = v => v ? "#" + v : "off the ballot";
  const dir = m.own > 0 ? "drop" : "move up";
  const roomText = Math.abs(m.room) < 1 ? `the other raters kept him around ${fmtMedian(m.mAfter)}`
    : `the other raters moved him from ${fmtMedian(m.mBefore)} to ${fmtMedian(m.mAfter)}`;
  return {
    question: m.own === 0
      ? `Why did ${m.rater} keep ${m.w.name} of ${m.w.team} at ${r(m.after)} since "${prevLabel}" when ${roomText}?`
      : `Why did ${m.rater} ${dir} ${m.w.name} of ${m.w.team} from ${r(m.before)} to ${r(m.after)} since "${prevLabel}" when ${roomText}?`,
    facts: [`Every rater saw the same results; ${m.rater} moved him ${Math.abs(m.diff).toFixed(0)} spots ${m.diff > 0 ? "further down" : "further up"} than the room did.`],
  };
}


// each rater's numbers in every saved rating, oldest first
export function raterTrend(history, homeTeams) {
  return history.map(h => ({ label: h.label, at: h.importedAt, stats: Object.fromEntries(raterStats(h, homeTeams).map(s => [s.rater, s])) }));
}


// season-long lean against (or for) your conference's wrestlers
export function leanSummary(trend, rater) {
  const vals = trend.map(t => t.stats[rater]).filter(s => s && s.nHome).map(s => s.homeRelative);
  if (!vals.length) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return { avg, n: vals.length, lower: vals.filter(v => v >= 0.5).length, higher: vals.filter(v => v <= -0.5).length, vals };
}
