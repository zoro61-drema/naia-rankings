// Keeps this browser's saved data and the shared workspace in step.
// The app keeps reading and writing its local copy as before; this module sends changes up
// and brings everyone else's changes down.
import { firebaseConfig, WORKSPACE } from "./firebase-config.js";
import { storeToDocs, docsToStore, diffDocs, mergeOnConnect } from "./docs.js";

const PENDING_KEY = "naiaRankingsHelper.pending";
const BACKUP_KEY = "naiaRankingsHelper.beforeSharing";
let adapter = null, user = null, connected = false, synced = new Map(), hooks = {};
const inflight = new Map();   // our writes not yet confirmed: id -> json, or null for a delete
let status = { mode: "local" };

export const isConfigured = () => !!(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId);
export const syncStatus = () => status;
const setStatus = s => { status = s; hooks.onStatus && hooks.onStatus(status); };

function pending() { try { return new Set(JSON.parse(localStorage.getItem(PENDING_KEY)) || []); } catch { return new Set(); } }
function savePending(set) { try { set.size ? localStorage.setItem(PENDING_KEY, JSON.stringify([...set])) : localStorage.removeItem(PENDING_KEY); } catch {} }

// called by the app after every local save
export function afterSave(prevStore, store) {
  if (!isConfigured()) return;
  if (!connected) {
    // signed out or not connected yet: remember what changed so it goes up on connect
    const { set, del } = diffDocs(storeToDocs(prevStore || {}), storeToDocs(store));
    if (!set.length && !del.length) return;
    const p = pending(); set.forEach(([id]) => p.add(id)); del.forEach(id => p.add(id)); savePending(p);
    return;
  }
  push(storeToDocs(store));
}

function push(next) {
  const { set, del } = diffDocs(synced, next);
  if (!set.length && !del.length) return;
  synced = next;
  for (const [id, json] of set) inflight.set(id, json);
  for (const id of del) inflight.set(id, null);
  setStatus({ ...status, saving: true });
  adapter.write(WORKSPACE, set, del, user.email)
    .then(() => {
      for (const [id, json] of set) if (inflight.get(id) === json) inflight.delete(id);
      for (const id of del) if (inflight.get(id) === null) inflight.delete(id);
      setStatus({ ...status, saving: inflight.size > 0, error: null });
    })
    .catch(e => setStatus({ ...status, saving: false, error: e && e.code === "permission-denied" ? "denied" : "save" }));
}

function apply(remote, meta) {
  // keep our own unconfirmed writes on top of what arrived
  const docs = new Map(remote);
  for (const [id, json] of inflight) json === null ? docs.delete(id) : docs.set(id, json);
  synced = docs;
  hooks.setStore(docsToStore(docs, hooks.getStore()));
  setStatus({ mode: "shared", user: user.email, last: meta.last, offline: meta.fromCache });
  hooks.onRemote();
}

export async function startSync(h) {
  hooks = h;
  if (!isConfigured()) { setStatus({ mode: "local" }); return; }
  setStatus({ mode: "connecting" });
  try { adapter = await import("./firebase-adapter.js"); await adapter.init(firebaseConfig); }
  catch (e) { setStatus({ mode: "unavailable" }); return; }
  adapter.onAuth(u => {
    user = u; connected = false;
    if (!u) { setStatus({ mode: "signedOut" }); return; }
    setStatus({ mode: "connecting", user: u.email });
    let first = true;
    adapter.listen(WORKSPACE, (remote, meta) => {
      if (!first) { apply(remote, meta); return; }
      first = false;
      const local = storeToDocs(hooks.getStore());
      if (remote.size === 0 && local.size > 0) {
        connected = true;
        if (hooks.confirmUpload()) { synced = new Map(); push(local); savePending(new Set()); setStatus({ mode: "shared", user: u.email, last: null }); return; }
        apply(remote, meta); savePending(new Set()); return;
      }
      if (local.size && !localStorage.getItem(BACKUP_KEY)) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(hooks.getStore())); } catch {}
      }
      const { merged, set, del } = mergeOnConnect(remote, local, pending());
      connected = true;
      apply(merged, meta);
      if (set.length || del.length) { synced = remote; push(merged); }
      savePending(new Set());
    }, err => {
      connected = false;
      setStatus({ mode: err && err.code === "permission-denied" ? "denied" : "error", user: u.email });
    });
  });
}

export const signIn = () => adapter && adapter.signIn().catch(() => {});
export const signOut = () => { connected = false; return adapter && adapter.signOutNow(); };
