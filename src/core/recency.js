// Seasons and recency: older nationals and matches count less.
import { ctx } from "./ctx.js";
import { nationalsList } from "./resume.js";

// season label = the year its nationals are held (Nov 2026 - Mar 2027 is the 2027 season)
export function seasonOf(d) { return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear(); }

export function lastNationalsYear() { const t = ctx.today(); return t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1; }

export function yearWeight(nationalsYear) {
  const ago = Math.max(0, lastNationalsYear() - +nationalsYear);
  return Math.pow(1 - ctx.settings.decay, ago);
}


// a match from an older season counts less, the same way older nationals do
export function matchWeight(dateStr) {
  const t = Date.parse(dateStr);
  if (isNaN(t)) return 1;
  return Math.pow(1 - ctx.settings.decay, Math.max(0, seasonOf(ctx.today()) - seasonOf(new Date(t))));
}


// raw value of a nationals result, before recency
export function natScore(e) {
  if (!e) return 0;
  if (e.tier === "champion") return 100;
  if (e.tier === "placer") return e.place ? 100 - 5 * (e.place - 1) : 75;
  if (e.tier === "blood round") return 45;
  if (e.tier === "qualifier") return 35;
  return 0;
}

export function natWeighted(e) { return natScore(e) * yearWeight(e.year); }

export function bestNationals(w) { return Math.round(Math.max(0, ...nationalsList(w).map(natWeighted)) * 10) / 10; }

export function bestNatLabel(w) {
  const all = nationalsList(w);
  if (!all.length) return "none";
  const sorted = [...all].sort((x, y) => natWeighted(y) - natWeighted(x));
  const ago = e => { const n = lastNationalsYear() - +e.year; return n <= 0 ? "" : n === 1 ? " (1 season ago)" : ` (${n} seasons ago)`; };
  return sorted.map((e, i) => i === 0 ? `${e.year} ${e.label}${ago(e)}` : `${e.year} ${e.label}`).join(", ");
}

export function agoText(year) { const n = lastNationalsYear() - +year; return n <= 0 ? "" : n === 1 ? ", last season" : `, ${n} seasons ago`; }
