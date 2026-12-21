import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFloProfile, parseFloPage, profileSummary } from "../src/core/flo-parser.js";
import { fixture, reset } from "./helpers.js";

test("reads the same results from every way a copy can come out", () => {
  for (const f of ["flo-cells.txt", "flo-markdown.txt", "flo-tabs.txt"]) {
    const p = parseFloProfile(fixture(f));
    assert.deepEqual(p.matches.map(m => [m.result, m.opponent, m.winType, m.score, m.round, m.weight]), [
      ["W", "Ben Ruiz", "DEC", "5-3", "Final", "174"],
      ["W", "Cole Hartley", "MD", "12-3", "Semifinal", "174"]], f);
    assert.equal(p.events[0].name, "Harbor Open", f);
  }
});

test("a profile page: name, Flo's own totals, and paywall placeholders ignored", () => {
  const r = parseFloPage(fixture("flo-home.txt"), "https://www.flowrestling.org/people/x");
  assert.equal(r.name, "Wes Calloway");
  assert.equal(r.team, "Gulf Coast");
  assert.deepEqual(r.stats.season, { w: 9, l: 1 });
  assert.equal(r.stats.bonusPct, "60");
  assert.equal(r.parsed.matches.length, 2);
  assert.equal(r.parsed.hidden, 2);
  assert.ok(r.paywalled);
});

test("the full Results tab: dates get the right year and nationals finishes are read", () => {
  reset();
  const r = parseFloPage(fixture("flo-results-tab.txt"));
  assert.equal(r.name, "Theo Vance");
  assert.equal(r.parsed.matches.length, 5);
  const byOpp = Object.fromEntries(r.parsed.matches.map(m => [m.opponent, m]));
  assert.equal(byOpp["D. Okafor"].date, "Dec 6, 2026");
  assert.equal(byOpp["A. Rivera"].date, "Mar 7, 2026");
  assert.equal(byOpp["J. Doe"].winType, "MFF");
  const nats = profileSummary(r.parsed).events.find(e => e.nationals);
  assert.equal(nats.finish, 7);
});
