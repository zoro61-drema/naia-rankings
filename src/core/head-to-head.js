// Who beat whom, from rater comments and FloWrestling results.
import { NON_CONTEST } from "./flo-parser.js";
import { profileMatchesVs } from "./profiles.js";
import { lastName } from "./util.js";


// most recent dated head-to-head match between two wrestlers, from attached FloWrestling results
export function latestH2H(a, b) {
  if (typeof profileMatchesVs !== "function") return null;
  const ms = [
    ...profileMatchesVs(a, b).map(x => ({ ...x, winner: x.result === "W" ? a : b })),
    ...profileMatchesVs(b, a).map(x => ({ ...x, winner: x.result === "W" ? b : a })),
  ].filter(x => !NON_CONTEST.has(x.winType) && !isNaN(Date.parse(x.date)));
  ms.sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
  return ms[0] || null;
}


// find a board wrestler referred to by a comment ("Ramon", "Hampton", "J. Smith")
export function findOnBoard(board, ref, school) {
  const ln = lastName(ref);
  let hits = board.filter(w => lastName(w.name) === ln);
  if (hits.length > 1 && school) {
    const s = school.toLowerCase();
    const narrowed = hits.filter(w => w.team.toLowerCase().includes(s) || s.includes(lastName(w.team)));
    if (narrowed.length) hits = narrowed;
  }
  return hits.length === 1 ? hits[0] : null;
}


export function beat(a, b) {
  // did a beat b, according to either wrestler's comment?
  if (a.h2hWins.some(o => findOnBoard([b], o.name, o.school))) return true;
  if (b.losses.some(l => findOnBoard([a], l))) return true;
  // pasted FloWrestling results, if any
  if (typeof profileMatchesVs === "function") {
    if (profileMatchesVs(a, b).some(x => x.result === "W" && !NON_CONTEST.has(x.winType))) return true;
    if (profileMatchesVs(b, a).some(x => x.result === "L" && !NON_CONTEST.has(x.winType))) return true;
  }
  return false;
}


export function computeFlags(board) {
  const flags = [];
  const seen = new Set();
  for (const w of board) {
    for (const o of board) {
      if (o === w) continue;
      if (beat(w, o) && o.boardRank < w.boardRank) {
        const key = w.id + ">" + o.id;
        if (seen.has(key)) continue;
        seen.add(key);
        const mutual = beat(o, w);
        flags.push({
          level: mutual ? "warn" : "bad", a: w, b: o,
          text: mutual
            ? `Split series: #${w.boardRank} ${w.name} and #${o.boardRank} ${o.name} have each beaten the other. Check who won most recently.`
            : `#${w.boardRank} ${w.name} beat #${o.boardRank} ${o.name}, but is ranked below him.`
        });
      }
    }
    if (w.statedRank && Math.abs(w.statedRank - w.boardRank) >= 3) {
      flags.push({ level: "info", a: w,
        text: `${w.name}: rater's comment says "Ranked #${w.statedRank}", board has him #${w.boardRank}.` });
    }
    for (const o of w.h2hWins) {
      if (!findOnBoard(board, o.name, o.school) && o.rank && o.rank <= board.length) {
        // ranked opponent not on this board: informational only
      }
    }
  }
  const order = { bad: 0, warn: 1, info: 2 };
  return flags.sort((x, y) => order[x.level] - order[y.level]);
}


// Every piece of evidence that a beat b, with where it came from.
// the part of a comment that mentions someone, e.g. "WINS over #12 Ruiz (Summit), #19 Vance (Lakeview)"
export function commentClause(comment, who) {
  const ln = lastName(who);
  const parts = comment.split(/\s*[\/;]\s*|\.\s+/).filter(x => x.toLowerCase().includes(ln));
  return (parts.length ? parts.join(" / ") : comment).trim();
}

export function h2hFacts(a, b) {
  const facts = [];
  for (const o of a.h2hWins) if (findOnBoard([b], o.name, o.school))
    facts.push(`${a.name}'s rater comment: "${commentClause(a.comment, b.name)}"`);
  for (const l of b.losses) if (findOnBoard([a], l))
    facts.push(`${b.name}'s rater comment: "${commentClause(b.comment, a.name)}"`);
  if (typeof profileMatchesVs === "function") {
    const seen = new Set();
    for (const x of profileMatchesVs(a, b)) if (x.result === "W" && !NON_CONTEST.has(x.winType)) {
      seen.add(x.event + "|" + x.date);
      facts.push(`FloWrestling: ${a.name} beat ${b.name}, ${x.winType} ${x.score}, ${x.round}, ${x.event} (${x.date})`);
    }
    for (const x of profileMatchesVs(b, a)) if (x.result === "L" && !NON_CONTEST.has(x.winType) && !seen.has(x.event + "|" + x.date)) {
      const sc = x.score.replace(/^(\d+)-(\d+)/, "$2-$1");
      facts.push(`FloWrestling: ${a.name} beat ${b.name}, ${x.winType} ${sc}, ${x.round}, ${x.event} (${x.date})`);
    }
  }
  return [...new Set(facts)];
}
