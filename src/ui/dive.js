// The Deep dive tab, the FloWrestling bookmark, and receiving captures from it.
import { NON_CONTEST, fmtMatch, parseFloPage, profileSummary } from "../core/flo-parser.js";
import { profileMatchesVs, profileOf, verifyComment } from "../core/profiles.js";
import { normName, ordinal } from "../core/util.js";
import { $, alertMsg, esc, floSearchUrl, showTab } from "./dom.js";
import { renderAll } from "./render.js";
import { loadStore, saveStore, state } from "./state.js";


export function renderDiveSelector() {
  const sel = $("diveWho"), cur = sel.value;
  sel.innerHTML = state.board.map(w => `<option value="${esc(w.id)}">#${w.boardRank} ${esc(w.name)}${profileOf(w) ? " ✓" : ""}</option>`).join("");
  if (state.board.some(w => w.id === cur)) sel.value = cur;
  const w = state.board.find(x => x.id === sel.value);
  $("floLink").href = w ? floSearchUrl(w.name) : "#";
  $("floLink").classList.toggle("hidden", !w);
}


export const WT_NAMES = { F: "Fall", FALL: "Fall", TF: "Tech fall", MD: "Major", DEC: "Decision", SV: "Sudden victory", "SV-1": "Sudden victory", "SV-2": "Sudden victory",
  TB: "Tiebreaker", "TB-1": "Tiebreaker", "TB-2": "Tiebreaker", UTB: "Ultimate TB", FF: "Forfeit", MFF: "Medical forfeit", DFF: "Forfeit", INJ: "Injury default", FOR: "Forfeit", DQ: "DQ", NC: "No contest" };


export function appUrl() { return location.href.split("#")[0]; }

export function bookmarkletHref() {
  const code = `(()=>{if(!/flowrestling\\.org$/.test(location.hostname)){alert("Open a wrestler's FloWrestling profile first, then click this bookmark.");return}`
    + `let t=document.body.innerText;const i=t.indexOf("\\nTeammates");if(i>0)t=t.slice(0,i);t=t.slice(0,120000);`
    + `window.open(${JSON.stringify(appUrl())}+"#flo="+encodeURIComponent(JSON.stringify({v:1,u:location.href,t:t})),"rankingsHelper")})()`;
  return "javascript:" + encodeURIComponent(code);
}

export function renderCaptureQueue() {
  $("bookmarkletLink").href = bookmarkletHref();
  const lc = loadStore().lastCapture;
  $("lastCapture").innerHTML = lc ? `Last capture: <b>${esc(lc.name || "unknown page")}</b>, ${lc.matches} match${lc.matches === 1 ? "" : "es"} read${lc.hidden ? `, ${lc.hidden} hidden by the paywall` : ""}, ${new Date(lc.at).toLocaleString()}.
    <button class="small secondary" id="copyCaptureBtn" type="button" style="margin-left:6px">Copy what was captured</button>
    <span id="copyCaptureMsg"></span>` : "";
  const q = $("captureQueue");
  if (!state.board.length) { q.innerHTML = '<p class="hint">Load a board to get a checklist of wrestlers to capture.</p>'; return; }
  const missing = state.board.filter(w => !profileOf(w));
  const done = state.board.length - missing.length;
  q.innerHTML = `<b>${esc(state.weight)} lb: ${done} of ${state.board.length} captured</b>` + (missing.length
    ? `<ul>${missing.map(w => `<li><span>#${w.boardRank} ${esc(w.name)} <span class="team">${esc(w.team)}</span></span>
        <a href="${esc(floSearchUrl(w.name))}" target="_blank" rel="noopener">Find on Flo ↗</a></li>`).join("")}</ul>`
    : '<p class="hint" style="margin-top:6px">Everyone on this board has results attached.</p>');
}


export function renderDive() {
  renderCaptureQueue();
  const wrap = $("diveWrap");
  if (!state.board.length) { wrap.innerHTML = '<p class="hint">Parse a board first, then pick a wrestler.</p>'; return; }
  const w = state.board.find(x => x.id === $("diveWho").value);
  if (!w) { wrap.innerHTML = ""; return; }
  const p = profileOf(w);
  if (!p) { wrap.innerHTML = `<p class="hint">No FloWrestling results attached for ${esc(w.name)} yet.</p>`; return; }
  const s = profileSummary(p.parsed);
  const fsSeason = p.parsed.stats && p.parsed.stats.season;
  const pct = n => Math.round(n * 100) + "%";
  let html = `<div class="stats">
    <div class="stat"><div class="v">${fsSeason ? `${fsSeason.w}-${fsSeason.l}` : `${s.season.w}-${s.season.l}`}</div><div class="k">This season (${esc(s.season.label)})${fsSeason ? ", from Flo" : ""}</div></div>
    <div class="stat"><div class="v">${s.w}-${s.l}</div><div class="k">In the captured results</div></div>
    <div class="stat"><div class="v">${s.contestedW}-${s.contestedL}</div><div class="k">Contested matches</div></div>
    <div class="stat"><div class="v">${p.parsed.stats && p.parsed.stats.bonusPct ? esc(p.parsed.stats.bonusPct) + "%" : pct(s.bonusRate)}</div><div class="k">Wins with bonus points${p.parsed.stats && p.parsed.stats.bonusPct ? " this season, from Flo" : ` (${s.bonus})`}</div></div>
    <div class="stat"><div class="v">${esc(s.weights.join(", ") || "-")}</div><div class="k">Weight</div></div></div>
    <p class="hint">Results attached ${new Date(p.pastedAt).toLocaleDateString()}${p.url ? ` from <a href="${esc(p.url)}" target="_blank" rel="noopener">his Flo profile</a>` : ""}.</p>`;
  const fs = p.parsed.stats;
  if (fs && (fs.season || fs.overall)) html += `<p class="hint">Flo's own totals: ${fs.season ? `${esc(fs.seasonLabel || "this season")} ${fs.season.w}-${fs.season.l}` : ""}${fs.overall ? `, career ${fs.overall.w}-${fs.overall.l}` : ""}${fs.bonusPct ? `, ${esc(fs.bonusPct)}% bonus wins this season` : ""}. The season record uses these totals.</p>`;
  if (p.paywalled) html += `<div class="flag warn">Only some of his results were visible when this was captured; FloWrestling shows the full list to signed-in subscribers. Capture again while signed in to get every match.</div>`;
  html += `<div>${Object.entries(s.byType).map(([t, n]) => `<span class="chip">${esc(WT_NAMES[t] || t)}: ${n}</span>`).join("")}</div>`;

  // vs the board
  const vsBoard = state.board.filter(o => o !== w).flatMap(o => profileMatchesVs(w, o).map(x => ({ o, x })));
  html += `<h3>Against wrestlers on this board</h3>` + (vsBoard.length ? vsBoard.map(({ o, x }) =>
    `<div class="line"><span class="chip ${x.result === "W" ? "good" : "bad"}">${esc(fmtMatch(x))}</span> vs #${o.boardRank} ${esc(o.name)} <span class="muted">${esc(x.round)}, ${esc(x.event)}</span></div>`).join("")
    : '<p class="hint">No matches against anyone on the current board.</p>');

  // rater comment check
  const checks = verifyComment(w);
  if (checks.length) {
    html += `<h3>Rater's comment vs. results</h3>` + checks.map(c => {
      if (c.kind === "common") return `<div class="line"><span class="chip">not checked</span> ${esc(c.claim)} <span class="hint">(common-opponent claims need the other wrestler's results)</span></div>`;
      if (c.found) return `<div class="line"><span class="chip good">confirmed</span> ${esc(c.claim)}: ${esc(fmtMatch(c.found))}, ${esc(c.found.event)}</div>`;
      if (c.contradicts) return `<div class="line"><span class="chip bad">contradicted</span> ${esc(c.claim)}: results show ${esc(fmtMatch(c.contradicts))}, ${esc(c.contradicts.event)}</div>`;
      return `<div class="line"><span class="chip warn">not found</span> ${esc(c.claim)} <span class="hint">(maybe outside the seasons pasted)</span></div>`;
    }).join("");
  }

  // events
  html += `<h3>Events</h3><table><thead><tr><th>Event</th><th>Date</th><th>Record</th><th>Finish</th><th>Matches</th></tr></thead><tbody>`;
  for (const e of s.events) {
    html += `<tr><td>${esc(e.name)}${e.nationals ? ' <span class="chip gold">Nationals</span>' : ""}</td><td>${esc(e.date)}</td><td>${esc(e.record)}</td>
      <td>${e.finish ? esc(ordinal(e.finish)) : '<span class="none">-</span>'}</td>
      <td>${e.matches.map(x => `<div><span class="chip ${x.result === "W" ? "good" : "bad"}">${esc(fmtMatch(x))}</span> ${esc(x.opponent)} <span class="team">${esc(x.oppTeam)}, ${esc(x.round)}</span></div>`).join("")}</td></tr>`;
  }
  html += "</tbody></table>";

  // losses
  html += `<h3>Losses</h3>` + (s.losses.length ? s.losses.map(x =>
    `<div><span class="chip ${NON_CONTEST.has(x.winType) ? "warn" : "bad"}">${esc(fmtMatch(x))}</span> ${esc(x.opponent)} <span class="team">${esc(x.oppTeam)}, ${esc(x.event)}</span>${NON_CONTEST.has(x.winType) ? ' <span class="hint">(not contested)</span>' : ""}</div>`).join("")
    : '<p class="hint">No losses in the pasted results.</p>');
  if (p.parsed.unparsed && p.parsed.unparsed.length) html += `<h3>Lines that couldn't be read (${p.parsed.unparsed.length})</h3>` +
    p.parsed.unparsed.map(l => `<div class="comment">${esc(l)}</div>`).join("");
  wrap.innerHTML = html;
}


// ---------------------------------------------------------------- receive from the bookmarklet
export function receiveFlo() {
  if (!location.hash.startsWith("#flo=")) return;
  let payload = null;
  try { payload = JSON.parse(decodeURIComponent(location.hash.slice(5))); } catch { payload = null; }
  history.replaceState(null, "", location.pathname + location.search);
  if (!payload || typeof payload.t !== "string") { alertMsg("The FloWrestling capture couldn't be read. Try clicking the bookmark again."); return; }
  const r = parseFloPage(payload.t, payload.u);
  showTab("dive");
  if (!r.name) { $("diveMsg").textContent = "That page doesn't look like a wrestler's profile. Open the wrestler's page on FloWrestling and click the bookmark there."; renderAll(); return; }
  const s = loadStore();
  s.lastCapture = { at: Date.now(), url: r.url, name: r.name, matches: r.parsed.matches.length, hidden: r.parsed.hidden || 0, text: payload.t.slice(0, 60000) };
  if (!r.parsed.matches.length) {
    saveStore(s); renderAll();
    $("diveMsg").textContent = `Found ${r.name}'s page but no match rows on it. Open his Results tab (VIEW ALL) and click the bookmark again. If that still finds nothing, use "Copy what was captured" above and send it to whoever maintains this tool.`;
    return;
  }
  s.profiles[normName(r.name)] = { name: r.name, team: r.team, url: r.url, pastedAt: Date.now(), parsed: r.parsed, paywalled: r.paywalled, source: "flo" };
  saveStore(s);
  renderAll();
  const w = state.board.find(x => profileOf(x) && normName(profileOf(x).name) === normName(r.name));
  if (w) { $("diveWho").value = w.id; renderDiveSelector(); renderDive(); }
  $("diveMsg").textContent = `Captured ${r.name}${r.team ? " (" + r.team + ")" : ""}: ${r.parsed.matches.length} matches` +
    (r.paywalled ? ", some hidden by FloWrestling's paywall" : "") + (w ? "." : `. He isn't on the ${state.weight} lb board, but his results are saved and will attach wherever he appears.`);
}
