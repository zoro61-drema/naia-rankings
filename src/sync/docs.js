// How saved data is split into shared documents (one per board, snapshot, Flo profile and ballot rating),
// and rebuilt from them. Pure: no Firebase and no page code, so it can be tested.

// kept per person, never shared
export const PERSONAL_KEYS = ["currentWeight", "lastCapture", "working", "ballots"];

export function storeToDocs(store) {
  const docs = new Map();
  const put = (id, v) => { if (v !== undefined && v !== null) docs.set(id, JSON.stringify(v)); };
  for (const [w, b] of Object.entries(store.boards || {})) put(`board:${w}`, b);
  for (const [w, list] of Object.entries(store.snapshots || {})) for (const snap of list || []) put(`snapshot:${w}:${snap.savedAt}`, snap);
  for (const [k, p] of Object.entries(store.profiles || {})) put(`profile:${k}`, p);
  for (const r of store.ballotHistory || []) put(`ballot:${r.importedAt}`, r);
  if (store.settings) put("settings", store.settings);
  if (store.ballotHome) put("ballotHome", store.ballotHome);
  return docs;
}

export function docsToStore(docs, local = {}) {
  const s = { snapshots: {}, profiles: {}, boards: {}, ballotHistory: [] };
  for (const [id, json] of docs) {
    let v; try { v = JSON.parse(json); } catch { continue; }
    const [type, a, ...rest] = id.split(":");
    if (type === "board") s.boards[a] = v;
    else if (type === "snapshot") (s.snapshots[a] ||= []).push(v);
    else if (type === "profile") s.profiles[[a, ...rest].join(":")] = v;
    else if (type === "ballot") s.ballotHistory.push(v);
    else if (type === "settings") s.settings = v;
    else if (type === "ballotHome") s.ballotHome = v;
  }
  for (const list of Object.values(s.snapshots)) list.sort((x, y) => x.savedAt - y.savedAt);
  s.ballotHistory.sort((x, y) => x.importedAt - y.importedAt);
  for (const k of PERSONAL_KEYS) if (local[k] !== undefined) s[k] = local[k];
  return s;
}

// documents to write and delete to turn `prev` into `next`
export function diffDocs(prev, next) {
  const set = [], del = [];
  for (const [id, json] of next) if (prev.get(id) !== json) set.push([id, json]);
  for (const id of prev.keys()) if (!next.has(id)) del.push(id);
  return { set, del };
}

// On connecting: the shared copy wins, except for changes made here while offline or signed out
// (`pending`), which are sent up instead.
export function mergeOnConnect(remote, local, pending) {
  const merged = new Map(remote), set = [], del = [];
  for (const id of pending) {
    if (local.has(id)) { merged.set(id, local.get(id)); if (remote.get(id) !== local.get(id)) set.push([id, local.get(id)]); }
    else if (remote.has(id)) { merged.delete(id); del.push(id); }
  }
  return { merged, set, del };
}
