// The bar in the header that shows whether this browser is using the shared workspace.
import { $, esc } from "./dom.js";
import { isConfigured, signIn, signOut } from "../sync/sync.js";

function timeAgo(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function renderSyncBar(st) {
  const bar = $("syncBar");
  if (!bar) return;
  if (!isConfigured() || st.mode === "local") { bar.innerHTML = `<span class="sync-dot off"></span>Saved in this browser only`; return; }
  const out = `<button type="button" class="sync-btn" data-sync="out">Sign out</button>`;
  const html = {
    connecting: `<span class="sync-dot wait"></span>Connecting to the shared workspace…`,
    unavailable: `<span class="sync-dot off"></span>Couldn't reach the shared workspace. Changes are saved in this browser.`,
    signedOut: `<span class="sync-dot off"></span>Signed out: changes stay in this browser. <button type="button" class="sync-btn primary" data-sync="in">Sign in to share</button>`,
    denied: `<span class="sync-dot bad"></span>${esc(st.user || "This account")} isn't on the list for this workspace. Ask Coach to add it. ${out}`,
    error: `<span class="sync-dot bad"></span>Lost the connection to the shared workspace. Changes are saved here and will go up when it's back. ${out}`,
    shared: `<span class="sync-dot ${st.offline ? "wait" : "on"}"></span>${st.offline ? "Offline: changes will sync when you're back online" : "Shared workspace"}${st.saving ? ", saving…" : ""}
      <span class="sync-who">${esc(st.user || "")}${st.last ? `, last change by ${esc((st.last.by || "").split("@")[0])} ${timeAgo(st.last.at)}` : ""}</span>
      ${st.error === "denied" ? '<span class="chip bad">not allowed to save</span>' : st.error ? '<span class="chip warn">save failed, will retry</span>' : ""} ${out}`,
  }[st.mode];
  bar.innerHTML = html || "";
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-sync]"); if (!b) return;
  b.dataset.sync === "in" ? signIn() : signOut();
});
