import type { Ask, Recordings } from "@/core/engine/ask";
import { firstOf, recorded } from "@/core/engine/ask";
import { Engine, type ShopPort } from "@/core/engine/engine";
import { Journal } from "@/core/engine/journal";
import type { Health } from "@/core/types";
import lessons from "@/data/lessons.json";
import type { FromEngine, LabCall, LabReply, ShopCall, ShopReply, ToEngine } from "./messages";
import { journalStore, loadCapture, memoryStore } from "./storage";

/** Runs one incident. It can be terminated at any moment: a new one carries on from the journal. */
const post = (m: FromEngine) => self.postMessage(m);

let decide: (a: "approve" | "decline") => void = () => {};
const decision = new Promise<"approve" | "decline">((r) => (decide = r));

let goAhead: () => void = () => {};
const reached = new Promise<void>((r) => (goAhead = r));

/** Asks over a port and waits for the reply with the same id. */
function caller<Call extends { id: number }, Reply extends { id: number; error?: string }>(port: MessagePort) {
  let last = 0;
  const waiting = new Map<number, { ok: (r: Reply) => void; no: (e: Error) => void }>();
  port.onmessage = (e: MessageEvent<Reply>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error) w?.no(new Error(e.data.error));
    else w?.ok(e.data);
  };
  return (call: Omit<Call, "id">) =>
    new Promise<Reply>((ok, no) => {
      const id = ++last;
      waiting.set(id, { ok, no });
      port.postMessage({ ...call, id });
    });
}

function remoteShop(port: MessagePort): ShopPort {
  const call = caller<ShopCall, ShopReply>(port) as (c: Record<string, unknown>) => Promise<ShopReply>;
  return {
    // The engine is far ahead of the reader, so the live shop heals only when the story gets there.
    canary: async (key, actions, changes, percent) => void (await reached, await call({ do: "canary", key, actions, changes, percent })),
    promote: async (key) => void (await call({ do: "promote", key })),
    undo: async (key) => void (await call({ do: "undo", key })),
    direct: async (key, actions, changes) => void (await reached, await call({ do: "direct", key, actions, changes })),
    observe: async (ms) => (await call({ do: "observe", ms })).health as { canary: Health; stable: Health; all: Health },
  };
}

/** Asks our own server, which answers from saved answers or, within a small budget, from Claude. */
const server: Ask = async (step, input) => {
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ step, input }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) return null;
  return (await res.json()) as Awaited<ReturnType<typeof server>> as never;
};

const recordings = recorded(async () => (await (await fetch("/recordings.json")).json()) as Recordings);

self.onmessage = async (e: MessageEvent<ToEngine>) => {
  const m = e.data;
  if (m.type === "decision") return decide(m.answer);
  if (m.type === "go_ahead") return goAhead();
  try {
    const capture = await loadCapture(m.incidentId);
    if (!capture) throw new Error(`no capture saved for ${m.incidentId}`);
    const lab = caller<LabCall, LabReply>(m.lab);
    await new Engine({
      journal: await Journal.open(m.incidentId, journalStore, (row) => post({ type: "row", row })),
      capture,
      lab: async (facts, spec) => (await lab({ facts, spec })).result!,
      ask: firstOf(recordings, server),
      shop: remoteShop(m.shop),
      memory: memoryStore,
      decision: () => decision,
      pace: (ms) => new Promise((r) => setTimeout(r, ms)),
      lessons,
    }).run();
    post({ type: "finished" });
  } catch (err) {
    post({ type: "error", message: String(err) });
  }
};
