import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBoard } from "../src/core/board-parser.js";
import { buildEvidence, evidenceText } from "../src/core/evidence.js";
import { SAMPLE } from "../src/ui/samples.js";
import { reset } from "./helpers.js";

test("a head-to-head result that contradicts the room's order becomes a question", () => {
  reset();
  const items = buildEvidence(parseBoard(SAMPLE), null);
  const q = items.find(i => /Why is #2 Dante Okafor ranked ahead of #4 Ben Ruiz/.test(i.question));
  assert.ok(q, "Ruiz beat Okafor but is ranked below him");
  assert.match(evidenceText([q], "174", "12/21/2026"), /1\. Why is #2 Dante Okafor/);
});
