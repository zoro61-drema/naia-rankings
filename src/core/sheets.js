// Google Sheets round trip: export to TSV/CSV and read edited sheets back in.
import { blankWrestler, fmtNatEdit, fmtOppsEdit, parseNatList, parseOppList } from "./board-parser.js";
import { normName } from "./util.js";


// ================================================= Google Sheets round trip
export const BOARD_COLS = ["Weight", "Rank", "Wrestler", "Team", "Conference", "Conf rank", "Previous rank", "Nationals",
  "Wins over ranked", "Common-opp wins", "Losses", "Tournaments", "Records", "Stated rank", "Comment", "Points", "Our rank"];

export const MATCH_COLS = ["Wrestler", "Event", "Date", "Result", "Opponent", "Opp team", "Win type", "Score", "Round", "Weight"];


export function boardToRows(board, weight, ours) {
  return board.map(w => [
    weight, w.boardRank, w.name, w.team,
    w.sources.map(x => x.name).join("; "), w.sources.map(x => x.rank).join("; "),
    w.previousRank || "", fmtNatEdit(w.nationals).replace(/, /g, "; "),
    fmtOppsEdit(w.h2hWins).replace(/, /g, "; "), fmtOppsEdit(w.commonWins).replace(/, /g, "; "),
    w.losses.join("; "), w.tournaments.join("; "), w.records.join("; "),
    w.statedRank ?? "", w.comment, w.points, ours && ours.get(w.id) || "",
  ]);
}


export function matchesToRows(board, profiles) {
  const rows = [];
  for (const w of board) {
    const p = profiles[normName(w.name)];
    if (!p) continue;
    for (const m of p.parsed.matches) rows.push([w.name, m.event, m.date, m.result, m.opponent, m.oppTeam, m.winType, m.score, m.round, m.weight]);
  }
  return rows;
}


export function cleanCell(v) { return String(v ?? "").replace(/[\t\r\n]+/g, " ").trim(); }

export function toTSV(header, rows) { return [header, ...rows].map(r => r.map(cleanCell).join("\t")).join("\n"); }

export function toCSV(header, rows) {
  const q = v => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [header, ...rows].map(r => r.map(q).join(",")).join("\r\n");
}


// Reads TSV (pasted from Sheets) or CSV (downloaded from Sheets), quotes included.
export function parseDelimited(text) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const delim = first.includes("\t") ? "\t" : ",";
  const rows = []; let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"' && cell === "") inQ = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ""));
}


export function sheetKind(rows) {
  if (!rows.length) return null;
  const h = rows[0].map(x => x.trim().toLowerCase());
  if (h[0] === "weight" && h.includes("wrestler") && h.includes("rank")) return "board";
  if (h[0] === "wrestler" && h.includes("win type") && h.includes("opponent")) return "matches";
  return null;
}


export function rowsToBoard(rows) {
  const h = rows[0].map(x => x.trim().toLowerCase());
  const col = name => h.indexOf(name.toLowerCase());
  const get = (r, name) => { const i = col(name); return i < 0 ? "" : String(r[i] ?? "").trim(); };
  const split = v => v.split(";").map(x => x.trim()).filter(Boolean);
  const weight = get(rows[1] || [], "Weight");
  const board = rows.slice(1).filter(r => get(r, "Wrestler")).map(r => {
    const w = blankWrestler();
    w.name = get(r, "Wrestler"); w.team = get(r, "Team");
    w.order = parseInt(get(r, "Rank"), 10) || 0;
    const confs = split(get(r, "Conference")), cranks = split(get(r, "Conf rank"));
    w.sources = confs.map((n, i) => ({ name: n, rank: parseInt(cranks[i], 10) || null }));
    w.previousRank = get(r, "Previous rank");
    w.nationals = parseNatList(get(r, "Nationals"));
    w.h2hWins = parseOppList(get(r, "Wins over ranked"));
    w.commonWins = parseOppList(get(r, "Common-opp wins"));
    w.losses = split(get(r, "Losses"));
    w.tournaments = split(get(r, "Tournaments"));
    w.records = split(get(r, "Records"));
    const sr = parseInt(get(r, "Stated rank"), 10); w.statedRank = isNaN(sr) ? null : sr;
    w.comment = get(r, "Comment");
    w.points = parseFloat(get(r, "Points")) || 0;
    return w;
  });
  board.sort((a, b) => (a.order || 999) - (b.order || 999));
  board.forEach((w, i) => { if (!w.order) w.order = i + 1; w.boardRank = i + 1; w.id = i + "-" + w.name; });
  return { weight, board };
}


export function rowsToProfiles(rows) {
  const h = rows[0].map(x => x.trim().toLowerCase());
  const get = (r, name) => { const i = h.indexOf(name.toLowerCase()); return i < 0 ? "" : String(r[i] ?? "").trim(); };
  const out = {};
  for (const r of rows.slice(1)) {
    const name = get(r, "Wrestler"); if (!name) continue;
    const key = normName(name);
    const p = out[key] ||= { name, pastedAt: Date.now(), parsed: { events: [], matches: [], unparsed: [] }, fromSheet: true };
    const m = { result: get(r, "Result").toUpperCase().startsWith("W") ? "W" : "L", opponent: get(r, "Opponent"), oppTeam: get(r, "Opp team"),
      winType: get(r, "Win type").toUpperCase(), score: get(r, "Score"), round: get(r, "Round"), weight: get(r, "Weight"),
      event: get(r, "Event") || "(no event)", date: get(r, "Date") };
    p.parsed.matches.push(m);
    let ev = p.parsed.events.find(e => e.name === m.event && e.date === m.date);
    if (!ev) { ev = { name: m.event, date: m.date, record: "0-0", w: 0, l: 0 }; p.parsed.events.push(ev); }
    m.result === "W" ? ev.w++ : ev.l++;
    ev.record = `${ev.w}-${ev.l}`;
  }
  return out;
}
