import type { JournalEvent, JournalRow } from "../types";
import { canonical, sha256 } from "./hash";

export interface JournalStore {
  load(incidentId: string): Promise<JournalRow[]>;
  append(row: JournalRow): Promise<void>;
}

const START = "0".repeat(64);

export function rowHash(row: Omit<JournalRow, "hash">): Promise<string> {
  return sha256(canonical({ i: row.incidentId, s: row.seq, w: row.wall, e: row.event, p: row.prev }));
}

/**
 * One incident's record. Every step is written here before the next begins, which gives three
 * things at once: resume after a crash, replay without AI, and a trail that shows tampering.
 */
export class Journal {
  private byKey = new Map<string, JournalEvent>();
  private tail: Promise<unknown> = Promise.resolve();

  private constructor(
    readonly incidentId: string,
    private store: JournalStore,
    readonly rows: JournalRow[],
    private onRow: (row: JournalRow) => void,
  ) {
    for (const r of rows) this.byKey.set(r.event.key, r.event);
  }

  static async open(incidentId: string, store: JournalStore, onRow: (row: JournalRow) => void = () => {}): Promise<Journal> {
    return new Journal(incidentId, store, await store.load(incidentId), onRow);
  }

  get<T extends JournalEvent["type"]>(type: T, key: string): Extract<JournalEvent, { type: T }> | undefined {
    const e = this.byKey.get(key);
    return e?.type === type ? (e as Extract<JournalEvent, { type: T }>) : undefined;
  }

  has(key: string): boolean {
    return this.byKey.has(key);
  }

  /** Writes an event unless its key is already recorded. Writes are strictly one after another. */
  write(event: JournalEvent): Promise<void> {
    const next = this.tail.then(async () => {
      if (this.byKey.has(event.key)) return;
      const body = {
        incidentId: this.incidentId,
        seq: this.rows.length,
        wall: Date.now(),
        event,
        prev: this.rows.at(-1)?.hash ?? START,
      };
      const row: JournalRow = { ...body, hash: await rowHash(body) };
      await this.store.append(row);
      this.rows.push(row);
      this.byKey.set(event.key, event);
      this.onRow(row);
    });
    this.tail = next.catch(() => {});
    return next;
  }
}

/** Recomputes every fingerprint. Returns the first row that does not fit, if any. */
export async function verifyChain(rows: JournalRow[]): Promise<{ ok: boolean; rows: number; brokenAt: number | null }> {
  let prev = START;
  for (const [i, row] of rows.entries()) {
    const { hash, ...body } = row;
    if (row.seq !== i || row.prev !== prev || (await rowHash(body)) !== hash) return { ok: false, rows: rows.length, brokenAt: i };
    prev = hash;
  }
  return { ok: true, rows: rows.length, brokenAt: null };
}
