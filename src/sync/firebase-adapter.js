// Talks to Firebase: Google sign-in and the shared workspace's documents. Loaded only when
// firebase-config.js is filled in, so the app works without it.
const SDK = globalThis.FIREBASE_SDK_BASE || "https://www.gstatic.com/firebasejs/10.12.2";
let fauth, ffs, auth, db, unsub = null;

export async function init(config) {
  const [fapp, a, f] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`)]);
  fauth = a; ffs = f;
  const app = fapp.initializeApp(config);
  auth = fauth.getAuth(app);
  try { db = ffs.initializeFirestore(app, { localCache: ffs.persistentLocalCache({ tabManager: ffs.persistentMultipleTabManager() }) }); }
  catch { db = ffs.getFirestore(app); }
}

export const onAuth = cb => fauth.onAuthStateChanged(auth, cb);
export const signIn = () => fauth.signInWithPopup(auth, new fauth.GoogleAuthProvider());
export const signOutNow = () => { if (unsub) { unsub(); unsub = null; } return fauth.signOut(auth); };

const toMillis = t => !t ? 0 : typeof t === "number" ? t : t.toMillis ? t.toMillis() : 0;

// every document in the workspace, whenever anything changes
export function listen(workspace, onDocs, onError) {
  if (unsub) unsub();
  unsub = ffs.onSnapshot(ffs.collection(db, "workspaces", workspace, "docs"), { includeMetadataChanges: false }, snap => {
    const docs = new Map(); let last = null;
    snap.forEach(d => {
      const x = d.data();
      if (typeof x.json !== "string") return;
      docs.set(decodeURIComponent(d.id), x.json);
      const at = toMillis(x.updatedAt);
      if (at && (!last || at > last.at)) last = { at, by: x.updatedBy || "" };
    });
    onDocs(docs, { fromCache: !!(snap.metadata && snap.metadata.fromCache), last });
  }, onError);
}

// writes and deletes, in batches Firebase accepts
export async function write(workspace, set, del, email) {
  const ops = [...set.map(([id, json]) => ({ id, json })), ...del.map(id => ({ id, del: true }))];
  for (let i = 0; i < ops.length; ) {
    const batch = ffs.writeBatch(db); let size = 0, n = 0;
    while (i < ops.length && n < 400 && size < 8e6) {
      const op = ops[i++], ref = ffs.doc(db, "workspaces", workspace, "docs", encodeURIComponent(op.id));
      if (op.del) batch.delete(ref);
      else batch.set(ref, { json: op.json, updatedAt: ffs.serverTimestamp(), updatedBy: email });
      size += op.json ? op.json.length : 0; n++;
    }
    await batch.commit();
  }
}
