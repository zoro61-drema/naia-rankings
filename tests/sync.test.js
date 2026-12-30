import { test } from "node:test";
import assert from "node:assert/strict";
import { storeToDocs, docsToStore, diffDocs, mergeOnConnect } from "../src/sync/docs.js";
import { parseBoard } from "../src/core/board-parser.js";
import { SAMPLE } from "../src/ui/samples.js";

const store = () => ({
  boards: { "174": { board: parseBoard(SAMPLE), label: "Rating 3", ourOrder: null } },
  snapshots: { "174": [{ label: "Rating 2", savedAt: 1, board: [] }, { label: "Rating 3", savedAt: 2, board: [] }] },
  profiles: { "wes calloway": { name: "Wes Calloway", parsed: { matches: [], events: [] } } },
  ballotHistory: [{ label: "Rating 1", importedAt: 10, raters: ["A"], weights: {} }],
  settings: { decay: 0.25, weights: { sig: 1.5 } },
  ballotHome: { rater: "Cascade", teams: ["Harbor State"] },
  currentWeight: "174", lastCapture: { name: "Wes Calloway" },
});

test("everything shared survives the trip through documents; personal things stay local", () => {
  const s = store();
  const docs = storeToDocs(s);
  assert.ok(docs.has("board:174") && docs.has("snapshot:174:2") && docs.has("profile:wes calloway") && docs.has("ballot:10") && docs.has("settings"));
  assert.ok(![...docs.keys()].some(k => /currentWeight|lastCapture/.test(k)), "personal keys aren't shared");
  const back = docsToStore(docs, { currentWeight: "285", lastCapture: null });
  assert.deepEqual(back.boards, s.boards);
  assert.deepEqual(back.snapshots, s.snapshots);
  assert.deepEqual(back.profiles, s.profiles);
  assert.deepEqual(back.ballotHistory, s.ballotHistory);
  assert.deepEqual(back.settings, s.settings);
  assert.equal(back.currentWeight, "285", "this browser's weight tab, not the other coach's");
});

test("only what changed is sent", () => {
  const a = store(), b = store();
  b.profiles["theo vance"] = { name: "Theo Vance", parsed: { matches: [], events: [] } };
  b.snapshots["174"].pop();
  const { set, del } = diffDocs(storeToDocs(a), storeToDocs(b));
  assert.deepEqual(set.map(x => x[0]), ["profile:theo vance"]);
  assert.deepEqual(del, ["snapshot:174:2"]);
});

test("on connecting, the shared copy wins except for changes made here while signed out", () => {
  const remote = new Map([["board:174", "remote"], ["profile:a", "remote-a"], ["profile:old", "x"]]);
  const local = new Map([["board:174", "local"], ["profile:a", "local-a"], ["profile:new", "captured offline"]]);
  const { merged, set, del } = mergeOnConnect(remote, local, new Set(["profile:new", "profile:old"]));
  assert.equal(merged.get("board:174"), "remote");
  assert.equal(merged.get("profile:a"), "remote-a");
  assert.equal(merged.get("profile:new"), "captured offline");
  assert.ok(!merged.has("profile:old"), "deleted here while signed out");
  assert.deepEqual(set.map(x => x[0]), ["profile:new"]);
  assert.deepEqual(del, ["profile:old"]);
});
