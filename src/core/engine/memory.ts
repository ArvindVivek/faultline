import type { Change, IncidentFacts, MemoryItem } from "../types";
import { sameFailure } from "../shop/health";

export interface MemoryStore {
  list(): Promise<MemoryItem[]>;
  save(item: MemoryItem): Promise<void>;
}

const describe = (c: Change): MemoryItem["cause"][number] => ({ op: c.op.t, service: c.service, detail: detail(c) });

function detail(c: Change): string {
  if (c.op.t === "deploy") return c.op.commit;
  if (c.op.t === "setting") return c.op.key;
  if (c.op.t === "migration") return c.op.name;
  return c.op.t;
}

const same = (a: MemoryItem["cause"][number], b: MemoryItem["cause"][number]) =>
  a.op === b.op && a.service === b.service && a.detail === b.detail;

/**
 * Finds a past incident with the same shape whose cause is present again. The result is only a
 * theory to test first. It never counts as proof.
 */
export function recall(facts: IncidentFacts, items: MemoryItem[]): { item: MemoryItem; suspects: string[] } | null {
  for (const item of items) {
    if (!sameFailure(item.fingerprint, facts.fingerprint)) continue;
    const suspects = item.cause.map((k) => facts.changes.find((c) => same(describe(c), k))?.id);
    if (suspects.every((s) => s !== undefined)) return { item, suspects };
  }
  return null;
}

/** Only called after a cause is proven and the live shop has recovered. */
export async function learn(store: MemoryStore, facts: IncidentFacts, cause: string[], repairTitle: string): Promise<{ item: MemoryItem; again: boolean }> {
  const described = facts.changes.filter((c) => cause.includes(c.id)).map(describe);
  const known = (await store.list()).find((m) => m.cause.length === described.length && m.cause.every((k) => described.some((d) => same(d, k))));
  const item: MemoryItem = known
    ? { ...known, timesSeen: known.timesSeen + 1, repairTitle, fingerprint: facts.fingerprint }
    : { id: `m-${facts.id}`, incidentId: facts.id, learnedAtWall: Date.now(), fingerprint: facts.fingerprint, cause: described, repairTitle, timesSeen: 1 };
  await store.save(item);
  return { item, again: known !== undefined };
}
