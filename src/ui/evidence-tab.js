// The Evidence tab.
import { ctx } from "../core/ctx.js";
import { VERDICT, VERDICT_LEVEL, answerMove, ballotEvidence } from "../core/answers.js";
import { ballotMoves, leanSummary, moveQuestion, raterTrend } from "../core/ballots.js";
import { LEVEL_LABEL, buildEvidence } from "../core/evidence.js";
import { median } from "../core/util.js";
import { $, esc, fmtGap } from "./dom.js";
import { ballotHistory, ballotPrev, ballotsStore, evUnchecked, homeSettings, snapshotsFor, state, ui } from "./state.js";

export function evidenceBase() {
  const snaps = snapshotsFor(state.weight);
  const v = $("evBase").value;
  if (v === "none" || !snaps.length) return null;
  return snaps[+v] || snaps[snaps.length - 1];
}

export function renderFlags() {
  const snaps = snapshotsFor(state.weight), sel = $("evBase"), cur = sel.value;
  sel.innerHTML = `<option value="none">Nothing (skip movement checks)</option>` +
    snaps.map((s, i) => `<option value="${i}">${esc(s.label || "Untitled")}, ${new Date(s.savedAt).toLocaleDateString()}</option>`).reverse().join("");
  const latest = snaps.length ? String(snaps.length - 1) : "none";
  sel.value = ui.evBaseChoice !== null && [...sel.options].some(o => o.value === ui.evBaseChoice) ? ui.evBaseChoice : latest;

  ui.evidenceItems = state.board.length ? buildEvidence(state.board, evidenceBase()) : [];
  const bal = ballotsStore();
  if (bal && bal.weights[state.weight]) {
    ctx.board = state.board;
    const hs = homeSettings();
    ui.evidenceItems.push(...ballotEvidence(bal.weights[state.weight], bal.raters, state.board, hs.rater));
    const pv = ballotPrev();
    if (pv && pv.weights[state.weight]) for (const m of ballotMoves(pv.weights[state.weight], bal.weights[state.weight], bal.raters)) {
      const q = moveQuestion(m, pv.label);
      const a = answerMove(m, pv, state.board);
      ui.evidenceItems.push({ level: m.rater === hs.rater ? "context" : VERDICT_LEVEL[a.verdict], kind: `Moved out of step by ${m.rater}`, question: q.question,
        facts: [`Answer: ${VERDICT[a.verdict][0]}.`, ...a.lines, ...q.facts], wrestlers: [{ name: m.w.name }], conferences: [m.rater], id: "move:" + q.question, verdict: a.verdict });
    }
    const hist = ballotHistory();
    if (hist.length >= 3) {
      const trend = raterTrend(hist, hs.teams);
      for (const rt of bal.raters) {
        if (rt === hs.rater) continue;
        const ls = leanSummary(trend, rt);
        if (!ls || ls.avg < 1 || ls.lower < ls.n - 1) continue;
        ui.evidenceItems.push({ level: "worth", kind: "Season-long lean", conferences: [rt], wrestlers: [], id: "lean:" + rt,
          question: `${rt} has ranked your conference's wrestlers lower than his others in ${ls.lower} of ${ls.n} ratings (${ls.avg.toFixed(1)} spots on average, relative to the room). What is that based on?`,
          facts: [`By rating: ${trend.map((t, i) => `${t.label} ${fmtGap(ls.vals[i] ?? 0)}`).join(", ")}.`, "Measured across all weights against the other raters' median for each wrestler."] });
      }
    }
    const order = { strong: 0, worth: 1, context: 2 };
    ui.evidenceItems.sort((x, y) => order[x.level] - order[y.level]);
  }
  const strong = ui.evidenceItems.filter(x => x.level === "strong").length;
  const c = $("flagCount");
  c.textContent = strong; c.classList.toggle("hidden", !strong);
  if (!state.board.length && !ui.evidenceItems.length) { $("flagsWrap").innerHTML = '<p class="hint">Load a board or a ballot sheet first.</p>'; return; }
  if (!ui.evidenceItems.length) {
    $("flagsWrap").innerHTML = `<p class="hint">Nothing inconsistent found. Only what's in the rater comments${Object.keys(ctx.profiles).length ? " and attached FloWrestling results" : ""} can be checked; attaching results in Deep dive finds more.</p>`;
    return;
  }
  const counts = l => ui.evidenceItems.filter(x => x.level === l).length;
  let html = `<div class="ev-summary">
    <div class="stat"><div class="v">${counts("strong")}</div><div class="k">Strong evidence</div></div>
    <div class="stat"><div class="v">${counts("worth")}</div><div class="k">Worth asking</div></div>
    <div class="stat"><div class="v">${counts("context")}</div><div class="k">For context</div></div></div>`;
  for (const level of ["strong", "worth", "context"]) {
    const group = ui.evidenceItems.filter(x => x.level === level);
    if (!group.length) continue;
    html += `<div class="ev-group ${level}">${LEVEL_LABEL[level]}</div>`;
    for (const it of group) {
      const checked = !evUnchecked.has(it.id) && !(level === "context" && !evUnchecked.has("+" + it.id));
      html += `<div class="ev"><input type="checkbox" data-ev="${esc(it.id)}" ${checked ? "checked" : ""} aria-label="Include in copy">
        <div><div class="q">${it.verdict ? `<span class="chip ${VERDICT[it.verdict][1]}">${VERDICT[it.verdict][0]}</span> ` : ""}${esc(it.question)}</div>
        <div class="meta">${esc(it.kind)}. Conference rankings involved: ${esc(it.conferences.join(", "))}</div>
        <ul>${it.facts.map(f => `<li>${esc(f)}</li>`).join("")}</ul></div></div>`;
    }
  }
  $("flagsWrap").innerHTML = html;
}

export function selectedEvidence() {
  const ids = new Set([...document.querySelectorAll("[data-ev]")].filter(x => x.checked).map(x => x.dataset.ev));
  return ui.evidenceItems.filter(it => ids.has(it.id));
}
