// Looks up a wrestler's captured FloWrestling results and compares two wrestlers' results.
import { ctx } from "./ctx.js";
import { lastName, normName } from "./util.js";

export function profileOf(w) {
  const exact = ctx.profiles[normName(w.name)];
  if (exact) return exact;
  const ln = lastName(w.name), t = String(w.team || "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 8);
  const hits = Object.values(ctx.profiles).filter(p => lastName(p.name) === ln && (!p.team || !t || p.team.toLowerCase().replace(/[^a-z]/g, "").slice(0, 8) === t));
  return hits.length === 1 ? hits[0] : null;
}

export function sameWrestler(oppName, w) {
  const a = normName(oppName), b = normName(w.name);
  if (a === b) return true;
  const pa = a.split(" "), pb = b.split(" ");   // "E. Potter" vs "Evan Potter"
  return pa[pa.length - 1] === pb[pb.length - 1] && pa[0][0] === pb[0][0] && (pa[0].length <= 2 || pb[0].length <= 2);
}

export function profileMatchesVs(w, other) {
  const p = profileOf(w);
  return p ? p.parsed.matches.filter(x => sameWrestler(x.opponent, other)) : [];
}


export function verifyComment(w) {
  const p = profileOf(w);
  if (!p) return [];
  return [...w.h2hWins.map(o => ({ o, kind: "win" })), ...w.commonWins.map(o => ({ o, kind: "common" }))].map(({ o, kind }) => {
    const hit = p.parsed.matches.find(x => lastName(x.opponent) === lastName(o.name));
    return { claim: `${kind === "common" ? "Common over" : "Win over"} #${o.rank ?? "?"} ${o.name}`, kind,
             found: kind === "win" ? (hit && hit.result === "W" ? hit : null) : null,
             contradicts: kind === "win" && hit && hit.result === "L" ? hit : null };
  });
}


export function commonOpponents(a, b) {
  const pa = profileOf(a), pb = profileOf(b);
  if (!pa || !pb) return null;
  const out = [];
  const byName = new Map();
  for (const x of pa.parsed.matches) {
    if (sameWrestler(x.opponent, b)) continue;
    const k = normName(x.opponent);
    (byName.get(k) || byName.set(k, []).get(k)).push(x);
  }
  const seen = new Set();
  for (const y of pb.parsed.matches) {
    const k = normName(y.opponent);
    if (!byName.has(k) || sameWrestler(y.opponent, a) || seen.has(k)) continue;
    seen.add(k);
    out.push({ opponent: y.opponent, team: y.oppTeam, a: byName.get(k), b: pb.parsed.matches.filter(z => normName(z.opponent) === k) });
  }
  return out;
}
