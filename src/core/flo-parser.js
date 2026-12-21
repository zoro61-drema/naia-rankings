// Reads FloWrestling profile text in every layout it comes in (copied tables, the full Results tab, a captured page).
import { ctx } from "./ctx.js";
import { seasonOf } from "./recency.js";
import { normName } from "./util.js";


// ================================================= FloWrestling profile paste
// Handles three shapes of the same table:
//   markdown-ish:  L[Amad Soufi](https://...)MBUDEC3-8Cons. Round 4285
//   tab-separated: L <tab> Amad Soufi <tab> MBU <tab> DEC <tab> 3-8 <tab> Cons. Round 4 <tab> 285
//   plain run-on:  LAmad SoufiMBUDEC3-8Cons. Round 4285
export const WIN_TYPES = ["SV-1", "SV-2", "TB-1", "TB-2", "UTB", "DEC", "MFF", "DFF", "FALL", "INJ", "FOR", "SV", "TB", "MD", "TF", "FF", "DQ", "NC", "F"];

export const WT_ALT = WIN_TYPES.map(t => t.replace("-", "\\-")).join("|");

export const SCORE = String.raw`\d{1,2}-\d{1,2}(?:\s*\d{1,2}:\d{2})?|\d{1,2}:\d{2}`;

export const REST_RE = new RegExp(String.raw`^([A-Z][A-Z0-9&.]*?)\s*(${WT_ALT})\s*(${SCORE})?\s*((?:[A-Z][a-z]|\d|---).*?)?\s*(\d{3})?\s*(?:Watch|Replay)?$`);

export const EVENT_RE = /^(.+?)\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:\s*-\s*\d{1,2})?,\s*\d{4})\s*(?:(\d+-\d+)\s*Record)?\s*$/;

export const NON_CONTEST = new Set(["FF", "MFF", "DFF", "INJ", "FOR", "DQ", "NC"]);

export const BONUS = new Set(["F", "FALL", "TF", "MD"]);


export const DATE_RE = /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:\s*-\s*\d{1,2})?,\s*\d{4}$/;

export const HEADER_CELLS = new Set(["w/l", "opponent", "win type", "score", "round", "weight", "watch", "replay", "results", "team", "result", "date", "event", "rnd.", "wt.", "brackets", "view all"]);


// When every cell lands on its own line, rebuild one tab-separated line per match and per event.
export function regroupCells(text) {
  const tokens = text.replace(/\r/g, "").split("\n").map(t => t.replace(/\u00a0/g, " ").trim()).filter(Boolean);
  const loneWL = tokens.filter(t => /^[WL]$/.test(t)).length;
  if (loneWL < 1) return text;
  const out = [];
  let row = null, pending = [];
  // an event header is "name, date" optionally followed by "x-y Record"
  const flushEvent = () => {
    const di = pending.map(x => DATE_RE.test(x)).lastIndexOf(true);
    if (di > 0) out.push(`${pending[di - 1]}\t${pending[di]}\t`);
    pending = [];
  };
  for (const t of tokens) {
    if (HEADER_CELLS.has(t.toLowerCase())) continue;
    if (/^[WL]$/.test(t)) { if (row) out.push(row.join("\t")); else flushEvent(); row = [t]; continue; }
    if (row && DATE_RE.test(t)) {            // a new event started right after a row with no weight
      const name = row.pop(); out.push(row.join("\t")); row = null; pending = [name, t]; continue;
    }
    if (row) {
      row.push(t);
      if (/^\d{2,3}$/.test(t) && row.length >= 5) { out.push(row.join("\t")); row = null; }
      continue;
    }
    const rec = t.match(/^(.*?)(\d+-\d+)\s*Record$/);
    if (rec) {
      let name = "", date = "";
      const inline = rec[1].trim();
      if (inline && DATE_RE.test(inline)) { date = inline; name = pending.pop() || ""; }
      else if (inline) { out.push(t); pending = []; continue; }
      else if (!pending.length && /\t$/.test(out[out.length - 1] || "")) { out[out.length - 1] += `${rec[2]} Record`; continue; }
      else { date = DATE_RE.test(pending[pending.length - 1] || "") ? pending.pop() : ""; name = pending.pop() || ""; }
      out.push(`${name}\t${date}\t${rec[2]} Record`);
      pending = [];
      continue;
    }
    pending.push(t);
  }
  if (row) out.push(row.join("\t"));
  return out.join("\n");
}


// Split "Amad Soufi MBU DEC 3-8 Cons. Round 4 285" (with or without spaces) after the W/L.
export function splitRunOn(body) {
  for (let j = 1; j < body.length; j++) {
    const prev = body[j - 1], ch = body[j];
    if (!/[A-Z]/.test(ch)) continue;
    if (!(/[a-z.'’)]/.test(prev) || (prev === " " && /[a-z.'’)]/.test(body[j - 2] || "")))) continue;
    const name = body.slice(0, j).trim();
    if (!/\s/.test(name) && name.length < 3) continue;
    const r = body.slice(j).trim().match(REST_RE);
    if (r) return { opponent: name, r };
  }
  return null;
}


export function cellsToMatch(c) {
  if (!/^[WL]$/.test(c[0]) || c.length < 4) return null;
  const rest = c.slice(1).filter(x => x !== "" && !/^(watch|replay)$/i.test(x));
  const wi = rest.findIndex((x, i) => i >= 1 && WIN_TYPES.includes(x.toUpperCase()));
  if (wi < 1) {
    // team and win type may be glued together, e.g. "MBUDEC"
    for (let i = 1; i < rest.length; i++) {
      const g = rest[i].match(new RegExp(`^(.*?[A-Za-z0-9.)])\\s*(${WT_ALT})$`));
      if (g) { rest.splice(i, 1, g[1], g[2]); return cellsToMatch([c[0], ...rest]); }
    }
    return null;
  }
  const opponent = rest[0];
  const oppTeam = rest.slice(1, wi).join(" ");
  const winType = rest[wi].toUpperCase();
  let k = wi + 1, score = "";
  if (rest[k] && new RegExp(`^(?:${SCORE})$`).test(rest[k])) score = rest[k++];
  let weight = "";
  if (rest.length > k && /^\d{2,3}$/.test(rest[rest.length - 1])) weight = rest.pop();
  const round = rest.slice(k).join(" ");
  return { result: c[0], opponent, oppTeam, winType, score, round, weight };
}


export function parseFloProfile(text) {
  const events = [], matches = [], unparsed = [];
  let ev = { name: "(no event header)", date: "", record: "" };
  let hidden = 0;
  text = regroupCells(text);
  for (let raw of text.replace(/\r/g, "").split("\n")) {
    let line = raw.replace(/ /g, " ").trim();
    if (!line || /^results$/i.test(line) || /^W\/L/i.test(line)) continue;
    const linkless = line.replace(/\[([^\]]+)\]\([^)]*\)/g, "\u0001$1\u0002");

    // event header
    const evLine = linkless.replace(/[\u0001\u0002]/g, "").replace(/\t+/g, " ");
    const em = evLine.match(EVENT_RE);
    if (em && !/^[WL]\u0001/.test(linkless)) {
      ev = { name: em[1].trim(), date: em[2].replace(/\s+/g, " "), record: em[3] || "" };
      events.push(ev);
      continue;
    }

    let m = null;
    if (line.includes("\t")) {
      m = cellsToMatch(line.split("\t").map(x => x.trim()));
    } else {
      let head = null;
      const lm = linkless.match(/^([WL])\u0001(.+?)\u0002(.*)$/);
      if (lm) head = { result: lm[1], opponent: lm[2].trim(), rest: lm[3] };
      let r = null;
      if (head) r = head.rest.trim().match(REST_RE);
      else {
        const wl = line.match(/^([WL])\s*([A-Z].*)$/);
        const sp = wl && splitRunOn(wl[2]);
        if (sp) { head = { result: wl[1], opponent: sp.opponent }; r = sp.r; }
      }
      if (head && r) m = { result: head.result, opponent: head.opponent, oppTeam: r[1], winType: r[2], score: (r[3] || "").trim(), round: (r[4] || "").trim(), weight: r[5] || "" };
    }
    if (m && (/^opponent name$/i.test(m.opponent) || (m.oppTeam === "TEAM" && /^0-0$/.test(m.score)))) { hidden++; continue; }
    if (m) {
      m.score = m.score.replace(/^(\d{1,2}-\d{1,2})(\d{1,2}:\d{2})$/, "$1 $2");
      matches.push({ ...m, event: ev.name, date: ev.date });
    }
    else if (/^[WL]/.test(line)) unparsed.push(line);
  }
  // events whose only rows were hidden placeholders aren't useful
  const used = new Set(matches.map(x => x.event + "|" + x.date));
  return { events: events.filter(e => used.has(e.name + "|" + e.date)), matches, unparsed, hidden };
}


// The full Results tab lists one match per row, date first, grouped by season:
//   2021-2022 / 03/05  L  Replay  DEC 4-1  E. Potter  Southern Oregon  2022 NAIA National Championships  Cons. Round 4  133
export const RESULT_CELL = /^(SV-\d|TB-\d|UTB|DEC|MD|TF|FALL|F|FF|MFF|M\s*FOR|FOR|DFF|INJ|DQ|NC)\b\s*(.*)$/i;

export function normWinType(t) { t = t.toUpperCase().replace(/\s+/g, " "); return t === "M FOR" ? "MFF" : t === "FOR" ? "FF" : t === "FALL" ? "F" : t; }

export function parseFloResultRows(text) {
  const tokens = [];
  for (const line of text.replace(/\r/g, "").split("\n")) for (const c of line.split("\t")) { const t = c.replace(/\u00a0/g, " ").trim(); if (t) tokens.push(t); }
  const matches = [];
  let season = null;
  for (let i = 0; i < tokens.length; i++) {
    const sm = tokens[i].match(/^(\d{4})\s*-\s*(\d{2}|\d{4})$/);
    if (sm && !/^\d{1,2}-\d{1,2}$/.test(tokens[i])) { season = +sm[1]; continue; }
    const dm = tokens[i].match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
    if (!dm || !/^[WL]$/.test(tokens[i + 1] || "")) continue;
    let j = i + 2;
    while (/^(replay|watch)$/i.test(tokens[j] || "")) j++;
    const rc = (tokens[j] || "").match(RESULT_CELL);
    if (!rc) continue;
    const cells = tokens.slice(j + 1, j + 6);   // opponent, team, event, round, weight
    if (cells.length < 4) continue;
    const mon = +dm[1], day = +dm[2];
    let year = dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : season ? (mon >= 7 ? season : season + 1) : null;
    const date = year ? new Date(year, mon - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : `${mon}/${day}`;
    const weight = /^\d{2,3}$/.test(cells[4] || "") ? cells[4] : "";
    matches.push({ result: tokens[i + 1], opponent: cells[0].replace(/^\d+\.\s*/, ""), oppTeam: cells[1], winType: normWinType(rc[1]),
                   score: rc[2].trim(), event: cells[2], round: cells[3], weight, date });
    i = j + (weight ? 5 : 4);
  }
  const events = [];
  for (const m of matches) {
    let e = events.find(x => x.name === m.event && x.date === m.date);
    if (!e) { e = { name: m.event, date: m.date, record: "", w: 0, l: 0 }; events.push(e); }
    m.result === "W" ? e.w++ : e.l++; e.record = `${e.w}-${e.l}`;
  }
  return { events, matches, unparsed: [], hidden: 0 };
}

// combine two parses of the same page, keeping one copy of each match
export function mergeParses(a, b) {
  const key = m => [m.result, normName(m.opponent), m.score, String(m.date).slice(0, 6)].join("|");
  const seen = new Set(a.matches.map(key));
  const extra = b.matches.filter(m => !seen.has(key(m)));
  const evKey = e => e.name + "|" + e.date;
  const evs = [...a.events];
  for (const e of b.events) if (!evs.some(x => evKey(x) === evKey(e)) && extra.some(m => m.event === e.name && m.date === e.date)) evs.push(e);
  return { events: evs, matches: [...a.matches, ...extra], unparsed: a.unparsed, hidden: (a.hidden || 0) + (b.hidden || 0) };
}


// a whole FloWrestling profile page (document.body.innerText): name, team, header stats and results
export function parseFloPage(text, url) {
  const lines = text.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
  let name = "", team = "";
  const anchor = lines.findIndex(l => /^(claim profile|add to favorites|follow)$/i.test(l));
  if (anchor >= 2) { name = lines[anchor - 2]; team = lines[anchor - 1].replace(/\s+(men's|women's)\s+wrestling$/i, ""); }
  if (!name && url) {
    const m = String(url).match(/\/people\/[^-\/]+-([a-z-]+?)(?:-[0-9a-f]{8,})?(?:[\/?#]|$)/i);
    if (m) name = m[1].split("-").map(x => x[0].toUpperCase() + x.slice(1)).join(" ");
  }
  const after = (label) => { const i = lines.findIndex(l => label.test(l)); return i >= 0 ? lines[i + 1] : ""; };
  const rec = s => { const m = String(s).match(/(\d+)\s*-\s*(\d+)/); return m ? { w: +m[1], l: +m[2] } : null; };
  const seasonLabelLine = lines.find(l => /^\d{4}-\d{2} Record$/.test(l)) || "";
  const stats = {
    overall: rec(after(/^Overall Record$/i)),
    season: rec(after(/^\d{4}-\d{2} Record$/)),
    seasonLabel: seasonLabelLine.replace(/ Record$/, ""),
    bonusPct: (after(/Bonus Win %$/i).match(/\d+/) || [null])[0],
  };
  // everything up to the paywall notice or the footer, after the first match row (menus above it are harmless)
  const firstRow = lines.findIndex(l => /^[WL]$/.test(l) || /^[WL](\t|\[)/.test(l) || /^\d{1,2}\/\d{1,2}(\t|$)/.test(l));
  const end = lines.findIndex((l, i) => i > firstRow && /^(upgrade to see all|teammates$|customer support$)/i.test(l));
  const section = lines.slice(0, end < 0 ? lines.length : end).join("\n");
  const parsed = mergeParses(parseFloProfile(section), parseFloResultRows(section));
  parsed.stats = stats;
  const paywalled = lines.some(l => /^upgrade to see all/i.test(l)) || parsed.hidden > 0;
  return { name, team, stats, parsed, paywalled, url: url || "" };
}


export function placeFromRound(round, result) {
  const m = String(round).match(/(\d+)(?:st|nd|rd|th)\s+Place/i);
  if (m) { const p = +m[1]; return result === "W" ? p : p + 1; }
  if (/^final/i.test(round) || /championship\s+final/i.test(round)) return result === "W" ? 1 : 2;
  return null;
}


export function profileSummary(p) {
  const ms = p.matches;
  const wins = ms.filter(x => x.result === "W"), losses = ms.filter(x => x.result === "L");
  const contestedW = wins.filter(x => !NON_CONTEST.has(x.winType));
  const contestedL = losses.filter(x => !NON_CONTEST.has(x.winType));
  const byType = {};
  for (const x of wins) byType[x.winType] = (byType[x.winType] || 0) + 1;
  const bonus = contestedW.filter(x => BONUS.has(x.winType)).length;
  const events = p.events.map(e => {
    const em = ms.filter(x => x.event === e.name && x.date === e.date);
    let finish = null;
    for (const x of em) { const pl = placeFromRound(x.round, x.result); if (pl) finish = pl; }
    return { ...e, matches: em, finish, nationals: /NAIA\s+National/i.test(e.name) };
  });
  return {
    total: ms.length, w: wins.length, l: losses.length,
    contestedW: contestedW.length, contestedL: contestedL.length,
    byType, bonus, bonusRate: contestedW.length ? bonus / contestedW.length : 0,
    events, losses, weights: [...new Set(ms.map(x => x.weight).filter(Boolean))],
    recent: ms.slice(0, 10),
    season: (() => {
      const cur = seasonOf(ctx.today());
      const sm = ms.filter(x => { const t = Date.parse(x.date); return !isNaN(t) && seasonOf(new Date(t)) === cur; });
      return { w: sm.filter(x => x.result === "W").length, l: sm.filter(x => x.result === "L").length, label: `${cur - 1}-${String(cur).slice(2)}` };
    })(),
  };
}

export function fmtMatch(x) { return `${x.result} ${x.winType}${x.score ? " " + x.score : ""}`; }
