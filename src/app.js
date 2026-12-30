// Wires the page together: event handlers and startup.
import { startSync } from "./sync/sync.js";
import { renderSyncBar } from "./ui/sync-bar.js";
import { ctx, DEFAULT_WEIGHTS } from "./core/ctx.js";
import { extractEvidence, parseBoard, parseNatList, parseOppList } from "./core/board-parser.js";
import { compare } from "./core/criteria.js";
import { EVIDENCE_COLS, evidenceRows, evidenceText } from "./core/evidence.js";
import { parseFloPage, parseFloProfile } from "./core/flo-parser.js";
import { profileOf } from "./core/profiles.js";
import { BOARD_COLS, MATCH_COLS, boardToRows, matchesToRows, parseDelimited, sheetKind, toCSV, toTSV } from "./core/sheets.js";
import { normName } from "./core/util.js";
import { loadBallotText, renderBallots } from "./ui/ballots-tab.js";
import { renderBoard, updatePastePanel } from "./ui/board.js";
import { renderChanges, renderSaved } from "./ui/changes.js";
import { renderCompare } from "./ui/compare-tab.js";
import { receiveFlo, renderDive, renderDiveSelector } from "./ui/dive.js";
import { $, alertMsg, copyOut, download, sheetMsg, showTab } from "./ui/dom.js";
import { renderFlags, selectedEvidence } from "./ui/evidence-tab.js";
import { renderAll } from "./ui/render.js";
import { SAMPLE, SAMPLE_PROFILES } from "./ui/samples.js";
import { importSheetText } from "./ui/sheets-tab.js";
import { STORE_KEY, WEIGHTS, ballotHistory, evUnchecked, loadStore, persistWorking, saveStore, state, switchWeight, ui, viewIndex, writeLocal } from "./ui/state.js";


$("weightStrip").addEventListener("click", e => {
  const b = e.target.closest("[data-weight]"); if (!b) return;
  switchWeight(b.dataset.weight); renderAll();
});

$("newPasteBtn").addEventListener("click", () => { ui.pasting = true; updatePastePanel(); $("paste").focus(); });

$("cancelPasteBtn").addEventListener("click", () => { ui.pasting = false; updatePastePanel(); });

$("weight").innerHTML = WEIGHTS.map(w => `<option value="${w}">${w}</option>`).join("");

$("weight").addEventListener("change", e => { switchWeight(e.target.value); renderAll(); });

$("snapLabel").addEventListener("input", e => { state.label = e.target.value; persistWorking(); });

document.body.addEventListener("click", async e => {
  const b = e.target.closest("[data-sheet]"); if (!b) return;
  const [what, how] = b.dataset.sheet.split("-");
  const header = what === "board" ? BOARD_COLS : MATCH_COLS;
  const rows = what === "board" ? boardToRows(state.board, state.weight, new Map(ui.lastRanking.map(x => [x.w.id, x.to]))) : matchesToRows(state.board, ctx.profiles);
  if (!rows.length) { sheetMsg(what === "board" ? "Load a board first." : "No FloWrestling results attached for this board yet."); return; }
  const stamp = new Date().toISOString().slice(0, 10);
  if (how === "csv") { download(`${what === "board" ? "board" : "flo-results"}-${state.weight}-${stamp}.csv`, toCSV(header, rows), "text/csv"); sheetMsg("CSV downloaded."); return; }
  try { await navigator.clipboard.writeText(toTSV(header, rows)); sheetMsg(`Copied ${rows.length} rows. Paste into cell A1 of a sheet.`); }
  catch { download(`${what}-${state.weight}-${stamp}.tsv`, toTSV(header, rows), "text/tab-separated-values"); sheetMsg("Clipboard is blocked here, so the data was downloaded as a file instead."); }
});

$("sheetImportBtn").addEventListener("click", () => { importSheetText($("sheetPaste").value); $("sheetPaste").value = ""; });

$("sheetUploadBtn").addEventListener("click", () => $("sheetFile").click());

$("sheetFile").addEventListener("change", async e => { const f = e.target.files[0]; if (f) importSheetText(await f.text()); e.target.value = ""; });


$("parseBtn").addEventListener("click", () => {
  const txt = $("paste").value;
  if (sheetKind(parseDelimited(txt)) ) { importSheetText(txt); alertMsg($("sheetMsg").textContent); ui.pasting = false; $("paste").value = ""; updatePastePanel(); return; }
  if (!txt.trim()) { alertMsg("Paste the board into the box first."); return; }
  const b = parseBoard(txt);
  if (!b.length) { alertMsg("No wrestlers found. Make sure the copied text includes the Rank column (1st, 2nd, 3rd)."); return; }
  state.board = b; state.ourOrder = null; state.editing = null; ui.pasting = false; $("paste").value = "";
  const noComment = b.filter(w => !w.comment).length;
  alertMsg(noComment ? `${noComment} wrestler${noComment > 1 ? "s have" : " has"} no rater comment.` : "");
  persistWorking(); renderAll(); showTab("board");
});

$("sampleBtn").addEventListener("click", () => {
  $("paste").value = SAMPLE; $("parseBtn").click();
  const s = loadStore();
  for (const [name, txt] of Object.entries(SAMPLE_PROFILES))
    s.profiles[normName(name)] = { name, pastedAt: Date.now(), parsed: parseFloProfile(txt), sample: true };
  saveStore(s); renderAll();
});


$("toggleComments").addEventListener("click", () => {
  state.showComments = !state.showComments;
  $("toggleComments").textContent = state.showComments ? "Hide rater comments" : "Show rater comments";
  renderBoard();
});


$("saveSnapBtn").addEventListener("click", () => {
  if (!state.board.length) return;
  const s = loadStore();
  (s.snapshots[state.weight] ||= []).push({ label: state.label || `Snapshot ${new Date().toLocaleDateString()}`, savedAt: Date.now(), board: state.board, ourOrder: ui.lastRanking.map(x => x.w.id) });
  if (saveStore(s)) { alertMsg(`Saved snapshot for ${state.weight} lbs.`); renderChanges(); renderSaved(); }
});


document.body.addEventListener("click", e => {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const i = +t.dataset.i, act = t.dataset.act, b = state.board;
  if (act === "up" || act === "down") {
    const ids = ui.lastRanking.map(x => x.w.id), k = +t.dataset.k, j = act === "up" ? k - 1 : k + 1;
    if (j < 0 || j >= ids.length) return;
    [ids[k], ids[j]] = [ids[j], ids[k]];
    state.ourOrder = ids;
  }
  else if (act === "edit") state.editing = b[i].id;
  else if (act === "cancelEdit") state.editing = null;
  else if (act === "saveEdit") {
    const w = b[i];
    w.nationals = parseNatList($("e-nat").value);
    w.h2hWins = parseOppList($("e-h2h").value);
    w.commonWins = parseOppList($("e-com").value);
    w.losses = $("e-los").value.split(",").map(x => x.trim()).filter(Boolean);
    w.tournaments = $("e-trn").value.split(",").map(x => x.trim()).filter(Boolean);
    w.edited = true; state.editing = null;
  }
  else if (act === "reparse") { Object.assign(b[i], extractEvidence(b[i].comment)); state.editing = null; }
  else if (act === "dive") { $("diveWho").value = t.dataset.id; renderDiveSelector(); renderDive(); showTab("dive"); return; }
  else if (act === "cmp") { $("cmpA").value = t.dataset.a; $("cmpB").value = t.dataset.b; renderCompare(); showTab("compare"); return; }
  else if (act === "loadSnap") {
    const snap = loadStore().snapshots[t.dataset.w][i];
    switchWeight(t.dataset.w);
    state.board = JSON.parse(JSON.stringify(snap.board)); state.label = snap.label; state.ourOrder = snap.ourOrder || null;
    $("snapLabel").value = state.label;
    persistWorking(); renderAll(); showTab("board"); return;
  }
  else if (act === "delSnap") {
    if (!confirm("Delete this snapshot?")) return;
    const s = loadStore(); s.snapshots[t.dataset.w].splice(i, 1); saveStore(s); renderSaved(); renderChanges(); return;
  }
  else return;
  persistWorking(); renderAll();
});


$("cmpA").addEventListener("change", renderCompare);

$("decayInput").addEventListener("change", e => {
  const v = Math.min(90, Math.max(0, parseFloat(e.target.value) || 0));
  const s = loadStore(); s.settings = { ...(s.settings || {}), decay: v / 100 }; saveStore(s); renderAll();
});

$("ballotLoadBtn").addEventListener("click", () => loadBallotText($("ballotPaste").value));

$("ballotUploadBtn").addEventListener("click", () => $("ballotFile").click());

$("ballotFile").addEventListener("change", async e => { const f = e.target.files[0]; if (f) loadBallotText(await f.text()); e.target.value = ""; });

$("ballotNewBtn").addEventListener("click", () => { ui.ballotEditing = true; renderBallots(); $("ballotLabel").value = `Rating ${ballotHistory().length + 1}`; });

$("ballotWrap").addEventListener("click", e => {
  if (e.target.id !== "ballotDelBtn") return;
  const h = ballotHistory(), i = viewIndex();
  if (!confirm(`Delete the ballots saved as "${h[i].label}"?`)) return;
  const s = loadStore(); s.ballotHistory = h.filter((_, j) => j !== i); saveStore(s);
  ui.ballotView = null; ui.ballotCompare = null; renderAll();
});

$("ballotWrap").addEventListener("change", e => {
  if (e.target.id === "ballotViewSel") { ui.ballotView = +e.target.value; ui.ballotCompare = null; renderAll(); return; }
  if (e.target.id === "ballotCmpSel") { ui.ballotCompare = e.target.value === "" ? null : +e.target.value; renderAll(); return; }
  if (e.target.id === "homeRater" || e.target.id === "homeTeams") {
    const s = loadStore();
    s.ballotHome = { rater: $("homeRater").value, teams: $("homeTeams").value.split(",").map(x => x.trim()).filter(Boolean) };
    saveStore(s); renderAll();
  }
});

$("tunePanel").addEventListener("change", e => {
  const k = e.target.dataset && e.target.dataset.tune; if (!k) return;
  const v = parseFloat(e.target.value);
  const s = loadStore(); s.settings ||= {};
  if (k === "threshold") s.settings.threshold = Math.min(20, Math.max(1, isNaN(v) ? 4 : v));
  else if (k === "decay") s.settings.decay = Math.min(90, Math.max(0, isNaN(v) ? 25 : v)) / 100;
  else s.settings.weights = { ...(s.settings.weights || {}), [k]: Math.min(3, Math.max(0, isNaN(v) ? DEFAULT_WEIGHTS[k] : v)) };
  saveStore(s); renderAll();
});

$("tuneReset").addEventListener("click", () => { const s = loadStore(); s.settings ||= {}; delete s.settings.weights; delete s.settings.threshold; s.settings.decay = 0.25; saveStore(s); renderAll(); });

$("resetOrderBtn").addEventListener("click", () => { state.ourOrder = null; persistWorking(); renderAll(); });

$("boardCopy").addEventListener("click", async () => {
  if (!ui.lastRanking.length) return;
  const text = `${state.weight} lb ranking (${new Date().toLocaleDateString()})\n` + ui.lastRanking.map(x => `${x.to}. ${x.w.name}, ${x.w.team}`).join("\n");
  try { await navigator.clipboard.writeText(text); alertMsg("Copied the ranking."); }
  catch { download(`ranking-${state.weight}.txt`, text, "text/plain"); }
});

$("evBase").addEventListener("change", e => { ui.evBaseChoice = e.target.value; renderFlags(); });

$("flagsWrap").addEventListener("change", e => {
  const b = e.target.closest("[data-ev]"); if (!b) return;
  const id = b.dataset.ev, it = ui.evidenceItems.find(x => x.id === id);
  if (it && it.level === "context") { b.checked ? evUnchecked.add("+" + id) : evUnchecked.delete("+" + id); }
  else { b.checked ? evUnchecked.delete(id) : evUnchecked.add(id); }
});

$("evCopyText").addEventListener("click", async () => {
  const items = selectedEvidence();
  if (!items.length) { $("evMsg").textContent = "Check at least one item first."; return; }
  if (await copyOut(evidenceText(items, state.weight, new Date().toLocaleDateString()), `evidence-${state.weight}.txt`, "evMsg"))
    $("evMsg").textContent = `Copied ${items.length} question${items.length > 1 ? "s" : ""}. Paste into an email or doc.`;
});

$("evCopySheet").addEventListener("click", async () => {
  const items = selectedEvidence();
  if (!items.length) { $("evMsg").textContent = "Check at least one item first."; return; }
  if (await copyOut(toTSV(EVIDENCE_COLS, evidenceRows(items, state.weight)), `evidence-${state.weight}.tsv`, "evMsg"))
    $("evMsg").textContent = `Copied ${items.length} rows. Paste into cell A1 of a sheet.`;
});

$("diveWho").addEventListener("change", () => { renderDiveSelector(); renderDive(); $("diveMsg").textContent = ""; });

$("diveParseBtn").addEventListener("click", () => {
  const w = state.board.find(x => x.id === $("diveWho").value);
  if (!w) { $("diveMsg").textContent = "Pick a wrestler first."; return; }
  const parsed = parseFloPage($("divePaste").value).parsed;
  if (!parsed.matches.length) { $("diveMsg").textContent = "Couldn't find any match rows. Copy from the \"Results\" heading down through the matches."; return; }
  const s = loadStore();
  s.profiles[normName(w.name)] = { name: w.name, pastedAt: Date.now(), parsed };
  if (saveStore(s)) {
    $("divePaste").value = "";
    $("diveMsg").textContent = `Attached ${parsed.matches.length} matches from ${parsed.events.length} events${parsed.unparsed.length ? `; ${parsed.unparsed.length} lines couldn't be read` : ""}.`;
    renderAll();
  }
});

$("diveClearBtn").addEventListener("click", () => {
  const w = state.board.find(x => x.id === $("diveWho").value);
  if (!w || !profileOf(w)) return;
  const s = loadStore(); delete s.profiles[normName(w.name)]; saveStore(s);
  $("diveMsg").textContent = "Removed."; renderAll();
});

$("cmpB").addEventListener("change", renderCompare);

$("changesBase").addEventListener("change", renderChanges);

$("tabs").addEventListener("click", e => { const t = e.target.closest(".tab"); if (t) showTab(t.dataset.tab); });


$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(loadStore(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `naia-rankings-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); URL.revokeObjectURL(a.href);
});

$("importBtn").addEventListener("click", () => $("importFile").click());

$("importFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || typeof data.snapshots !== "object") throw new Error("bad file");
    data.profiles ||= {};
    if (data.settings) { const s0 = loadStore(); s0.settings = data.settings; saveStore(s0); }
    const incoming = data.ballotHistory || (data.ballots ? [{ ...data.ballots, label: data.ballots.label || "Rating 1" }] : []);
    if (incoming.length) {
      ballotHistory();
      const s2 = loadStore(); const have = new Set((s2.ballotHistory || []).map(h => h.importedAt));
      s2.ballotHistory = [...(s2.ballotHistory || []), ...incoming.filter(h => !have.has(h.importedAt))].sort((a, b) => a.importedAt - b.importedAt);
      s2.ballotHome = s2.ballotHome || data.ballotHome; saveStore(s2);
    }
    if (data.boards) { const s1 = loadStore(); s1.boards ||= {}; for (const [wt, bd] of Object.entries(data.boards)) if (!s1.boards[wt]) s1.boards[wt] = bd; saveStore(s1); }
    const s = loadStore();
    for (const [wt, list] of Object.entries(data.snapshots)) {
      const existing = new Set((s.snapshots[wt] ||= []).map(x => x.savedAt));
      for (const snap of list) if (!existing.has(snap.savedAt)) s.snapshots[wt].push(snap);
      s.snapshots[wt].sort((a, b) => a.savedAt - b.savedAt);
    }
    for (const [k, v] of Object.entries(data.profiles || {}))
      if (!s.profiles[k] || s.profiles[k].pastedAt < v.pastedAt) s.profiles[k] = v;
    saveStore(s); alertMsg("Backup imported."); renderAll();
  } catch { alertMsg("That file isn't a valid backup."); }
  e.target.value = "";
});

window.addEventListener("hashchange", receiveFlo);

document.body.addEventListener("click", async e => {
  if (e.target.id !== "copyCaptureBtn") return;
  const lc = loadStore().lastCapture; if (!lc) return;
  const text = `Rankings Helper capture\nURL: ${lc.url}\nRead: ${lc.matches} matches, ${lc.hidden} hidden\n\n${lc.text}`;
  try { await navigator.clipboard.writeText(text); $("copyCaptureMsg").textContent = "Copied. Paste it into a message to send it."; }
  catch { download("flo-capture.txt", text, "text/plain"); }
});

// another tab of the app saved something (e.g. a capture landed there): refresh what's shown here
// another tab, or another coach through the shared workspace, saved something: show it here
function refreshFromStore() {
  const cur = (loadStore().boards || {})[state.weight];
  if (!state.editing) {
    state.board = cur ? cur.board : [];
    state.label = cur ? cur.label || "" : "";
    state.ourOrder = cur ? cur.ourOrder || null : null;
    $("snapLabel").value = state.label;
  }
  renderAll();
}
window.addEventListener("storage", e => { if (e.key === STORE_KEY) refreshFromStore(); });

window.name = "rankingsHelper";   // lets the bookmark reuse this tab

// restore last working board
(function init() {
  const s = loadStore();
  if (s.working && s.working.board && !s.boards) {          // older single-board format
    s.boards = { [s.working.weight || "125"]: { board: s.working.board, label: s.working.label || "" } };
    s.currentWeight = s.working.weight || "125"; delete s.working; saveStore(s);
  }
  state.weight = s.currentWeight || "125";
  const cur = (s.boards || {})[state.weight];
  if (cur) { state.board = cur.board; state.label = cur.label || ""; state.ourOrder = cur.ourOrder || null; }
  $("weight").value = state.weight; $("snapLabel").value = state.label;
  renderAll();
  receiveFlo();
  startSync({
    getStore: loadStore, setStore: writeLocal, onRemote: refreshFromStore, onStatus: renderSyncBar,
    confirmUpload: () => confirm("The shared workspace is empty. Upload the boards, ballots and FloWrestling results saved in this browser so everyone can see them?"),
  });
})();
