const DB_NAME = "sahaya_offline_db";
const STORE_NAME = "pending_reports";
const LS_KEY = "sahaya_offline_queue_fallback";

export function generateOfflineId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `offline-${crypto.randomUUID()}`;
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "client_offline_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineItem(type, payload) {
  const client_offline_id = payload.client_offline_id || generateOfflineId();
  const entry = {
    client_offline_id,
    type,
    payload: { ...payload, client_offline_id },
    created_at: new Date().toISOString(),
  };

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = getFallbackQueue();
    if (!existing.some((x) => x.client_offline_id === client_offline_id)) {
      existing.push(entry);
      localStorage.setItem(LS_KEY, JSON.stringify(existing));
    }
  }
  return entry;
}

function getFallbackQueue() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
}

export async function getOfflineQueue() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return getFallbackQueue();
  }
}

export async function removeOfflineItems(clientIds) {
  const idSet = new Set(clientIds);
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      idSet.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const filtered = getFallbackQueue().filter((x) => !idSet.has(x.client_offline_id));
    localStorage.setItem(LS_KEY, JSON.stringify(filtered));
  }
}
