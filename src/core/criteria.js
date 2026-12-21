// The criteria as shown in Pair check and Compare, and pairwise comparisons.
import { beat, latestH2H } from "./head-to-head.js";
import { bestNationals } from "./recency.js";
import { partShow, resumeParts } from "./resume.js";


// criteria in the coach's order; values are resume points
export const CRITERIA = {
  primary: [
    { key: "sig", margin: 4, label: "Significant wins (over ranked)", val: w => resumeParts(w).sig.pts, show: partShow("sig") },
    { key: "nat", margin: 3, label: "Prior nationals", val: w => resumeParts(w).nat.pts, show: partShow("nat") },
    { key: "com", margin: 2, label: "Common-opponent wins", val: w => resumeParts(w).com.pts, show: partShow("com") },
  ],
  secondary: [
    { key: "wl", label: "Win/loss this season", val: w => resumeParts(w).wl.items.length ? resumeParts(w).wl.pts : null, show: partShow("wl") },
    { key: "trn", label: "Tournament finishes this season", val: w => resumeParts(w).trn.pts, show: partShow("trn") },
  ],
};

export function fmtOpps(list) { return list.length ? list.map(o => `#${o.rank} ${o.name}`).join(", ") : "none"; }


// a criterion's values for two wrestlers; if either is unknown, call it even
export function critVals(c, a, b) {
  const x = c.val(a), y = c.val(b);
  return x == null || y == null ? [0, 0] : [x, y];
}

export function compare(a, b) {
  const rows = [];
  const ab = beat(a, b), ba = beat(b, a);
  rows.push({ label: "Head-to-head", a: ab ? "Won" : (ba ? "Lost" : "-"), b: ba ? "Won" : (ab ? "Lost" : "-"),
              edge: ab && !ba ? "a" : ba && !ab ? "b" : null });
  let pScore = 0, sScore = 0;
  const reasons = [];
  for (const c of CRITERIA.primary) {
    const [va, vb] = critVals(c, a, b);
    const edge = va > vb ? "a" : vb > va ? "b" : null;
    if (edge) { pScore += edge === "a" ? 1 : -1; reasons.push(`${c.label}: ${edge === "a" ? a.name : b.name}`); }
    rows.push({ label: c.label, a: c.show(a), b: c.show(b), edge, tier: "primary" });
  }
  for (const c of CRITERIA.secondary) {
    const [va, vb] = critVals(c, a, b);
    const edge = va > vb ? "a" : vb > va ? "b" : null;
    if (edge) sScore += edge === "a" ? 1 : -1;
    rows.push({ label: c.label, a: c.show(a), b: c.show(b), edge, tier: "secondary" });
  }

  let winner = null, basis = "";
  const recent = ab && ba ? latestH2H(a, b) : null;
  if (ab !== ba) { winner = ab ? a : b; basis = "Head-to-head"; reasons.unshift(`${winner.name} won their match`); }
  else if (recent) {
    winner = recent.winner; basis = "Most recent head-to-head";
    reasons.unshift(`Split series; ${winner.name} won the most recent match (${recent.winType} ${recent.score}, ${recent.event}, ${recent.date})`);
  }
  else if (pScore) { winner = pScore > 0 ? a : b; basis = "Primary criteria"; }
  else if (sScore) {
    winner = sScore > 0 ? a : b; basis = "Secondary criteria";
    if (reasons.length) reasons.push("Primary criteria split evenly, so secondary criteria decide");
    for (const c of CRITERIA.secondary) {
      const [va, vb] = critVals(c, a, b);
      if (va !== vb) reasons.push(`${c.label}: ${va > vb ? a.name : b.name}`);
    }
  } else {
    const na = bestNationals(a), nb = bestNationals(b);
    if (na !== nb) { winner = na > nb ? a : b; basis = "Tie-break"; reasons.push(`Similar resumes; ${winner.name} has the stronger nationals history`); }
  }
  if (ab && ba && !recent) reasons.unshift("Split head-to-head with no dates to tell which was more recent, so it falls through to the other criteria");
  if (!winner) reasons.push("Too close to call from the comments. Check View Matches.");
  return { winner, basis, reasons, rows };
}


// lower-ranked wrestler is at least as good on every primary criterion and better on at least one
// lower-ranked wrestler is clearly better on at least one primary criterion and not clearly worse on any
export function resumeInversion(hi, lo) {
  const rows = CRITERIA.primary.map(c => ({ key: c.key, label: c.label, hi: c.val(hi), lo: c.val(lo), showHi: c.show(hi), showLo: c.show(lo), margin: c.margin || 0 }));
  const notWorse = rows.every(r => r.lo >= r.hi - r.margin / 2);
  const better = rows.filter(r => r.lo - r.hi >= Math.max(r.margin, 0.01));
  return notWorse && better.length ? { rows, better } : null;
}
