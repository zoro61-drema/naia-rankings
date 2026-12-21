import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBoard } from "../src/core/board-parser.js";
import { suggestOrder, judgePair } from "../src/core/ranking.js";
import { resumeParts } from "../src/core/resume.js";
import { ctx } from "../src/core/ctx.js";
import { SAMPLE } from "../src/ui/samples.js";
import { fixture, reset, attach } from "./helpers.js";

const order = list => list.map(x => x.w.name.split(" ")[1]);

test("with no results to change it, the room's order stands", () => {
  reset();
  const b = parseBoard(SAMPLE);
  b.forEach(w => { w.h2hWins = []; w.commonWins = []; w.losses = []; w.nationals = []; w.records = []; w.tournaments = []; });
  assert.deepEqual(order(suggestOrder(b)), ["Thornfield", "Okafor", "Calloway", "Ruiz", "Vance"]);
});

test("a head-to-head win moves a wrestler ahead, and he never jumps someone who beat him", () => {
  reset();
  const b = parseBoard(SAMPLE);
  const s = suggestOrder(b);
  const pos = n => order(s).indexOf(n);
  assert.ok(pos("Ruiz") < pos("Okafor"), "Ruiz beat Okafor");
  assert.ok(pos("Calloway") < pos("Ruiz"), "Calloway beat Ruiz");
  assert.ok(pos("Calloway") < pos("Vance"), "Calloway beat Vance");
});

test("FloWrestling results feed the score: nationals finish, wins over ranked wrestlers, record", () => {
  reset();
  const b = parseBoard(SAMPLE);
  ctx.board = b;
  attach("Theo Vance", fixture("flo-results-tab.txt"));
  const p = resumeParts(b[4]);
  assert.ok(p.nat.items.some(i => /7th place at 2026 nationals/.test(i.text)), "7th from Flo");
  assert.ok(p.sig.items.some(i => /Beat #2 Dante Okafor, DEC 3-2/.test(i.text)), "Flo win over Okafor");
  assert.ok(p.wl.items.length === 1);
});

test("a gap only counts double when one side has no FloWrestling results", () => {
  reset();
  const b = parseBoard(SAMPLE);
  ctx.board = b;
  attach("Dante Okafor", "Results\nValley Open\tNov 8, 2026\t2-0 Record\nW\tWes Calloway\tGULF\tDEC\t4-2\tFinal\t174\nW\tJo Lee\tX\tMD\t11-2\tRound 1\t174");
  const j = judgePair(b[0], b[1]);
  assert.notEqual(j.kind, "resume", "Okafor has Flo results, Thornfield doesn't, so the gap must be bigger");
});

test("head-to-head loops settle instead of cycling", () => {
  reset();
  const b = parseBoard(SAMPLE);
  b[0].h2hWins = [{ rank: 2, name: "Okafor", school: "" }];
  b[1].h2hWins = [{ rank: 3, name: "Calloway", school: "" }];
  b[2].h2hWins = [{ rank: 1, name: "Thornfield", school: "" }];
  assert.equal(suggestOrder(b).length, 5);
});

test("every wrestler gets a plain-English explanation", () => {
  reset();
  const s = suggestOrder(parseBoard(SAMPLE));
  for (const x of s) assert.match(x.story, /^We have .+ at #\d+/);
  const ruiz = s.find(x => x.w.name === "Ben Ruiz");
  assert.match(ruiz.story, /because he beat him head-to-head/);
});
