// Each wrestler's resume score: significant wins, prior nationals, common opponents, record, tournament finishes.
import { ctx } from "./ctx.js";
import { natEntry, opponents } from "./board-parser.js";
import { NON_CONTEST, placeFromRound, profileSummary } from "./flo-parser.js";
import { commentClause, findOnBoard } from "./head-to-head.js";
import { profileOf } from "./profiles.js";
import { agoText, matchWeight, natScore, seasonOf, yearWeight } from "./recency.js";
import { lastName, ordinal, round1 } from "./util.js";


// Coach's point system. Each category counts only its best item (it caps out);
// the other items still count when two wrestlers finish with the same points.

// head-to-head win over a ranked wrestler, by his current rank
export function rankValue(r) { return !r ? 0 : r <= 5 ? 20 : r <= 10 ? 15 : r <= 20 ? 10 : r <= 25 ? 5 : 0; }

// win over a common opponent, by the rank of the wrestler that common opponent is tied to
export function commonValue(r) { return !r ? 0 : r <= 5 ? 20 : r <= 10 ? 15 : r <= 15 ? 10 : r <= 25 ? 5 : 0; }

// winning percentage this season
export function wlValue(pct) { return pct >= 1 ? 20 : pct >= 0.9 ? 15 : pct >= 0.8 ? 10 : pct >= 0.7 ? 5 : 0; }


// who an opponent is and where he's ranked: the board first, then the ballots' published rank, then the rank a comment claims
export function oppInfo(name, school, claimedRank, self) {
  const b = ctx.board.length ? findOnBoard(ctx.board.filter(x => x !== self), name, school) : null;
  if (b) return { rank: b.boardRank, name: b.name, w: b };
  const ln = lastName(name), first = String(name).trim().split(/\s+/)[0] || "";
  const initialOnly = /^[a-z]\.?$/i.test(first);
  const hits = ctx.ballot.filter(r => lastName(r.name) === ln && (!initialOnly || r.name[0].toLowerCase() === first[0].toLowerCase()));
  if (hits.length === 1 && hits[0].pub) return { rank: hits[0].pub, name: hits[0].name, w: null };
  return { rank: claimedRank || null, name, w: null };
}


// nationals results read from captured FloWrestling matches
export function floNationals(w) {
  const p = typeof profileOf === "function" ? profileOf(w) : null;
  if (!p) return [];
  const byEvent = {};
  for (const m of p.parsed.matches) if (/NAIA\s+National/i.test(m.event)) (byEvent[m.event + "|" + m.date] ||= []).push(m);
  return Object.values(byEvent).map(ms => {
    const t = Date.parse(ms[0].date);
    const year = !isNaN(t) ? new Date(t).getFullYear() : +((ms[0].event.match(/\d{4}/) || [])[0] || 0);
    let place = null;
    for (const m of ms) { const pl = placeFromRound(m.round, m.result); if (pl) place = pl; }
    let e;
    if (place === 1) e = natEntry(year, "champion", 1);
    else if (place) e = natEntry(year, "placer", place);
    else {
      // no placement match: losing in the 4th consolation round or later is the round of 12
      const cons = Math.max(0, ...ms.map(m => +((m.round.match(/cons\.?\s*round\s*(\d+)/i) || [])[1] || 0)));
      e = natEntry(year, cons >= 4 ? "blood round" : "qualifier", null);
    }
    return { ...e, src: `FloWrestling, ${ms[0].event}` };
  }).filter(e => e.year);
}

// comment and FloWrestling nationals together, best result per year
export function nationalsList(w) {
  const byYear = new Map();
  for (const e of [...w.nationals.map(e => ({ ...e, src: e.src || "rater comment" })), ...floNationals(w)]) {
    const prev = byYear.get(e.year);
    if (!prev || natScore(e) > natScore(prev)) byYear.set(e.year, e);
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

// national champ 20, finalist 18, 3rd 16 ... 8th 11, round of 12 10, qualifier 9
export const NAT_POINTS = { 1: 20, 2: 18, 3: 16, 4: 15, 5: 14, 6: 13, 7: 12, 8: 11 };
export const MULTI_AA = 18, MULTI_NQ = 10;

export function natPoints(e) {
  if (e.tier === "champion") return 20;
  if (e.tier === "placer") return NAT_POINTS[e.place] || 11;
  return e.tier === "blood round" ? 10 : e.tier === "qualifier" ? 9 : 0;
}

const natText = e => `${e.tier === "placer" ? e.label + " place" : e.tier === "champion" ? "National champion" : e.label === "NQ" ? "National qualifier" : "Round of 12"} at ${e.year} nationals${agoText(e.year)}`;

// the best of: each finish on its own, multiple All-American (18), multiple trips (10); older seasons count less
export function natOptions(w) {
  const all = nationalsList(w);
  const opts = all.map(e => ({ pts: natPoints(e) * yearWeight(e.year), text: natText(e), src: e.src, year: e.year }));
  const aa = all.filter(e => e.tier === "champion" || e.tier === "placer");
  if (aa.length >= 2) opts.push({ pts: MULTI_AA * yearWeight(aa[0].year), text: `Multiple All-American (${aa.map(e => e.year).join(", ")})`, src: listSrc(aa) });
  if (all.length >= 2) opts.push({ pts: MULTI_NQ * yearWeight(all[0].year), text: `Multiple national qualifier (${all.map(e => e.year).join(", ")})`, src: listSrc(all) });
  return opts.sort((a, b) => b.pts - a.pts);
}
const listSrc = es => [...new Set(es.map(e => e.src))].join("; ");

// keep the best item as the category's points; the rest are listed but don't add
function capPart(part) {
  part.items.sort((a, b) => b.pts - a.pts);
  part.items.forEach((x, k) => { x.counted = k === 0; });
  part.pts = part.items.length ? Math.max(0, part.items[0].pts) : 0;
}


export function resumeParts(w) {
  if (ctx.cache.has(w)) return ctx.cache.get(w);
  const parts = { sig: { pts: 0, items: [] }, nat: { pts: 0, items: [] }, com: { pts: 0, items: [] }, wl: { pts: 0, items: [] }, trn: { pts: 0, items: [] } };
  const p = typeof profileOf === "function" ? profileOf(w) : null;

  // significant wins: the best win over a ranked opponent, by his current rank; wins from older seasons count less
  const wins = new Map();
  const addWin = (key, item) => { const cur = wins.get(key); if (!cur || item.pts > cur.pts || (item.flo && !cur.flo && item.pts >= cur.pts - 0.5)) wins.set(key, item); };
  for (const o of w.h2hWins) {
    const oi = oppInfo(o.name, o.school, o.rank, w);
    const v = rankValue(oi.rank);
    if (v > 0) addWin(lastName(oi.name), { pts: v, text: `Beat ${oi.rank ? "#" + oi.rank + " " : ""}${oi.name}`, src: `rater comment: "${commentClause(w.comment, o.name)}"` });
  }
  if (p) for (const m of p.parsed.matches) {
    if (m.result !== "W" || NON_CONTEST.has(m.winType)) continue;
    const oi = oppInfo(m.opponent, m.oppTeam, null, w);
    if (!oi.rank) continue;
    const v = rankValue(oi.rank) * matchWeight(m.date);
    if (v > 0) addWin(lastName(oi.name), { pts: v, flo: true, text: `Beat #${oi.rank} ${oi.name}, ${m.winType} ${m.score}`, src: `FloWrestling, ${m.event}, ${m.date}` });
  }
  parts.sig.items = [...wins.values()];
  capPart(parts.sig);

  // prior nationals: best finish only
  parts.nat.items = natOptions(w);
  capPart(parts.nat);

  // common-opponent wins named in rater comments
  for (const o of w.commonWins) {
    const oi = oppInfo(o.name, o.school, o.rank, w);
    const v = commonValue(oi.rank);
    if (v > 0) parts.com.items.push({ pts: v, text: `Common-opponent edge over ${oi.rank ? "#" + oi.rank + " " : ""}${oi.name}`, src: `rater comment: "${commentClause(w.comment, o.name)}"` });
  }
  capPart(parts.com);

  // win/loss this season: 100% 20, 90% 15, 80% 10, 70% 5, once he has 4 or more matches
  const r = seasonRecord(w);
  if (r && r.w + r.l >= 4) {
    const pct = r.w / (r.w + r.l);
    parts.wl.pts = wlValue(pct);
    parts.wl.items.push({ pts: parts.wl.pts, text: `${r.w}-${r.l} this season (${Math.round(pct * 100)}%)`, src: r.src === "comment" ? "rater comment" : "FloWrestling" });
  }

  // tournament finishes this season (Coach's strength-of-schedule points are still to come): title 4, final 3, other placings 1.5
  for (const f of seasonFinishes(w)) {
    const v = f.pts === 3 ? 4 : f.pts === 2 ? 3 : 1.5;
    parts.trn.items.push({ pts: v, text: f.label, src: f.flo ? "FloWrestling" : "rater comment" });
  }
  parts.trn.pts = parts.trn.items.reduce((a, x) => a + x.pts, 0);

  let total = 0;
  for (const k of Object.keys(parts)) { parts[k].pts = round1(parts[k].pts); total += (ctx.weights[k] ?? 1) * parts[k].pts; }
  parts.total = round1(total);
  parts.wins = parts.sig.items.length + parts.com.items.length;   // breaks a tie on points
  parts.hasData = Object.keys(ctx.weights).some(k => parts[k].items.length) || !!p;
  ctx.cache.set(w, parts);
  return parts;
}

export const PART_LABEL = { sig: "Significant wins", nat: "Prior nationals", com: "Common opponents", wl: "Win/loss", trn: "Tournament finishes" };

export const PART_PHRASE = { sig: "wins over ranked wrestlers", nat: "nationals history", com: "common opponents", wl: "record this season", trn: "tournament finishes this season" };


// kept for the Compare tab, Pair check and Evidence: the same parts, shown per criterion
export function partShow(k) { return w => { const it = resumeParts(w)[k].items; return it.length ? it.map(x => x.text).join("; ") : "none"; }; }

// older callers
export function sigWins(w) { return resumeParts(w).sig.items.map(x => { const m = x.text.match(/#(\d+)\s+(.+?)(?:,|$)/); return m ? { rank: +m[1], name: m[2] } : { rank: null, name: x.text }; }); }

export function winsValue(list) { return list.length; }

export function fmtWins(list) { return list.length ? list.map(o => `#${o.rank ?? "?"} ${o.name}`).join("; ") : "none"; }


// this season's record: FloWrestling if attached, otherwise a record in the comment that isn't "last season"
export function seasonRecord(w) {
  const p = typeof profileOf === "function" ? profileOf(w) : null;
  if (p && p.parsed.stats && p.parsed.stats.season) return { ...p.parsed.stats.season, src: "FloWrestling" };
  if (p) { const s = profileSummary(p.parsed); if (s.season.w + s.season.l) return { w: s.season.w, l: s.season.l, src: "FloWrestling" }; }
  const r = w.records.find(x => !/last\s+season/i.test(x));
  if (r) { const [a, b] = r.split("-").map(Number); return { w: a, l: b, src: "comment" }; }
  return null;
}

export function winPct(w) { const r = seasonRecord(w); return r && r.w + r.l ? r.w / (r.w + r.l) : null; }


// this season's tournament placings: champion 3, finalist 2, other placings 1
export function placePoints(text) {
  if (/champ/i.test(text)) return 3;
  if (/finalist|runner[- ]?up|\b2nd\b/i.test(text)) return 2;
  const m = text.match(/\b(\d)(?:st|nd|rd|th)\b/);
  return m ? (+m[1] === 1 ? 3 : +m[1] === 2 ? 2 : 1) : 1;
}

export function seasonFinishes(w) {
  const list = w.tournaments.map(t => ({ label: t, pts: placePoints(t) }));
  const p = typeof profileOf === "function" ? profileOf(w) : null;
  if (p) {
    const cur = seasonOf(ctx.today());
    for (const e of profileSummary(p.parsed).events) {
      const t = Date.parse(e.date);
      if (!e.finish || isNaN(t) || seasonOf(new Date(t)) !== cur || e.nationals) continue;
      if (list.some(x => x.label.toLowerCase().includes(e.name.toLowerCase().split(" ")[0]))) continue;
      list.push({ label: `${e.name} ${ordinal(e.finish)}`, pts: e.finish === 1 ? 3 : e.finish === 2 ? 2 : 1, flo: true });
    }
  }
  return list;
}
