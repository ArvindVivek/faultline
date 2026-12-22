import type { PGlite } from "@electric-sql/pglite";
import { GIVE_UP_MS, LiveShop } from "@/core/shop/live";
import { freshDb } from "./browser-db";
import type { FromShop, ShopCall, ShopReply, ToShop } from "./messages";

/** The live shop. Its clock runs four times faster than the wall clock, so an outage unfolds in seconds. */
const STEP_MS = 250;

const post = (m: FromShop) => self.postMessage(m);
let shop: LiveShop | null = null;
let db: PGlite | null = null;
let current = 0;
let looping: Promise<void> = Promise.resolve();
const watchers: { until: number; ready: () => void }[] = [];

async function start(m: Extract<ToShop, { type: "start" }>): Promise<void> {
  current = m.run;
  shop = null;
  const previous = db;
  const next = await freshDb();
  if (current !== m.run) return void next.close();
  db = next;
  // The old shop finishes its current second first, so nothing asks a closed database.
  const ended = looping;
  void ended.then(() => previous?.close()).catch(() => {});
  const s = new LiveShop(next, m.scenario);
  if (m.fastForwardTo) while (s.now < m.fastForwardTo) await s.second();
  if (m.repaired) await s.direct(m.repaired.key, m.repaired.actions, m.repaired.changes);
  if (current !== m.run) return;
  shop = s;
  post({ type: "ready", run: m.run });
  looping = loop(s, m.run, m.scenario !== null && !m.fastForwardTo);
}

async function loop(s: LiveShop, run: number, watching: boolean): Promise<void> {
  while (current === run) {
    const began = performance.now();
    const capture = await s.second();
    if (current !== run) return;
    post({ type: "tick", run, tick: s.tick() });
    if (capture && watching) {
      watching = false;
      post({ type: "capture", run, capture });
    }
    if (watching && s.now >= GIVE_UP_MS) {
      watching = false;
      post({ type: "coped", run });
    }
    for (const w of watchers.splice(0)) {
      if (s.now >= w.until) w.ready();
      else watchers.push(w);
    }
    await new Promise((r) => setTimeout(r, Math.max(0, STEP_MS - (performance.now() - began))));
  }
}

async function answer(call: ShopCall): Promise<ShopReply> {
  while (!shop) await new Promise((r) => setTimeout(r, 50));
  const s = shop;
  switch (call.do) {
    case "canary":
      await s.canary(call.key, call.actions, call.changes, call.percent);
      break;
    case "promote":
      await s.promote(call.key);
      break;
    case "undo":
      await s.undo(call.key);
      break;
    case "direct":
      await s.direct(call.key, call.actions, call.changes);
      break;
    case "observe": {
      const until = s.now + call.ms;
      await new Promise<void>((ready) => watchers.push({ until, ready }));
      return { id: call.id, health: { canary: s.fleetHealth("canary", call.ms), stable: s.fleetHealth("stable", call.ms), all: s.health() } };
    }
  }
  return { id: call.id };
}

self.onmessage = (e: MessageEvent<ToShop>) => {
  const m = e.data;
  if (m.type === "start") {
    start(m).catch((err) => post({ type: "error", message: String(err) }));
    return;
  }
  const { port } = m;
  port.onmessage = (ev: MessageEvent<ShopCall>) => {
    answer(ev.data).then(
      (reply) => port.postMessage(reply),
      (err) => port.postMessage({ id: ev.data.id, error: String(err) } satisfies ShopReply),
    );
  };
};
