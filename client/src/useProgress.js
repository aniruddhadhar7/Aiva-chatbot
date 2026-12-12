import { useCallback, useEffect, useState } from "react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { emptyProgress, summarizeProgress } from "./progress";

const legacyKey = "aiva_progress_v1";
const queueKey = uid => `aiva_progress_queue_v2_${uid}`;
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function legacy() {
  const data = read(legacyKey, null);
  return data && Array.isArray(data.history) && Number(data.count) > 0 ? data : null;
}
function queue(uid) { const data = read(queueKey(uid), {}); return data && typeof data === "object" && !Array.isArray(data) ? data : {}; }

export function useProgress(user, authLoading) {
  const uid = user?.uid || null;
  const [state, setState] = useState({uid: null, stats: emptyProgress(), status: "loading", hasLegacy: false});
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!uid || !db) {
      // Refresh guest data when the authenticated account changes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({uid: null, stats: legacy() || emptyProgress(), status: "local", hasLegacy: Boolean(legacy())});
      return;
    }
    let active = true;
    let remote = {};
    let currentStatus = "loading";
    const update = () => {
      if (!active) return;
      const pending = queue(uid);
      const owner = localStorage.getItem("aiva_progress_import_owner");
      setState({uid, stats: summarizeProgress(Object.values({...remote, ...pending})), status: currentStatus === "error" ? "error" : Object.keys(pending).length ? "pending" : currentStatus, hasLegacy: Boolean(legacy()) && (!owner || owner === uid)});
    };
    const attempts = collection(db, "users", uid, "attempts");
    const inFlight = new Set();
    const flush = () => {
      for (const [id, item] of Object.entries(queue(uid))) {
        if (inFlight.has(id)) continue;
        inFlight.add(id);
        setDoc(doc(attempts, id), item).then(() => {
          inFlight.delete(id);
          const pending = queue(uid);
          delete pending[id];
          localStorage.setItem(queueKey(uid), JSON.stringify(pending));
          if (item.kind === "archive" && localStorage.getItem("aiva_progress_import_id") === id && localStorage.getItem("aiva_progress_import_owner") === uid) {
            const saved = legacy();
            if (saved && Number(saved.count) === Number(item.count) && Number(saved.total || 0) === Number(item.total || 0) && Number(saved.coins || 0) === Number(item.coins || 0) && JSON.stringify(saved.history) === JSON.stringify(item.history)) localStorage.removeItem(legacyKey);
            localStorage.removeItem("aiva_progress_import_id");
            localStorage.removeItem("aiva_progress_import_owner");
          }
          update();
        }).catch(() => { inFlight.delete(id); currentStatus = "error"; update(); });
      }
    };
    // Initialize the subscription's pending state before its first snapshot.
    update();
    const unsubscribe = onSnapshot(attempts, {includeMetadataChanges: true}, snapshot => {
      remote = Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()]));
      currentStatus = snapshot.metadata.fromCache ? "offline" : "synced";
      update();
    }, () => { currentStatus = "error"; update(); });
    flush();
    const changed = event => { if (event.detail === uid) { update(); flush(); } };
    const online = () => { setRetry(n => n + 1); };
    window.addEventListener("aiva-progress-queued", changed);
    window.addEventListener("online", online);
    return () => { active = false; unsubscribe(); window.removeEventListener("aiva-progress-queued", changed); window.removeEventListener("online", online); };
  }, [uid, authLoading, retry]);

  const addAttempt = useCallback(item => {
    if (authLoading) return;
    if (!uid) {
      const old = legacy() || emptyProgress();
      const updated = {count: Number(old.count) + 1, total: Number(old.total || 0) + Number(item.score || 0), coins: Number(old.coins || 0) + Number(item.coins || 0), history: [item, ...old.history].slice(0, 50)};
      localStorage.setItem(legacyKey, JSON.stringify(updated));
      setState({uid: null, stats: updated, status: "local", hasLegacy: true});
      return;
    }
    const pending = queue(uid);
    pending[crypto.randomUUID()] = item;
    localStorage.setItem(queueKey(uid), JSON.stringify(pending));
    window.dispatchEvent(new CustomEvent("aiva-progress-queued", {detail: uid}));
  }, [uid, authLoading]);

  const importLegacy = useCallback(() => {
    const old = legacy();
    if (!uid || !old) return;
    const owner = localStorage.getItem("aiva_progress_import_owner");
    if (owner && owner !== uid) return;
    const id = localStorage.getItem("aiva_progress_import_id") || crypto.randomUUID();
    localStorage.setItem("aiva_progress_import_id", id);
    localStorage.setItem("aiva_progress_import_owner", uid);
    const pending = queue(uid);
    pending[id] = {kind: "archive", count: old.count, total: old.total, coins: Number(old.coins || 0), history: old.history};
    localStorage.setItem(queueKey(uid), JSON.stringify(pending));
    window.dispatchEvent(new CustomEvent("aiva-progress-queued", {detail: uid}));
  }, [uid]);

  return {...(authLoading || state.uid !== uid ? {stats: emptyProgress(), status: "loading", hasLegacy: false} : state), addAttempt, importLegacy, retrySync: () => setRetry(n => n + 1)};
}
