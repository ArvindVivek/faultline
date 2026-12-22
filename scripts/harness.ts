/** Runs whole incidents in Node with the same engine the browser uses. */
import type { JournalRow, MemoryItem, RunSpec, Scenario, IncidentFacts } from "../src/core/types";
import { Engine, type EngineDeps, type ShopPort } from "../src/core/engine/engine";
import type { Ask } from "../src/core/engine/ask";
import { Journal, type JournalStore } from "../src/core/engine/journal";
import { toView } from "../src/core/engine/view";
import { runSpec } from "../src/core/lab/run";
import { GIVE_UP_MS, LiveShop, type Capture } from "../src/core/shop/live";
import { freshDb } from "./node-db";

export function memoryJournal(): JournalStore & { rows: Map<string, JournalRow[]> } {
  const rows = new Map<string, JournalRow[]>();
  return {
    rows,
    load: async (id) => [...(rows.get(id) ?? [])],
    append: async (r) => void rows.set(r.incidentId, [...(rows.get(r.incidentId) ?? []), structuredClone(r)]),
  };
}

export function memoryNotes(items: MemoryItem[] = []) {
  return { items, list: async () => items, save: async (m: MemoryItem) => void items.splice(0, items.length, m, ...items.filter((x) => x.id !== m.id)) };
}

/** Breaks a fresh shop and waits for the alarm. Null when the shop copes. */
export async function breakShop(s: Scenario): Promise<{ shop: LiveShop; capture: Capture } | null> {
  const shop = new LiveShop(await freshDb(), s);
  while (shop.now < GIVE_UP_MS) {
    const capture = await shop.second();
    if (capture) return { shop, capture };
  }
  return null;
}

export function shopPort(shop: LiveShop): ShopPort {
  return {
    canary: (k, a, c, p) => shop.canary(k, a, c, p),
    promote: (k) => shop.promote(k),
    undo: (k) => shop.undo(k),
    direct: (k, a, c) => shop.direct(k, a, c),
    observe: async (ms) => {
      const until = shop.now + ms;
      while (shop.now < until) await shop.second();
      return { canary: shop.fleetHealth("canary", ms), stable: shop.fleetHealth("stable", ms), all: shop.health() };
    },
  };
}

export async function nodeLab(facts: IncidentFacts, spec: RunSpec) {
  const db = await freshDb();
  try {
    return await runSpec(db, facts, spec);
  } finally {
    await db.close();
  }
}

export async function runIncident(s: Scenario, id: string, ask: Ask, extra: Partial<EngineDeps> = {}) {
  const broken = await breakShop(s);
  if (!broken) return null;
  broken.capture.facts.id = id;
  broken.capture.facts.openedAtWall = Date.now();
  const store = memoryJournal();
  const journal = await Journal.open(id, store);
  await new Engine({
    journal,
    capture: broken.capture,
    lab: nodeLab,
    ask,
    shop: shopPort(broken.shop),
    memory: memoryNotes(),
    decision: async () => "approve",
    pace: async () => {},
    ...extra,
  }).run();
  return { view: toView(journal.rows)!, capture: broken.capture, rows: journal.rows, shop: broken.shop };
}
