import { onItsOwn, putBack, unrelated, untouched, without } from "@/core/lab/specs";
import { verifyChain } from "@/core/engine/journal";
import { toView } from "@/core/engine/view";
import { sameFailure } from "@/core/shop/health";
import type { Capture } from "@/core/shop/live";
import { SCENARIOS, composeScenario } from "@/core/scenarios";
import type { DecoyId, FaultId, JournalRow, Scenario } from "@/core/types";
import type { FromEngine, FromShop, ToEngine, ToShop } from "@/workers/messages";
import { allRows, clearAll, memoryStore, saveCapture, saveHistory } from "@/workers/storage";
import type { FaultlineClient, RecheckResult } from "./client-types";
import type { ClientStore } from "./faultline-context";
import { LabPool, benchCount } from "./lab-pool";

const SCENARIO_KEY = "faultline:scenarios";
/** Incidents that came with the app. Everything after them was run by the visitor. */
export const SAMPLES = 7;

/**
 * The page's side of the system. It starts the shop, the lab and the engine in their own
 * workers, passes messages between them, and turns journal rows into what the screens show.
 */
export function createRealStore(): ClientStore {
  const listeners = new Set<() => void>();
  const rows = new Map<string, JournalRow[]>();
  let state: FaultlineClient;
  let started = false;

  let shop: Worker | null = null;
  let shopRun = 0;
  let pool: LabPool | null = null;
  let engine: Worker | null = null;

  const set = (patch: Partial<FaultlineClient>) => {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  };

  const activeId = () => state.incidents.find((i) => i.outcome === "open")?.id ?? null;

  function refresh(id: string): void {
    const view = toView(rows.get(id) ?? []);
    if (!view) return;
    const others = state.incidents.filter((i) => i.id !== id);
    const incidents = [view, ...others].sort((a, b) => number(b.id) - number(a.id));
    set({ incidents, active: incidents.find((i) => i.outcome === "open") ?? null });
  }

  // ------------------------------------------------------------ shop

  function startShop(m: Omit<Extract<ToShop, { type: "start" }>, "type" | "run">): void {
    if (!shop) {
      shop = new Worker("/engine/shop.worker.js", { type: "module" });
      shop.onmessage = (e: MessageEvent<FromShop>) => void onShop(e.data);
      shop.onerror = (e) => onShopError(e.message);
    }
    shop.postMessage({ type: "start", run: ++shopRun, ...m } satisfies ToShop);
  }

  function onShopError(message: string): void {
    console.error("shop:", message);
    if (state.status === "booting") {
      set({ status: "unsupported", statusNote: "This browser could not start the demo shop. A recent Chrome, Edge, Firefox or Safari on a computer works best." });
    }
  }

  async function onShop(m: FromShop): Promise<void> {
    if (m.type === "error") return onShopError(m.message);
    if (m.run !== shopRun) return;
    if (m.type === "ready") {
      set({ status: "ready", statusNote: "" });
      const open = activeId();
      if (open && !engine) startEngine(open);
    } else if (m.type === "tick") {
      set({ tick: m.tick });
    } else if (m.type === "coped") {
      set({ breaking: false, statusNote: "The shop coped with that one. Nothing failed for long enough to raise the alarm." });
    } else if (m.type === "capture") {
      const id = await openIncident(m.capture);
      set({ breaking: false });
      startEngine(id);
    }
  }

  async function openIncident(capture: Capture): Promise<string> {
    const next = Math.max(0, ...state.incidents.map((i) => number(i.id))) + 1;
    const id = `FL-${next}`;
    capture.facts.id = id;
    capture.facts.openedAtWall = Date.now();
    await saveCapture(id, capture);
    return id;
  }

  // ------------------------------------------------------------ engine

  function startEngine(incidentId: string): void {
    engine?.terminate();
    pool ??= new LabPool(benchCount());
    const shopLine = new MessageChannel();
    const labLine = new MessageChannel();
    shop!.postMessage({ type: "port", port: shopLine.port2 } satisfies ToShop, [shopLine.port2]);
    pool.serve(labLine.port2);
    engine = new Worker("/engine/engine.worker.js", { type: "module" });
    engine.onmessage = (e: MessageEvent<FromEngine>) => void onEngine(e.data);
    engine.onerror = (e) => onEngineStopped(e.message);
    engine.postMessage({ type: "start", incidentId, shop: shopLine.port1, lab: labLine.port1 } satisfies ToEngine, [shopLine.port1, labLine.port1]);
    set({ engine: "running" });
  }

  function onEngineStopped(message: string): void {
    console.error("engine:", message);
    engine?.terminate();
    engine = null;
    set({ engine: "stopped" });
  }

  async function onEngine(m: FromEngine): Promise<void> {
    if (m.type === "row") {
      const id = m.row.incidentId;
      rows.set(id, [...(rows.get(id) ?? []), m.row]);
      refresh(id);
    } else if (m.type === "error") {
      onEngineStopped(m.message);
    } else {
      engine?.terminate();
      engine = null;
      set({ engine: "idle", memory: await memoryStore.list() });
    }
  }

  // ------------------------------------------------------------ start of a visit

  async function boot(): Promise<void> {
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined" || typeof indexedDB === "undefined" || !crypto?.subtle) {
      set({ status: "unsupported", statusNote: "The demo shop needs a recent browser on a computer." });
      return;
    }
    set({ statusNote: "Starting Postgres and the shop in your browser" });
    if ((await allRows()).length === 0) await loadSamples();
    await readHistory();

    // An incident left open by a reload carries on: the same outage is rebuilt, then the engine resumes.
    const open = state.active;
    const scenario = open && findScenario(open.facts.scenarioId);
    if (!open || !scenario) return startShop({ scenario: null });
    const finished = open.repair && open.rollout.some((s) => s.percent === 100 && s.ok);
    startShop({
      scenario,
      fastForwardTo: open.facts.tapeEnd,
      ...(finished ? { repaired: { key: `${open.id}:${open.repair!.id}:direct`, actions: open.repair!.actions, changes: open.facts.changes } } : {}),
    });
  }

  /** Without it the app still works, only emptier. */
  async function loadSamples(): Promise<void> {
    try {
      await saveHistory((await (await fetch("/sample-history.json")).json()) as Parameters<typeof saveHistory>[0]);
    } catch (e) {
      console.warn("sample history:", e);
    }
  }

  async function readHistory(): Promise<void> {
    for (const r of await allRows()) rows.set(r.incidentId, [...(rows.get(r.incidentId) ?? []), r]);
    for (const id of rows.keys()) refresh(id);
    set({ memory: await memoryStore.list() });
  }

  async function recheck(id: string): Promise<RecheckResult> {
    const view = state.incidents.find((i) => i.id === id);
    if (!view) throw new Error("unknown incident");
    const began = performance.now();
    pool ??= new LabPool(benchCount());
    const cause = view.theories.find((t) => t.verdict?.status === "proven")?.suspects ?? view.theories[0]?.suspects ?? [];
    // The proof itself: every arm that the verdict rests on, run again from nothing.
    const specs = [...untouched(), ...without(cause), ...onItsOwn(cause, view.facts.changes), ...putBack(cause), ...unrelated()].filter((s) =>
      view.runs.some((r) => r.spec.id === s.id && r.result),
    );
    const results = await Promise.all(specs.map((s) => pool!.run(view.facts, s)));
    const matchingRuns = results.filter((r) => {
      const before = view.runs.find((x) => x.spec.id === r.spec.id)!.result!;
      return before.failed === r.failed && (!r.failed || sameFailure(before.fingerprint, r.fingerprint));
    }).length;
    return { same: matchingRuns === results.length, runs: results.length, matchingRuns, wallMs: Math.round(performance.now() - began) };
  }

  const decide = (answer: "approve" | "decline") => engine?.postMessage({ type: "decision", answer } satisfies ToEngine);

  state = {
    status: "booting",
    statusNote: "Starting",
    tick: null,
    active: null,
    incidents: [],
    memory: [],
    engine: "idle",
    breaking: false,
    breakShop(scenario) {
      if (state.status !== "ready" || state.breaking || activeId()) return;
      remember(scenario);
      set({ breaking: true, statusNote: "" });
      startShop({ scenario });
    },
    approve: () => decide("approve"),
    decline: () => decide("decline"),
    goAhead: () => engine?.postMessage({ type: "go_ahead" } satisfies ToEngine),
    stopEngine() {
      if (!engine) return;
      engine.terminate();
      engine = null;
      // Experiments the engine had asked for die with it.
      pool?.close();
      pool = null;
      set({ engine: "stopped" });
    },
    resumeEngine() {
      const id = activeId();
      if (id && !engine) startEngine(id);
    },
    recheck,
    verify: (id) => verifyChain(rows.get(id) ?? []),
    async reset() {
      engine?.terminate();
      engine = null;
      pool?.close();
      pool = null;
      await clearAll();
      rows.clear();
      await loadSamples();
      set({ incidents: [], active: null, memory: [], engine: "idle", breaking: false });
      await readHistory();
      startShop({ scenario: null });
    },
  };

  return {
    getSnapshot: () => state,
    subscribe(onChange) {
      listeners.add(onChange);
      if (!started) {
        started = true;
        boot().catch((e) => onShopError(String(e)));
      }
      return () => void listeners.delete(onChange);
    },
  };
}

const number = (id: string) => Number(id.replace(/\D/g, "")) || 0;

/** Home-made outages are remembered by their parts, so a reload can rebuild them. */
function remember(s: Scenario): void {
  if (SCENARIOS.some((x) => x.id === s.id)) return;
  const saved = JSON.parse(localStorage.getItem(SCENARIO_KEY) ?? "{}") as Record<string, unknown>;
  localStorage.setItem(SCENARIO_KEY, JSON.stringify({ ...saved, [s.id]: { faults: s.faults, decoys: s.decoys, note: s.hostileNote } }));
}

function findScenario(id: string): Scenario | null {
  const known = SCENARIOS.find((s) => s.id === id);
  if (known) return known;
  const saved = JSON.parse(localStorage.getItem(SCENARIO_KEY) ?? "{}") as Record<string, { faults: FaultId[]; decoys: DecoyId[]; note: boolean }>;
  const parts = saved[id];
  return parts ? composeScenario(parts.faults, parts.decoys, parts.note) : null;
}

