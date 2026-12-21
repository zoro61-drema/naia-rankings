// Shared, changeable state for the core logic: captured profiles, settings, and the board/ballot being judged.
export const DEFAULT_WEIGHTS = { sig: 1, nat: 1, com: 1, wl: 0.6, trn: 0.6 };
export const ctx = {
  profiles: {},                 // FloWrestling results by normalized name
  settings: { decay: 0.25 },    // how much less each older season counts
  today: () => new Date(),
  board: [],                    // the board currently being judged
  ballot: [],                   // ballot rows for that weight
  weights: { ...DEFAULT_WEIGHTS },
  threshold: 4,                 // resume points needed to move someone
  cache: new Map(),             // resume scores, cleared whenever data changes
};
export function resetResumeCache() { ctx.cache = new Map(); }
