import { Platform } from "react-native";
import type { ChatMessage, DocSummary, PageData } from "./backend";
import type { DocMap, PageExplanation } from "../../supabase/functions/_shared/types.ts";

export interface PersistedLocalDoc {
  id: string;
  summary: DocSummary;
  fileHash: string;
  pages: PageData[];
  docMap: DocMap | null;
  chat: ChatMessage[];
  updatedAt: string;
}

const DB_NAME = "lamplight_vault_v1";
const DB_VERSION = 1;
const STORE_DOCS = "docs";
const STORE_EXPS = "explanations";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (Platform.OS !== "web" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DOCS)) {
          db.createObjectStore(STORE_DOCS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_EXPS)) {
          db.createObjectStore(STORE_EXPS, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/** Load every user-uploaded PDF saved in IndexedDB so refreshing Safari/iPad PWA never loses files. */
export async function loadAllPersistedDocs(): Promise<PersistedLocalDoc[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, "readonly");
      const store = tx.objectStore(STORE_DOCS);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as PersistedLocalDoc[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

// Debounced per-doc write queue so streaming 50 pages doesn't spam IndexedDB transactions
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();

export function savePersistedDoc(doc: PersistedLocalDoc, immediate = false): Promise<void> {
  const prev = pendingSaves.get(doc.id);
  if (prev) clearTimeout(prev);

  const run = async () => {
    pendingSaves.delete(doc.id);
    const db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_DOCS, "readwrite");
        tx.objectStore(STORE_DOCS).put({ ...doc, updatedAt: new Date().toISOString() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  };

  if (immediate) return run();
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      run().finally(resolve);
    }, 350);
    pendingSaves.set(doc.id, t);
  });
}

export async function deletePersistedDoc(docId: string): Promise<void> {
  const prev = pendingSaves.get(docId);
  if (prev) {
    clearTimeout(prev);
    pendingSaves.delete(docId);
  }
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_DOCS, STORE_EXPS], "readwrite");
      tx.objectStore(STORE_DOCS).delete(docId);
      // Clean cached explanations for this doc
      const expStore = tx.objectStore(STORE_EXPS);
      const curReq = expStore.openCursor();
      curReq.onsuccess = () => {
        const cursor = curReq.result;
        if (!cursor) return;
        const k = String(cursor.key);
        if (k.startsWith(`${docId}:`)) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAllPersistedExplanations(): Promise<Array<{ key: string; value: PageExplanation }>> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_EXPS, "readonly");
      const req = tx.objectStore(STORE_EXPS).getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as Array<{ key: string; value: PageExplanation }>) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function savePersistedExplanation(key: string, value: PageExplanation): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_EXPS, "readwrite");
      tx.objectStore(STORE_EXPS).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
