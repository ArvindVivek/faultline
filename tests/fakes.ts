import type { Capture } from "../src/core/shop/live";
import type { Ask } from "../src/core/engine/ask";
import type { ShopPort, EngineDeps } from "../src/core/engine/engine";
import { Engine } from "../src/core/engine/engine";
import { Journal, type JournalStore } from "../src/core/engine/journal";
import { toView } from "../src/core/engine/view";
import { toChange } from "../src/core/faults";
import type { ChangeOp, Health, IncidentFacts, MemoryItem, RepairAction, RunResult, RunSpec } from "../src/core/types";
import type { StepId } from "../src/agents/contracts";

export const LEAK: ChangeOp = { t: "deploy", service: "cart", commit: "coupon-check" };
export const BANNER: ChangeOp = { t: "deploy", service: "gateway", commit: "holiday-banner" };
export const BANK: ChangeOp = { t: "bank", factor: 3 };
export const TIMEOUT: ChangeOp = { t: "setting", service: "payments", key: "bankTimeoutMs", from: 1500, to: 250 };
export const INDEX: ChangeOp = { t: "migration", name: "0042_tidy_indexes", up: "DROP", down: "CREATE" };

export const health = (failing: boolean, errorRate = failing ? 0.6 : 0): Health => ({
  from: 0,
  to: 8000,
  failing,
  routes: [
    { route: "browse", requests: 60, errorRate: 0, p95: 90, topError: null, failing: false },
    { route: "add_to_cart", requests: 20, errorRate: 0, p95: 10, topError: null, failing: false },
    { route: "checkout", requests: 20, errorRate, p95: 240, topError: failing ? "BANK_TIMEOUT" : null, failing },
  ],
});

export function facts(ops: ChangeOp[]): IncidentFacts {
  return {
    id: "FL-1",
    scenarioId: "test",
    title: "Test",
    openedAtWall: 0,
    detectedAt: 11_000,
    tapeEnd: 15_000,
    fingerprint: { route: "checkout", kind: "errors", error: "BANK_TIMEOUT", errorRate: 0.6, p95: 240 },
    health: health(true),
    baseline: health(false),
    changes: ops.map((op, i) => toChange(`c${i + 1}`, 5000 + i * 1000, op)),
    nodes: [],
    tape: [],
  };
}

export const capture = (ops: ChangeOp[], customerText?: string): Capture => ({
  facts: facts(ops),
  records: [],
  logs: customerText ? [{ at: 6000, service: "payments", level: "info", text: "order paid", customerText }] : [],
  gauges: [],
  queries: [],
});

/** A pretend shop with a known truth: it fails when `breaks` says so for the changes present. */
export function fakeLab(breaks: (present: string[]) => boolean, heals: (r: RepairAction[]) => boolean = () => true) {
  const ran: string[] = [];
  const lab = async (f: IncidentFacts, spec: RunSpec): Promise<RunResult> => {
    ran.push(spec.id);
    const present = f.changes.map((c) => c.id).filter((id) => !spec.omit.includes(id));
    const mid = breaks(present);
    const failed = spec.repair ? !heals(spec.repair) : breaks([...present, ...(spec.secondPass?.apply ?? [])]);
    return { spec, failed, fingerprint: failed ? f.fingerprint : null, midFailed: mid, series: [], requests: 10, wallMs: 1 };
  };
  return { lab, ran };
}

export function fakeShop(opts: { canaryHealthy?: boolean; fixed?: boolean } = {}) {
  const { canaryHealthy = true, fixed = true } = opts;
  const did: string[] = [];
  const shop: ShopPort = {
    canary: async (_k, _a, _c, p) => void did.push(`canary ${p}`),
    promote: async () => void did.push("promote"),
    undo: async () => void did.push("undo"),
    direct: async () => void did.push("direct"),
    observe: async () => ({ canary: health(!canaryHealthy), stable: health(true), all: health(!fixed) }),
  };
  return { shop, did };
}

export function store(): JournalStore & { rows: Awaited<ReturnType<JournalStore["load"]>> } {
  const rows: Awaited<ReturnType<JournalStore["load"]>> = [];
  return { rows, load: async () => structuredClone(rows), append: async (r) => void rows.push(structuredClone(r)) };
}

export const notes = (items: MemoryItem[] = []) => ({ items, list: async () => items, save: async (m: MemoryItem) => void items.push(m) });

export const noAi: Ask = async () => null;
export const say = (answers: Partial<Record<StepId, unknown>>): Ask => async (step) =>
  answers[step] === undefined ? null : { output: answers[step] as never, source: "recorded" };

export async function play(over: Partial<EngineDeps> & { ops?: ChangeOp[]; breaks?: (p: string[]) => boolean } = {}, s = store()) {
  const journal = await Journal.open("FL-1", s);
  const { lab } = fakeLab(over.breaks ?? ((p) => p.includes("c1")));
  await new Engine({
    capture: capture(over.ops ?? [LEAK, BANNER]),
    lab,
    ask: noAi,
    shop: fakeShop().shop,
    memory: notes(),
    decision: async () => "approve",
    pace: async () => {},
    ...over,
    journal,
  }).run();
  return toView(journal.rows)!;
}
