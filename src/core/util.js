// Small helpers shared by everything: names, ordinals, rounding.
export function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}


export function lastName(s) { const p = s.trim().toLowerCase().split(/\s+/); return p[p.length - 1]; }

export const round1 = x => Math.round(x * 10) / 10;


export function normName(s) { return String(s || "").toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim(); }


export function fixMojibake(s) { try { return /Ã|Â/.test(s) ? decodeURIComponent(escape(s)) : s; } catch { return s; } }

export function titleCase(s) { return s === s.toLowerCase() ? s.replace(/\b[a-z]/g, c => c.toUpperCase()) : s; }


export function median(a) { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }

export function listJoin(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
