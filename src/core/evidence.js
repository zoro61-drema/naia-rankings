// Turns inconsistencies in the room's order into questions with supporting facts.
import { ctx, resetResumeCache } from "./ctx.js";
import { resumeInversion } from "./criteria.js";
import { fmtMatch } from "./flo-parser.js";
import { beat, commentClause, h2hFacts, latestH2H } from "./head-to-head.js";
import { profileOf, verifyComment } from "./profiles.js";
import { explain } from "./ranking.js";
import { lastName } from "./util.js";


export function diffBoards(oldB, newB) {
  const key = w => lastName(w.name) + "|" + w.team.toLowerCase();
  const oldMap = new Map(oldB.map(w => [key(w), w]));
  const newMap = new Map(newB.map(w => [key(w), w]));
  const moves = [], added = [], dropped = [], newEvidence = [];
  for (const w of newB) {
    const o = oldMap.get(key(w));
    if (!o) { added.push(w); continue; }
    if (o.boardRank !== w.boardRank) moves.push({ w, from: o.boardRank, to: w.boardRank });
    const oldWins = new Set([...o.h2hWins, ...o.commonWins].map(x => lastName(x.name)));
    const freshWins = [...w.h2hWins, ...w.commonWins].filter(x => !oldWins.has(lastName(x.name)));
    const oldLoss = new Set(o.losses.map(l => l.toLowerCase()));
    const freshLoss = w.losses.filter(l => !oldLoss.has(l.toLowerCase()));
    const commentChanged = (o.comment || "") !== (w.comment || "");
    if (freshWins.length || freshLoss.length || commentChanged) newEvidence.push({ w, freshWins, freshLoss, commentChanged });
  }
  for (const o of oldB) if (!newMap.has(key(o))) dropped.push(o);
  moves.sort((x, y) => (y.from - y.to) - (x.from - x.to));
  return { moves, added, dropped, newEvidence };
}


// ================================================= Evidence report
export function confOf(w) { return w.sources.map(x => x.name.replace(/^NAIA\s*-\s*/, "").replace(/\s*Ranking$/i, "")).join(", ") || "unknown"; }

export function tag(w) { return `#${w.boardRank} ${w.name}`; }


export function buildEvidence(board, base) {
  ctx.board = board; resetResumeCache();
  const items = [];
  const add = (level, kind, question, facts, ws) => items.push({ level, kind, question, facts, wrestlers: ws,
    conferences: [...new Set(ws.map(confOf))], id: kind + ":" + ws.map(w => w.name).join("|") });

  // wrestlers connected by a head-to-head cycle: any order breaks a result, so inversions there aren't clear-cut
  const inLoop = (x, y) => board.some(z => z !== x && z !== y && beat(x, z) && beat(z, y)) ||
                           board.some(z => z !== x && z !== y && beat(y, z) && beat(z, x));
  // 1. head-to-head contradicts order
  for (const lo of board) for (const hi of board) {
    if (hi.boardRank >= lo.boardRank || !beat(lo, hi)) continue;
    if (!beat(hi, lo) && inLoop(hi, lo)) {
      add("worth", "Head-to-head contradicts the order (part of a loop)",
        `Why is ${tag(hi)} ranked ahead of ${tag(lo)}, who beat him? (These two are part of a head-to-head loop, so some result has to give.)`,
        h2hFacts(lo, hi), [hi, lo]);
    } else if (beat(hi, lo)) {
      const rec = latestH2H(hi, lo);
      if (rec && rec.winner === lo) {
        add("strong", "Lost the most recent head-to-head",
          `Why is ${tag(hi)} ranked ahead of ${tag(lo)}, who won their most recent match?`,
          [`Most recent: ${lo.name} won ${rec.winType} ${rec.score}, ${rec.round}, ${rec.event} (${rec.date})`, ...h2hFacts(lo, hi), ...h2hFacts(hi, lo)], [hi, lo]);
        continue;
      }
      if (rec && rec.winner === hi) continue;   // higher-ranked won most recently: consistent
      add("worth", "Split head-to-head",
        `${hi.name} and ${lo.name} have each beaten the other. Which result is ${tag(hi)} ahead of ${tag(lo)} based on?`,
        [...h2hFacts(lo, hi), ...h2hFacts(hi, lo)], [hi, lo]);
    } else {
      add("strong", "Head-to-head contradicts the order",
        `Why is ${tag(hi)} ranked ahead of ${tag(lo)}, who beat him?`, h2hFacts(lo, hi), [hi, lo]);
    }
  }

  // 2. head-to-head loops (A beat B, B beat C, C beat A)
  const seenLoop = new Set();
  for (const a of board) for (const b of board) for (const c of board) {
    if (a === b || b === c || a === c) continue;
    if (!(beat(a, b) && beat(b, c) && beat(c, a))) continue;
    const key = [a, b, c].map(w => w.name).sort().join("|");
    if (seenLoop.has(key)) continue; seenLoop.add(key);
    add("context", "Head-to-head loop",
      `${a.name} beat ${b.name}, ${b.name} beat ${c.name}, and ${c.name} beat ${a.name}. Any order breaks one of these results; which one should give way?`,
      [...h2hFacts(a, b), ...h2hFacts(b, c), ...h2hFacts(c, a)], [a, b, c]);
  }

  // 3. resume favors the lower-ranked wrestler, with no head-to-head to explain it
  for (const hi of board) for (const lo of board) {
    if (hi.boardRank >= lo.boardRank || beat(hi, lo) || beat(lo, hi)) continue;
    const inv = resumeInversion(hi, lo);
    if (!inv) continue;
    add("worth", "Resume favors the lower-ranked wrestler",
      `Why is ${tag(hi)} ahead of ${tag(lo)} when ${lo.name} has the stronger ${inv.better.map(r => r.label.replace(/\s*\(.*\)$/, "").toLowerCase()).join(" and ")} and isn't weaker on the other primary criteria?`,
      inv.rows.map(r => `${r.label}: ${lo.name} ${r.showLo}; ${hi.name} ${r.showHi}`), [hi, lo]);
  }

  // 4. rater comments vs FloWrestling results
  if (typeof verifyComment === "function") for (const w of board) for (const c of verifyComment(w)) {
    if (c.contradicts) add("strong", "Comment contradicted by results",
      `${w.name}'s comment claims "${c.claim}", but FloWrestling shows a loss. Which is right?`,
      [`Comment: "${commentClause(w.comment, c.claim)}"`, `FloWrestling: ${fmtMatch(c.contradicts)}, ${c.contradicts.round}, ${c.contradicts.event} (${c.contradicts.date})`], [w]);
    else if (c.kind === "win" && !c.found && profileOf(w)) add("context", "Claimed win not found",
      `${w.name}'s comment claims "${c.claim}", but it isn't in the FloWrestling results attached. Where is that match from?`,
      [`Comment: "${w.comment}"`], [w]);
  }

  // 5. movement since the last snapshot with nothing new to explain it
  if (base) {
    const d = diffBoards(base.board, board);
    const since = base.savedAt;
    for (const m of d.moves) {
      const delta = m.from - m.to;
      if (Math.abs(delta) < 2) continue;
      const ev = d.newEvidence.find(e => e.w === m.w);
      const hasNew = ev && (ev.freshWins.length || ev.freshLoss.length);
      const p = profileOf(m.w);
      const newMatches = p ? p.parsed.matches.filter(x => { const t = Date.parse(x.date); return !isNaN(t) && t > since; }) : [];
      if (hasNew || newMatches.some(x => delta < 0 ? x.result === "L" : x.result === "W")) continue;
      add("worth", delta > 0 ? "Moved up with no new wins" : "Dropped with no new losses",
        `Why did ${m.w.name} ${delta > 0 ? "move up" : "drop"} from #${m.from} to #${m.to} since "${base.label}"?`,
        [`No new ${delta > 0 ? "wins" : "losses"} in the rater comment since that snapshot.`,
         p ? `FloWrestling results attached: ${newMatches.length ? newMatches.map(x => `${fmtMatch(x)} vs ${x.opponent} (${x.date})`).join("; ") : "no matches since then"}.` : "No FloWrestling results attached to check."], [m.w]);
    }
  }

  // 6. rater's own number disagrees with the board
  for (const w of board) if (w.statedRank && Math.abs(w.statedRank - w.boardRank) >= 3)
    add("context", "Stated rank differs from the board",
      `${w.name}'s rater comment says "Ranked #${w.statedRank}" but the board has him #${w.boardRank}. Which is current?`,
      [`Comment: "${w.comment}"`], [w]);

  const order = { strong: 0, worth: 1, context: 2 };
  return items.sort((x, y) => order[x.level] - order[y.level]);
}


export const LEVEL_LABEL = { strong: "Strong evidence", worth: "Worth asking", context: "For context" };


export function evidenceText(items, weight, dateStr) {
  const lines = [`${weight} lb rankings: questions for the vote (${dateStr})`, ""];
  items.forEach((it, i) => {
    lines.push(`${i + 1}. ${it.question}`);
    lines.push(`   ${LEVEL_LABEL[it.level]}: ${it.kind}. Conference rankings involved: ${it.conferences.join(", ")}.`);
    for (const f of it.facts) lines.push(`   - ${f}`);
    lines.push("");
  });
  lines.push("Compiled from the rankings board, rater comments and FloWrestling results.");
  return lines.join("\n");
}

export function evidenceRows(items, weight) {
  return items.map(it => [weight, LEVEL_LABEL[it.level], it.kind, it.question, it.facts.join(" | "),
    it.wrestlers.map(w => w.name).join("; "), it.conferences.join("; ")]);
}

export const EVIDENCE_COLS = ["Weight", "Level", "Type", "Question", "Evidence", "Wrestlers", "Conference rankings"];
