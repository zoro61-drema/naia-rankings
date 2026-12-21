import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBallotSheet, raterStats, ballotOutliers, ballotMoves, raterAgreement } from "../src/core/ballots.js";
import { fixture } from "./helpers.js";

const HOME = ["Harbor State", "Pine Ridge"];

test("reads every rater's ballot for every weight", () => {
  const b = parseBallotSheet(fixture("ballots-1.tsv"));
  assert.equal(b.raters.length, 9);
  assert.deepEqual(Object.keys(b.weights), ["174", "285"]);
  assert.equal(b.weights["174"].length, 26);
});

test("finds the planted outlier vote", () => {
  const b = parseBallotSheet(fixture("ballots-1.tsv"));
  const o = ballotOutliers(b.weights["174"], b.raters);
  assert.ok(o.some(x => x.rater === "Lakes" && x.rank === 18 && x.w.pub === 4));
});

test("measures a rater who is tougher on one conference's wrestlers", () => {
  const b = parseBallotSheet(fixture("ballots-1.tsv"));
  const heart = raterStats(b, HOME).find(s => s.rater === "Heart");
  const others = raterStats(b, HOME).filter(s => s.rater !== "Heart");
  assert.ok(heart.homeRelative > 1.5, `Heart lean ${heart.homeRelative}`);
  assert.ok(others.every(s => s.homeRelative < 1), "nobody else leans");
  assert.equal(raterAgreement(b).length, 36);
});

test("flags a rater moving someone out of step with the room between ratings", () => {
  const b1 = parseBallotSheet(fixture("ballots-1.tsv")), b2 = parseBallotSheet(fixture("ballots-2.tsv"));
  const m = ballotMoves(b1.weights["174"], b2.weights["174"], b2.raters);
  assert.ok(m.some(x => x.rater === "Lakes" && x.after === 15 && x.w.pub === 2));
  assert.ok(m.every(x => x.rater === "Lakes"), "only the planted move");
});
