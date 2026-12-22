/**
 * A pretend client for building and photographing the screens. It plays written-by-hand incidents
 * on timers. Every number in this file is made up, and the shell shows a "Mock data" label.
 *
 * Address options, with ?mock=1:
 *   scene=empty | booting | unsupported | breaking | investigate | experiments | verdicts |
 *         approval | rollout | resolved | declined | rolled_back | unproven | stopped |
 *         thinking | second_look
 *   speed=4   plays faster
 */
import type { IncidentView, JournalEvent, JournalRow, LiveTick, MemoryItem, RouteId, Scenario } from "@/core/types";
import { exampleView } from "@/components/example/reduce";
import { appendRow, buildScript, exampleHealth, exampleNodes, noise, playAll, type ScriptOptions, type Step, type Story } from "@/components/example/script";
import { INDEX, LEAK, SECOND_LOOK, UNPROVEN } from "@/components/example/stories";
import type { BenchData, FaultlineClient, PracticeData } from "./client-types";
import type { ClientStore } from "./faultline-context";

const TICK = 250;
/** While the outage builds up, the pretend shop clock runs this many times faster. */
const BUILD_UP = 9;

type Scene =
  | "empty" | "booting" | "unsupported" | "breaking" | "investigate" | "experiments" | "verdicts"
  | "approval" | "rollout" | "resolved" | "declined" | "rolled_back" | "unproven" | "stopped" | "coped" | "home" | "thinking" | "second_look";

const STOPS: Partial<Record<Scene, (e: JournalEvent) => boolean>> = {
  investigate: (e) => e.type === "agent_finished" && e.answer.agent === "changes",
  experiments: (e) => e.type === "run_finished" && e.result.spec.id === "putback:c3:0",
  verdicts: (e) => e.type === "verdict" && e.theoryId === "t3",
  approval: (e) => e.type === "approval_needed",
  rollout: (e) => e.type === "rollout_step" && e.percent === 50,
  thinking: (e) => e.type === "agent_started" && e.agent === "lead_revised",
  second_look: (e) => e.type === "verdict" && e.theoryId === "r1",
  stopped: (e) => e.type === "run_finished" && e.result.spec.id === "isolation:c1:1",
};

function finished(story: Story, o: ScriptOptions): IncidentView {
  const view = exampleView(playAll(buildScript(story, o), o.id, o.wall));
  if (!view) throw new Error("mock story has no opening event");
  return view;
}

function pastIncidents(now: number): IncidentView[] {
  const hour = 3_600_000;
  return [
    finished(LEAK, { id: "FL-3", wall: now - 2 * hour, source: "cached", hostile: true }),
    finished(UNPROVEN, { id: "FL-2", wall: now - 26 * hour, ending: "unproven", source: "live" }),
    finished(INDEX, { id: "FL-1", wall: now - 28 * hour, source: "rules" }),
  ];
}

function pastMemory(now: number): MemoryItem[] {
  return [
    {
      id: "m2",
      incidentId: "FL-3",
      learnedAtWall: now - 7_200_000,
      fingerprint: LEAK.fingerprint,
      cause: [{ op: "deploy", service: "payments", detail: "A deploy that takes a database connection and does not give it back" }],
      repairTitle: LEAK.repair.title,
      timesSeen: 2,
    },
    {
      id: "m1",
      incidentId: "FL-1",
      learnedAtWall: now - 100_800_000,
      fingerprint: INDEX.fingerprint,
      cause: [{ op: "migration", service: "postgres", detail: "An index on the stock table was removed" }],
      repairTitle: INDEX.repair.title,
      timesSeen: 1,
    },
  ];
}

export function createMockStore(search: string): ClientStore {
  const params = new URLSearchParams(search);
  const scene = (params.get("scene") ?? "home") as Scene;
  const rate = Number(params.get("speed") ?? 1) || 1;

  let listeners: (() => void)[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  let shopNow = 24_000;
  let story: Story | null = null;
  let steps: Step[] = [];
  let next = 0;
  let waited = 0;
  let rows: JournalRow[] = [];
  let past: IncidentView[] = [];
  let id = "FL-4";
  let count = 3;
  let level = 0; // how broken the live shop is, 0 to 1
  let canary = 0;
  let shownRecent = 9000;

  const set = (patch: Partial<FaultlineClient>) => {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  };

  const publish = () => {
    const view = exampleView(rows);
    const open = view?.outcome === "open" ? view : null;
    set({ active: open, incidents: view ? [view, ...past] : past, engine: open ? (state.engine === "stopped" ? "stopped" : "running") : "idle" });
  };

  const emit = (event: JournalEvent) => {
    rows = appendRow(rows, id, Date.now(), event);
    if (event.type === "rollout_step" && event.ok) canary = event.percent;
    if (event.type === "rolled_back") canary = 0;
  };

  const readTick = (): LiveTick => {
    const s = story;
    const bad = s && level > 0.15 ? { ...s.fingerprint, errorRate: s.fingerprint.errorRate * level, p95: s.fingerprint.p95 * (0.4 + level * 0.6) } : null;
    const wobble = (v: number, k: number) => v * (0.94 + noise(shopNow / 1000 + k) * 0.12);
    const health = exampleHealth(bad, shopNow - 10_000, shopNow);
    const routes: RouteId[] = ["browse", "browse", "browse", "browse", "add_to_cart", "add_to_cart", "checkout"];
    return {
      now: shopNow,
      health: { ...health, routes: health.routes.map((r, i) => ({ ...r, p95: wobble(r.p95, i), errorRate: wobble(r.errorRate, i + 4) })) },
      nodes: exampleNodes(bad).map((n, i) => ({ ...n, p95: wobble(n.p95, i + 9), callsPerSec: wobble(n.callsPerSec, i + 20) })),
      gauge: { at: shopNow, pools: { cart: 2, inventory: 3, payments: s?.cause.includes("c1") && s !== INDEX ? Math.min(10, 2 + Math.round(level * 8)) : 2 }, gatewayMemoryMb: 212 },
      series: Array.from({ length: Math.min(60, Math.floor(shopNow / 1000)) }, (_, i) => {
        const at = shopNow - (Math.min(60, Math.floor(shopNow / 1000)) - i) * 1000;
        const into = s ? Math.max(0, Math.min(1, (at - s.breaksAt) / 7000)) : 0;
        return { at, perSec: 20 + noise(at) * 4, errorRate: into * (s?.fingerprint.errorRate ?? 0) * (0.8 + noise(at + 2) * 0.4), p95: 90 + into * 900 };
      }),
      recent: Array.from({ length: 14 }, (_, i) => {
        const n = shownRecent - i;
        const route = routes[Math.floor(noise(n) * routes.length)] ?? "browse";
        const fails = bad !== null && bad.route === route && bad.error !== null && noise(n + 0.5) < bad.errorRate * 1.4;
        const usual = route === "checkout" ? 190 : route === "browse" ? 48 : 70;
        const slow = bad !== null && bad.route === route ? bad.p95 * 0.7 : usual;
        return { id: n, route, ok: !fails, ms: Math.round((fails ? 2004 : slow) * (0.8 + noise(n + 1) * 0.5)), ...(fails && bad?.error ? { error: bad.error } : {}) };
      }),
      changes: s ? s.changes.filter((c) => c.at <= shopNow) : [],
      canaryPercent: canary,
      scenarioId: s?.scenarioId ?? null,
    };
  };

  const step = () => {
    if (state.status !== "ready") return;
    const passed = TICK * rate;
    shopNow += state.breaking ? passed * BUILD_UP : passed;
    shownRecent += 1;
    if (story) {
      if (state.breaking) level = Math.max(0, Math.min(1, (shopNow - story.breaksAt) / 8000));
      else if (canary > 0) level = Math.max((100 - canary) / 100, level - 0.12);
      if (canary === 100 && level < 0.1) level = 0;
    }
    if (state.breaking && story && shopNow >= story.detectedAt) {
      state = { ...state, breaking: false, engine: "running" };
      next = 0;
      waited = 0;
    }
    if (state.engine === "running" && !state.breaking && next < steps.length) {
      waited += passed;
      let moved = false;
      for (let s = steps[next]; s && waited >= s.wait; s = steps[next]) {
        const gate = rows.at(-1)?.event.type === "approval_needed";
        if (gate) break;
        waited -= s.wait;
        emit(s.event);
        next += 1;
        moved = true;
      }
      if (moved) publish();
    }
    set({ tick: readTick() });
  };

  const begin = (s: Story, o: Partial<ScriptOptions> = {}) => {
    const open = exampleView(rows);
    if (open) past = [open, ...past];
    count += 1;
    id = `FL-${count}`;
    story = s;
    steps = buildScript(s, { id, wall: Date.now(), memory: s === LEAK && past.length ? "FL-3" : undefined, ...o });
    next = 0;
    rows = [];
    level = 0;
    canary = 0;
    shopNow = 0;
  };

  const answerApproval = (ok: boolean) => {
    const repairId = story?.repair.id ?? "r1";
    if (ok) {
      while (steps[next] && steps[next]?.event.type !== "approved") next += 1;
      const s = steps[next];
      if (s) emit(s.event);
      next += 1;
    } else {
      emit({ type: "declined", key: "declined", repairId });
      emit({ type: "closed", key: "closed", outcome: "needs_person", summary: "The cause is proven. The repair was declined, so the live shop was not changed and is still failing." });
      next = steps.length;
    }
    waited = 0;
    publish();
  };

  let state: FaultlineClient = {
    status: scene === "unsupported" ? "unsupported" : "booting",
    statusNote: scene === "unsupported" ? "This browser cannot run a database inside a page." : "Starting Postgres in your browser",
    tick: null,
    active: null,
    incidents: [],
    memory: [],
    engine: "idle",
    breaking: false,
    breakShop(scenario: Scenario) {
      begin(scenario.faults.length > 1 ? SECOND_LOOK : scenario.faults.includes("missing_index") ? INDEX : LEAK, { hostile: scenario.hostileNote });
      set({ breaking: true, engine: "idle", active: null, incidents: past, tick: readTick() });
    },
    approve: () => answerApproval(true),
    decline: () => answerApproval(false),
    stopEngine: () => set({ engine: "stopped" }),
    resumeEngine() {
      state = { ...state, engine: "running" };
      emit({ type: "resumed", key: `resumed:${rows.length}`, skipped: rows.length });
      publish();
    },
    recheck: async (incidentId) => {
      await new Promise((r) => setTimeout(r, 2200));
      const runs = state.incidents.find((i) => i.id === incidentId)?.runs.length ?? 0;
      return { same: true, runs, matchingRuns: runs, wallMs: 2200 };
    },
    verify: async (incidentId) => {
      await new Promise((r) => setTimeout(r, 300));
      return { ok: true, rows: state.incidents.find((i) => i.id === incidentId)?.rows.length ?? 0, brokenAt: null };
    },
    clearAll: async () => {
      past = [];
      rows = [];
      steps = [];
      story = null;
      level = 0;
      canary = 0;
      set({ memory: [], incidents: [], active: null, engine: "idle", breaking: false });
    },
  };

  const boot = () => {
    if (state.status !== "booting") return; // React may subscribe twice while developing
    if (scene === "booting") return;
    if (scene !== "empty") {
      past = pastIncidents(Date.now());
      state = { ...state, memory: pastMemory(Date.now()) };
    }
    state = { ...state, status: "ready", statusNote: "", incidents: past };
    if (scene === "home" || scene === "empty" || scene === "coped") {
      set({ tick: readTick(), statusNote: scene === "coped" ? "The shop coped with that one. Nothing failed for long enough to raise the alarm." : "" });
      return;
    }
    const ending = scene === "declined" || scene === "rolled_back" || scene === "unproven" ? scene : "resolved";
    const s = scene === "unproven" ? UNPROVEN : scene === "thinking" || scene === "second_look" ? SECOND_LOOK : LEAK;
    begin(s, { ending, hostile: true, wall: Date.now() - 60_000 });
    if (scene === "breaking") {
      shopNow = 20_000;
      set({ breaking: true, tick: readTick() });
      return;
    }
    shopNow = s.detectedAt + 20_000;
    level = scene === "resolved" ? 0 : 1;
    rows = playAll(steps, id, Date.now() - 60_000, STOPS[scene]);
    // Frozen scenes never move on by themselves, so a photo of them is always the same.
    next = scene === "approval" ? rows.length : steps.length;
    if (scene === "resolved") canary = 100;
    if (scene === "rollout") canary = 50;
    if (scene === "stopped") {
      state = { ...state, engine: "stopped" };
      next = rows.length;
    }
    state = { ...state, tick: readTick() };
    publish();
  };

  return {
    getSnapshot: () => state,
    subscribe(l) {
      listeners = [...listeners, l];
      if (listeners.length === 1) {
        if (state.status === "booting") setTimeout(boot, scene === "home" ? 700 : 80);
        timer = setInterval(step, TICK);
      }
      return () => {
        listeners = listeners.filter((x) => x !== l);
        if (listeners.length === 0 && timer) clearInterval(timer);
      };
    },
  };
}

// ---------------------------------------------------------------- made-up results, mock only

export const MOCK_BENCH: BenchData = {
  generatedAt: "2026-12-21T12:00:00Z",
  note: "Made-up rows for checking the layout.",
  methods: [
    { id: "faultline", name: "Faultline", what: "Agents suggest, experiments decide" },
    { id: "agent", name: "One AI, no experiments", what: "The same model reads the same evidence and answers" },
    { id: "latest", name: "Blame the last change", what: "A simple rule" },
  ],
  rows: [
    { drillId: "d1", title: "Checkout dies after a banner deploy", truth: ["Payments keeps database connections"], combined: false, results: { faultline: "right", agent: "right", latest: "wrong" } },
    { drillId: "d2", title: "Slow shelves", truth: ["Stock index removed"], combined: false, results: { faultline: "right", agent: "right", latest: "wrong" } },
    { drillId: "d3", title: "Two small things", truth: ["Smaller payment pool", "Traffic went up"], combined: true, results: { faultline: "right", agent: "wrong", latest: "wrong" } },
    { drillId: "d4", title: "The bank is slow", truth: ["Bank answers slowly"], combined: false, results: { faultline: "unsure", agent: "wrong", latest: "wrong" } },
  ],
};

export const MOCK_PRACTICE: PracticeData = {
  generatedAt: "2026-12-21T12:00:00Z",
  note: "Made-up rows for checking the layout.",
  drills: [
    { id: "p1", title: "Leak hidden behind a label deploy", faults: ["connection_leak"], decoys: ["label_deploy"], accepted: true, why: "It fails, and removing the leak fixes it." },
    { id: "p2", title: "Small pool on a quiet day", faults: ["small_pool"], decoys: [], accepted: false, why: "The shop never failed, so there is nothing to solve." },
    { id: "p3", title: "Sale traffic with fewer payment connections", faults: ["traffic_spike", "smaller_payment_pool"], decoys: ["log_setting"], accepted: true, why: "It fails only when both are present." },
  ],
  versions: [
    { id: "v1", parent: null, lesson: "Starting instructions", kept: true, fixed: 0, broke: 0, score: 11, total: 20, reason: "The starting point." },
    { id: "v2", parent: "v1", lesson: "Check what each connection pool is holding before blaming a deploy.", kept: true, fixed: 3, broke: 0, score: 14, total: 20, reason: "More drills right and none lost." },
    { id: "v3", parent: "v2", lesson: "Always suspect the database first.", kept: false, fixed: 2, broke: 4, score: 12, total: 20, reason: "It broke more drills than it fixed." },
    { id: "v4", parent: "v2", lesson: "When one change is not enough, test two together.", kept: true, fixed: 2, broke: 0, score: 16, total: 20, reason: "More drills right and none lost." },
  ],
};
