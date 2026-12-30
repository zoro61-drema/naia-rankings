// Redraws every tab from the current state.
import { ctx, DEFAULT_WEIGHTS, resetResumeCache } from "../core/ctx.js";
import { lastNationalsYear, yearWeight } from "../core/recency.js";
import { renderBallots } from "./ballots-tab.js";
import { renderBoard, renderWeightStrip, updatePastePanel } from "./board.js";
import { renderChanges, renderSaved } from "./changes.js";
import { renderCompare, renderCompareSelectors } from "./compare-tab.js";
import { renderDive, renderDiveSelector } from "./dive.js";
import { $ } from "./dom.js";
import { renderFlags } from "./evidence-tab.js";
import { renderPairs } from "./pairs.js";
import { renderSheetInfo } from "./sheets-tab.js";
import { ballotsStore, loadStore, state } from "./state.js";


export function renderAll() {
  ctx.board = state.board;
  renderWeightStrip(); updatePastePanel();
  const st = loadStore();
  ctx.profiles = st.profiles;
  ctx.settings.decay = st.settings && typeof st.settings.decay === "number" ? st.settings.decay : 0.25;
  ctx.weights = { ...DEFAULT_WEIGHTS, ...((st.settings && st.settings.weights) || {}) };
  ctx.threshold = st.settings && typeof st.settings.threshold === "number" ? st.settings.threshold : 5;
  { const bl = (st.ballotHistory || []).length ? ballotsStore() : null; ctx.ballot = (bl && bl.weights[state.weight]) || []; }
  resetResumeCache();
  document.querySelectorAll("[data-tune]").forEach(inp => {
    const k = inp.dataset.tune;
    inp.value = k === "threshold" ? ctx.threshold : k === "decay" ? Math.round(ctx.settings.decay * 100) : ctx.weights[k];
  });
  $("decayInput").value = Math.round(ctx.settings.decay * 100);
  const ly = lastNationalsYear(), w1 = Math.round(yearWeight(ly - 1) * 100), w2 = Math.round(yearWeight(ly - 2) * 100);
  $("decayHint").textContent = `${ly} nationals counts fully, ${ly - 1} counts ${w1}%, ${ly - 2} counts ${w2}%.`;
  renderDiveSelector(); renderDive();
  renderSheetInfo(); renderBallots();
  renderBoard(); renderFlags(); renderPairs(); renderCompareSelectors(); renderCompare(); renderChanges(); renderSaved();
  $("boardMeta").textContent = "";
}
