// Each wrestler's resume score: significant wins, prior nationals, common opponents, record, tournament finishes.
import { ctx } from "./ctx.js";
import { natEntry, opponents } from "./board-parser.js";
import { NON_CONTEST, placeFromRound, profileSummary } from "./flo-parser.js";
import { commentClause, findOnBoard } from "./head-to-head.js";
import { profileOf } from "./profiles.js";
import { agoText, matchWeight, natScore, seasonOf, yearWeight } from "./recency.js";
import { lastName, ordinal, round1 } from "./util.js";


// value of beating a ranked wrestler, by his current rank
export function rankValue(r) { return !r ? 0 : r <= 5 ? 8 : r <= 10 ? 6 : r <= 15 ? 4 : r <= 20 ? 2.5 : r <= 26 ? 1.5 : 0; }

// each additional significant win counts a little less, so a pile of wins can't outweigh everything else
export const WIN_DECAY = [1, 0.8, 0.65, 0.5, 0.4];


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

export const NAT_POINTS = { 1: 25, 2: 20, 3: 17, 4: 15, 5: 13, 6: 11, 7: 10, 8: 9 };

export function natPoints(e) {
  if (e.tier === "champion") return 25;
  if (e.tier === "placer") return NAT_POINTS[e.place] || 12;
  return e.tier === "blood round" ? 5 : e.tier === "qualifier" ? 3 : 0;
}

// extra value for beating someone with a nationals pedigree
export function pedigree(oppW) {
  if (!oppW) return 0;
  const best = Math.max(0, ...nationalsList(oppW).map(natPoints));
  return best >= 25 ? 3 : best >= 9 ? 2 : best >= 5 ? 1 : 0;
}


export function resumeParts(w) {
  if (ctx.cache.has(w)) return ctx.cache.get(w);
  const parts = { sig: { pts: 0, items: [] }, nat: { pts: 0, items: [] }, com: { pts: 0, items: [] }, wl: { pts: 0, items: [] }, trn: { pts: 0, items: [] } };
  const p = typeof profileOf === "function" ? profileOf(w) : null;

  // significant wins: each win over a ranked opponent, by his current rank and pedigree; FloWrestling wins weighted by recency
  const wins = new Map();
  const addWin = (key, item) => { const cur = wins.get(key); if (!cur || item.pts > cur.pts || (item.flo && !cur.flo && item.pts >= cur.pts - 0.5)) wins.set(key, item); };
  for (const o of w.h2hWins) {
    const oi = oppInfo(o.name, o.school, o.rank, w);
    const v = rankValue(oi.rank) + pedigree(oi.w);
    if (v > 0) addWin(lastName(oi.name), { pts: v, text: `Beat ${oi.rank ? "#" + oi.rank + " " : ""}${oi.name}`, src: `rater comment: "${commentClause(w.comment, o.name)}"` });
  }
  if (p) for (const m of p.parsed.matches) {
    if (m.result !== "W" || NON_CONTEST.has(m.winType)) continue;
    const oi = oppInfo(m.opponent, m.oppTeam, null, w);
    if (!oi.rank) continue;
    const bonus = /^(F|FALL|TF)$/.test(m.winType) ? 1 : m.winType === "MD" ? 0.5 : 0;
    const v = (rankValue(oi.rank) + pedigree(oi.w) + bonus) * matchWeight(m.date);
    if (v > 0) addWin(lastName(oi.name), { pts: v, flo: true, text: `Beat #${oi.rank} ${oi.name}, ${m.winType} ${m.score}`, src: `FloWrestling, ${m.event}, ${m.date}` });
  }
  parts.sig.items = [...wins.values()].sort((a, b) => b.pts - a.pts);
  parts.sig.items.forEach((x, k) => { x.pts = x.pts * WIN_DECAY[Math.min(k, WIN_DECAY.length - 1)]; });
  parts.sig.pts = parts.sig.items.reduce((a, x) => a + x.pts, 0);

  // prior nationals: best result plus a quarter of the others, older seasons counting less
  const nats = nationalsList(w).map(e => ({ e, pts: natPoints(e) * yearWeight(e.year) })).sort((a, b) => b.pts - a.pts);
  parts.nat.items = nats.map(({ e, pts }) => ({ pts, text: `${e.tier === "placer" ? e.label + " place" : e.tier === "champion" ? "National champion" : e.label === "NQ" ? "National qualifier" : "Round of 12"} at ${e.year} nationals${agoText(e.year)}`, src: e.src }));
  parts.nat.pts = nats.length ? nats[0].pts + 0.25 * nats.slice(1).reduce((a, x) => a + x.pts, 0) : 0;

  // common-opponent wins named in rater comments
  for (const o of w.commonWins) {
    const oi = oppInfo(o.name, o.school, o.rank, w);
    const v = 0.5 * rankValue(oi.rank);
    if (v > 0) parts.com.items.push({ pts: v, text: `Common-opponent edge over ${oi.rank ? "#" + oi.rank + " " : ""}${oi.name}`, src: `rater comment: "${commentClause(w.comment, o.name)}"` });
  }
  parts.com.pts = parts.com.items.reduce((a, x) => a + x.pts, 0);

  // win/loss this season: +5 for unbeaten down to -5 for winless, once he has 4 or more matches
  const r = seasonRecord(w);
  if (r && r.w + r.l >= 4) {
    const pct = r.w / (r.w + r.l);
    parts.wl.pts = (pct - 0.5) * 10;
    parts.wl.items.push({ pts: parts.wl.pts, text: `${r.w}-${r.l} this season (${Math.round(pct * 100)}%)`, src: r.src === "comment" ? "rater comment" : "FloWrestling" });
  }

  // tournament finishes this season: title 4, final 3, other placings 1.5
  for (const f of seasonFinishes(w)) {
    const v = f.pts === 3 ? 4 : f.pts === 2 ? 3 : 1.5;
    parts.trn.items.push({ pts: v, text: f.label, src: f.flo ? "FloWrestling" : "rater comment" });
  }
  parts.trn.pts = parts.trn.items.reduce((a, x) => a + x.pts, 0);

  let total = 0;
  for (const k of Object.keys(parts)) { parts[k].pts = round1(parts[k].pts); total += (ctx.weights[k] ?? 1) * parts[k].pts; }
  parts.total = round1(total);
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
