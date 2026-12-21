import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBoard } from "../src/core/board-parser.js";
import { BOARD_COLS, boardToRows, toTSV, toCSV, parseDelimited, rowsToBoard, sheetKind } from "../src/core/sheets.js";
import { SAMPLE } from "../src/ui/samples.js";
import { reset } from "./helpers.js";

test("a board survives a round trip through Google Sheets, as TSV or CSV", () => {
  reset();
  const b = parseBoard(SAMPLE);
  b[1].comment = 'Has "quotes", commas, and\na line break';
  const keep = w => JSON.stringify([w.name, w.team, w.sources, w.nationals, w.h2hWins, w.commonWins, w.losses, w.tournaments, w.records, w.statedRank, w.points]);
  for (const text of [toTSV(BOARD_COLS, boardToRows(b, "174")), toCSV(BOARD_COLS, boardToRows(b, "174"))]) {
    const rows = parseDelimited(text);
    assert.equal(sheetKind(rows), "board");
    const back = rowsToBoard(rows);
    assert.equal(back.weight, "174");
    assert.deepEqual(back.board.map(keep), b.map(keep));
  }
  assert.equal(rowsToBoard(parseDelimited(toCSV(BOARD_COLS, boardToRows(b, "174")))).board[1].comment, 'Has "quotes", commas, and\na line break');
});

test("reordering the Rank column in the sheet reorders the board", () => {
  const rows = parseDelimited(toTSV(BOARD_COLS, boardToRows(parseBoard(SAMPLE), "174")));
  rows[1][1] = "4"; rows[4][1] = "1";
  assert.equal(rowsToBoard(rows).board[0].name, "Ben Ruiz");
});
