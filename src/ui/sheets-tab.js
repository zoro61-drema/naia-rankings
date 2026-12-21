// The Sheets & backup tab.
import { ctx } from "../core/ctx.js";
import { matchesToRows, parseDelimited, rowsToBoard, rowsToProfiles, sheetKind } from "../core/sheets.js";
import { $, sheetMsg } from "./dom.js";
import { renderAll } from "./render.js";
import { WEIGHTS, loadStore, persistWorking, saveStore, state, switchWeight } from "./state.js";

export function renderSheetInfo() {
  const n = matchesToRows(state.board, ctx.profiles).length;
  $("sheetBoardInfo").textContent = state.board.length ? `${state.weight} lb, ${state.board.length} wrestlers` : "nothing loaded yet";
  $("sheetMatchInfo").textContent = n ? `${n} matches for wrestlers on this board` : "none attached for this board";
}

export function importSheetText(text) {
  const rows = parseDelimited(text);
  const kind = sheetKind(rows);
  if (kind === "board") {
    const { weight, board } = rowsToBoard(rows);
    if (!board.length) return sheetMsg("The sheet has a header row but no wrestlers.");
    if (WEIGHTS.includes(String(weight))) switchWeight(weight);
    state.board = board; state.ourOrder = null; state.editing = null;
    persistWorking(); renderAll();
    return sheetMsg(`Loaded ${board.length} wrestlers at ${state.weight} lb from the sheet.`);
  }
  if (kind === "matches") {
    const profiles = rowsToProfiles(rows);
    const s = loadStore(); Object.assign(s.profiles, profiles); saveStore(s); renderAll();
    const n = Object.values(profiles).reduce((a, p) => a + p.parsed.matches.length, 0);
    return sheetMsg(`Loaded ${n} matches for ${Object.keys(profiles).length} wrestlers.`);
  }
  sheetMsg("That doesn't look like a sheet from this app. The first row should be the header row, starting with Weight or Wrestler.");
}
