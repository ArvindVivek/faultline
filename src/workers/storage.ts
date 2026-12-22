import type { JournalStore } from "@/core/engine/journal";
import type { MemoryStore } from "@/core/engine/memory";
import type { Capture } from "@/core/shop/live";
import type { JournalRow, MemoryItem } from "@/core/types";

/** Everything Faultline keeps lives in this browser: the journal, incident captures and memory. */

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("faultline", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("rows", { keyPath: ["incidentId", "seq"] });
      req.result.createObjectStore("captures");
      req.result.createObjectStore("memory", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const journalStore: JournalStore = {
  load: (id) => run<JournalRow[]>("rows", "readonly", (s) => s.getAll(IDBKeyRange.bound([id, 0], [id, Infinity]))),
  // `add` refuses to overwrite, so two engines can never write the same row.
  append: async (row) => void (await run("rows", "readwrite", (s) => s.add(row))),
};

export const memoryStore: MemoryStore = {
  list: () => run<MemoryItem[]>("memory", "readonly", (s) => s.getAll()),
  save: async (item) => void (await run("memory", "readwrite", (s) => s.put(item))),
};

export const allRows = () => run<JournalRow[]>("rows", "readonly", (s) => s.getAll());
export const saveCapture = (id: string, c: Capture) => run("captures", "readwrite", (s) => s.put(c, id));
export const loadCapture = (id: string) => run<Capture | undefined>("captures", "readonly", (s) => s.get(id));

/**
 * Puts back the sample history: real runs made earlier, for a visitor who has none of their own.
 * All of it goes in at once. A second tab that saw half an incident would take it for an open one.
 */
export async function saveHistory(h: { rows: JournalRow[]; memory: MemoryItem[] }): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["rows", "memory"], "readwrite");
    for (const row of h.rows) tx.objectStore("rows").put(row);
    for (const item of h.memory) tx.objectStore("memory").put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function clearAll(): Promise<void> {
  for (const store of ["rows", "captures", "memory"]) await run(store, "readwrite", (s) => s.clear());
}
