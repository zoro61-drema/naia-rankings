import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBoard, extractEvidence, parseNatList, parseOppList } from "../src/core/board-parser.js";
import { SAMPLE } from "../src/ui/samples.js";

test("reads every wrestler from a pasted rankings board", () => {
  const b = parseBoard(SAMPLE);
  assert.deepEqual(b.map(w => w.name), ["Marcus Thornfield", "Dante Okafor", "Wes Calloway", "Ben Ruiz", "Theo Vance"]);
  assert.equal(b[2].team, "Gulf Coast");
  assert.deepEqual(b[2].sources, [{ name: "NAIA - Southern States Ranking", rank: 1 }]);
});

test("pulls wins, common-opponent wins, nationals and losses out of a comment", () => {
  const cal = parseBoard(SAMPLE)[2];
  assert.deepEqual(cal.h2hWins.map(o => [o.rank, o.name]), [[12, "Ruiz"], [19, "Vance"]]);
  assert.deepEqual(cal.commonWins.map(o => o.name), ["Hartley", "Lindqvist"]);
  assert.deepEqual(cal.nationals.map(e => `${e.year} ${e.label}`), ["2026 5th"]);
  const ev = extractEvidence("Ranked #9. 18-4. lost to Calloway. 2025 NAIA AA 7th, 2024 round of 12");
  assert.equal(ev.statedRank, 9);
  assert.deepEqual(ev.losses, ["Calloway"]);
  assert.deepEqual(ev.nationals.map(e => `${e.year} ${e.label}`), ["2025 7th", "2024 Round of 12"]);
});

test("reads the short formats used in the edit form and sheets", () => {
  assert.deepEqual(parseNatList("2026 3rd; 2025 NQ, 2024 Round of 12, 2023 Champion").map(e => e.tier),
    ["placer", "qualifier", "blood round", "champion"]);
  assert.deepEqual(parseOppList("#12 Ramon (Life); #19 Valencia"), [
    { rank: 12, name: "Ramon", school: "Life" }, { rank: 19, name: "Valencia", school: "" }]);
});
