// Reads the pasted NAIA rankings board and pulls wins, nationals, losses and records out of rater comments.
import { natScore } from "./recency.js";
import { ordinal } from "./util.js";

export const ORDINAL = /^\d+(st|nd|rd|th)$/i;

export const SOURCE = /^(.*Ranking)\s*-\s*(\d+)$/i;


export function parseBoard(text) {
  const lines = text.replace(/\r/g, "").split("\n").map(l => l.replace(/ /g, " ").trim());
  const out = [];
  let i = 0;
  while (i < lines.length) {
    if (ORDINAL.test(lines[i]) && i + 3 < lines.length) {
      let j = i - 1;
      while (j >= 0 && !lines[j]) j--;
      const order = j >= 0 && /^\d+$/.test(lines[j]) ? parseInt(lines[j], 10) : out.length + 1;
      const w = blankWrestler();
      w.order = order;
      w.name = lines[i + 1];
      w.team = lines[i + 2];
      w.leagues = lines[i + 3];
      let k = i + 4;
      if (k < lines.length && lines[k].toLowerCase() === "view matches") k++;
      const comment = [];
      while (k < lines.length && !/^Points:/i.test(lines[k]) && !(ORDINAL.test(lines[k]) && k > i + 5)) {
        const ln = lines[k];
        const m = ln.match(SOURCE);
        if (m) w.sources.push({ name: m[1], rank: parseInt(m[2], 10) });
        else if (/^Comments:/i.test(ln)) comment.push(ln.replace(/^Comments:\s*/i, ""));
        else if (comment.length && ln) comment.push(ln);
        else if (/^\d+$/.test(ln)) w.previousRank = ln;
        k++;
      }
      if (k < lines.length && /^Points:/i.test(lines[k])) {
        w.points = parseFloat(lines[k].split(":")[1]) || 0;
      } else {
        k--; // next ordinal belongs to the next wrestler
      }
      w.comment = comment.join(" ");
      Object.assign(w, extractEvidence(w.comment));
      out.push(w);
      i = k;
    }
    i++;
  }
  out.sort((a, b) => a.order - b.order);
  out.forEach((w, idx) => { w.boardRank = idx + 1; w.id = idx + "-" + w.name; });
  return out;
}


export function blankWrestler() {
  return { id: "", order: 0, boardRank: 0, name: "", team: "", leagues: "", previousRank: "", sources: [],
           comment: "", points: 0, statedRank: null, nationals: [], h2hWins: [], commonWins: [],
           losses: [], records: [], tournaments: [] };
}


// "#12 Ramon (life)" -> {rank:12, name:"Ramon", school:"life"}
export const OPP = /#(\d+)\s+([A-Za-z][A-Za-z'\-]*(?:\s[A-Z][A-Za-z'\-]*)?)\s*(?:\(([^)]*)\))?/g;

export const STOP = String.raw`(?=\s*\/|\.\s|\.$|\bCOMMON\b|\blost\b|\bloss\b|\d{4}\b|$)`;


export function opponents(segment) {
  const out = [];
  for (const m of segment.matchAll(OPP)) out.push({ rank: parseInt(m[1], 10), name: m[2].trim(), school: (m[3] || "").trim() });
  return out;
}


export function natEntry(year, tier, place) {
  const label = tier === "champion" ? "Champion"
    : tier === "placer" ? (place ? ordinal(place) : "AA")
    : tier === "blood round" ? "Round of 12" : "NQ";
  return { year: String(year), tier, place: place || null, label };
}


export function extractNationals(c) {
  const pats = [
    [/(\d{4})\s+NAIA\s+National\s+Champ(?:ion)?/gi, m => natEntry(m[1], "champion", 1)],
    [/(\d{4})\s+(?:NAIA\s+)?(?:national\s+)?runner[- ]?up/gi, m => natEntry(m[1], "placer", 2)],
    [/(\d+)(?:st|nd|rd|th)\s+(?:at\s+)?(\d{4})\s+NAIA/gi, m => natEntry(m[2], "placer", +m[1])],
    [/(\d{4})\s+NAIA\s+(?:AA|All[- ]American)\s*(\d+)(?:st|nd|rd|th)?/gi, m => natEntry(m[1], "placer", +m[2])],
    [/(\d{4})\s+NAIA\s+(\d+)(?:st|nd|rd|th)\b/gi, m => natEntry(m[1], "placer", +m[2])],
    [/(\d{4})\s+(?:NAIA\s+)?(?:AA|All[- ]American)\b(?!\s*\d)/gi, m => natEntry(m[1], "placer", null)],
    [/(\d{4})\s+(?:NAIA\s+)?(?:blood\s*round(?:er)?|round\s+of\s+12|R12)/gi, m => natEntry(m[1], "blood round", null)],
    [/(?:round\s+of\s+12|R12)\s+(?:in\s+|at\s+)?(\d{4})/gi, m => natEntry(m[1], "blood round", null)],
    [/blood\s*round(?:er)?\s+(?:in\s+)?(\d{4})/gi, m => natEntry(m[1], "blood round", null)],
    [/(\d{4})\s+(?:NAIA\s+)?(?:NQ|national\s+qualifier)/gi, m => natEntry(m[1], "qualifier", null)],
    [/(?:NQ|national\s+qualifier)\s+(?:in\s+)?(\d{4})/gi, m => natEntry(m[1], "qualifier", null)],
  ];
  const byYear = new Map();
  for (const [re, fn] of pats) {
    for (const m of c.matchAll(re)) {
      const e = fn(m);
      const prev = byYear.get(e.year);
      if (!prev || natScore(e) > natScore(prev)) byYear.set(e.year, e);
    }
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}


export function extractEvidence(c) {
  const ev = { statedRank: null, nationals: [], h2hWins: [], commonWins: [], losses: [], records: [], tournaments: [] };
  if (!c) return ev;
  const r = c.match(/\branked\s*#(\d+)/i);
  if (r) ev.statedRank = parseInt(r[1], 10);

  for (const m of c.matchAll(new RegExp(String.raw`\bwins?\s+(?:vs\.?\s+|over\s+)(.*?)` + STOP, "gi"))) {
    // skip "COMMON ... over" segments, which are caught below
    const before = c.slice(Math.max(0, m.index - 12), m.index);
    if (/common\s*(opp\w*)?\s*$/i.test(before)) continue;
    ev.h2hWins.push(...opponents(m[1]));
  }
  for (const m of c.matchAll(new RegExp(String.raw`\bcommon\s+(?:opp(?:onent)?s?\s+)?(?:wins?\s+)?(?:over|vs\.?)\s+(.*?)` + STOP, "gi")))
    ev.commonWins.push(...opponents(m[1]));

  for (const m of c.matchAll(/\b(?:lost\s+to|loss\s+to|losses\s+to|L\s+to)\s+(?:#\d+\s+)?([^./,;]+)/gi))
    ev.losses.push(m[1].trim());

  for (const m of c.matchAll(/\b(\d{1,2}-\d{1,2})\b(\s+(?:last|this)\s+season)?/g))
    ev.records.push(m[1] + (m[2] || ""));

  ev.nationals = extractNationals(c);

  for (const m of c.matchAll(/((?:[A-Z][\w.']*\s+){0,3}(?:Open|Invite|Invitational|Classic|Duals)\s+(?:Champ(?:ion)?|finalist|runner[- ]?up|\d(?:st|nd|rd|th)))/g))
    ev.tournaments.push(m[1].trim());
  for (const m of c.matchAll(/\b([A-Z]{2,6}(?:\s+(?:Conference|Conf\.?))?\s+Champ(?:ion)?)\b/g))
    if (!/NAIA/.test(m[1])) ev.tournaments.push(m[1].trim());
  ev.tournaments = [...new Set(ev.tournaments)];
  return ev;
}


// parse the short forms used in the edit form
export function parseOppList(s) {
  return s.split(/[,;]/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.match(/^#?(\d+)?\s*([^()]+?)\s*(?:\(([^)]*)\))?$/);
    return m ? { rank: m[1] ? +m[1] : null, name: m[2].trim(), school: (m[3] || "").trim() } : { rank: null, name: x, school: "" };
  });
}

export function fmtOppsEdit(list) { return list.map(o => `${o.rank ? "#" + o.rank + " " : ""}${o.name}${o.school ? " (" + o.school + ")" : ""}`).join(", "); }

export function parseNatList(s) {
  return s.split(/[,;]/).map(x => x.trim()).filter(Boolean).map(x => {
    const y = (x.match(/\d{4}/) || [""])[0];
    const rest = x.replace(y, "").trim();
    if (/champ/i.test(rest)) return natEntry(y, "champion", 1);
    if (/blood|BR\b|round of 12|R12/i.test(rest)) return natEntry(y, "blood round", null);
    if (/NQ|qual/i.test(rest)) return natEntry(y, "qualifier", null);
    const p = rest.match(/(\d+)/);
    return natEntry(y, "placer", p ? +p[1] : null);
  }).filter(e => e.year);
}

export function fmtNatEdit(list) { return list.map(e => `${e.year} ${e.label}`).join(", "); }
