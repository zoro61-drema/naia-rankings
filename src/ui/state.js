// What the page is showing and what's saved in this browser (boards per weight, snapshots, ballots, settings).
import { DEFAULT_HOME_TEAMS } from "../core/ballots.js";
import { $, alertMsg } from "./dom.js";
import { afterSave } from "../sync/sync.js";

// UI values that several modules read and change
export const ui = { pasting: false, lastRanking: [], evidenceItems: [], evBaseChoice: null, ballotView: null, ballotCompare: null, ballotEditing: false };



// ================================================================ UI
export const WEIGHTS = ["125", "133", "141", "149", "157", "165", "174", "184", "197", "285"];

export const STORE_KEY = "naiaRankingsHelper.v1";

export let state = { ourOrder: null, board: [], weight: "125", label: "", showComments: false, editing: null };


export function loadStore() {
  let s;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { s = null; }
  s = s || {};
  s.snapshots ||= {}; s.profiles ||= {};
  return s;
}

export function saveStore(s) {
  let prev = null;
  try { prev = JSON.parse(localStorage.getItem(STORE_KEY)); } catch {}
  if (!writeLocal(s)) return false;
  afterSave(prev, s);          // sends the change to the shared workspace, if there is one
  return true;
}

// save in this browser only (used when changes arrive from the shared workspace)
export function writeLocal(s) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); return true; }
  catch { alertMsg("Couldn't save to browser storage. Export a backup instead."); return false; }
}

// each weight class keeps its own working board
export function persistWorking() {
  const s = loadStore();
  s.boards ||= {};
  if (state.board.length || state.label) s.boards[state.weight] = { board: state.board, label: state.label, ourOrder: state.ourOrder };
  else delete s.boards[state.weight];
  s.currentWeight = state.weight;
  delete s.working;
  saveStore(s);
}

export function switchWeight(w) {
  w = String(w);
  if (w === state.weight) return;
  persistWorking();                       // save the board we're leaving
  const saved = (loadStore().boards || {})[w];
  state.weight = w;
  state.board = saved ? saved.board : [];
  state.label = saved ? saved.label || "" : "";
  state.ourOrder = saved ? saved.ourOrder || null : null;
  state.editing = null; ui.pasting = false;
  $("weight").value = w; $("snapLabel").value = state.label; $("paste").value = ""; alertMsg("");
  persistWorking();
}


export function renumber() { state.board.forEach((w, i) => w.boardRank = i + 1); }

export const evUnchecked = new Set();


// ---------------------------------------------------------------- ballots
// every ballot sheet loaded, oldest first
export function ballotHistory() {
  const s = loadStore();
  if (!s.ballotHistory && s.ballots) {                       // older single-sheet format
    s.ballotHistory = [{ ...s.ballots, label: s.ballots.label || "Rating 1" }]; delete s.ballots; saveStore(s);
  }
  return s.ballotHistory || [];
}

export function viewIndex() { const h = ballotHistory(); return ui.ballotView != null && ui.ballotView < h.length ? ui.ballotView : h.length - 1; }

export function ballotsStore() { const h = ballotHistory(); return h.length ? h[viewIndex()] : null; }

export function ballotPrev() {
  const h = ballotHistory(), v = viewIndex();
  if (ui.ballotCompare != null && ui.ballotCompare < h.length && ui.ballotCompare !== v) return h[ui.ballotCompare];
  return v > 0 ? h[v - 1] : null;
}

export function homeSettings() {
  const s = loadStore().ballotHome || {};
  const b = ballotsStore();
  const rater = s.rater && b && b.raters.includes(s.rater) ? s.rater : (b && b.raters.find(r => /cascade/i.test(r))) || (b ? b.raters[0] : "");
  return { rater, teams: s.teams || DEFAULT_HOME_TEAMS };
}


export function snapshotsFor(weight) { return (loadStore().snapshots[weight] || []); }
