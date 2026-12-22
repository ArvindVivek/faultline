import type { PGlite } from "@electric-sql/pglite";
import type {
  Change,
  ChangeOp,
  Gauge,
  Health,
  IncidentFacts,
  LiveRequest,
  LiveTick,
  LogLine,
  NodeStat,
  RepairAction,
  RequestRecord,
  Scenario,
  ShopRequest,
} from "../types";
import { NODES } from "../types";
import { plan, toChange } from "../faults";
import { BASELINE } from "./baseline";
import { measureConditions } from "./conditions";
import { fingerprint, measureHealth, p95 } from "./health";
import { Traffic } from "./traffic";
import { World } from "./world";

/** The alarm needs this many failing seconds in a row, so one bad moment does not page anyone. */
const FAILING_SECONDS = 3;
/** Keep recording briefly after the alarm so the tape holds a full window of failure. */
const SETTLE_MS = 4000;
/** If nothing has failed by now, the shop coped. */
export const GIVE_UP_MS = 45_000;
const KEEP_MS = 60_000;

export interface Capture {
  facts: IncidentFacts;
  records: RequestRecord[];
  logs: LogLine[];
  gauges: Gauge[];
  queries: { name: string; sql: string; pages: number; plan: string; baselinePages: number }[];
}

/** The shop the visitor sees and breaks: endless traffic, a change log, and an alarm. */
export class LiveShop {
  readonly world: World;
  private traffic: Traffic;
  private records: RequestRecord[] = [];
  private shown: { at: number; request: LiveRequest } | null = null;
  private logs: LogLine[] = [];
  private gauges: Gauge[] = [];
  private tape: ShopRequest[] = [];
  private changes: { at: number; op: ChangeOp }[] = [];
  private pending: { at: number; op: ChangeOp }[] = [];
  private failingFor = 0;
  private detectedAt: number | null = null;
  private captured = false;
  /** Repair steps already done. */
  private applied = new Set<string>();

  constructor(
    db: PGlite,
    readonly scenario: Scenario | null,
    seed = 3,
  ) {
    this.world = new World(db, {
      onRequest: (r) => this.records.push(r),
      onLog: (l) => this.logs.push(l),
      onGauge: (g) => this.gauges.push(g),
    });
    if (scenario) {
      const { causes, decoys } = plan(scenario);
      this.pending = [...causes, ...decoys].sort((a, b) => a.at - b.at);
    }
    this.traffic = new Traffic({
      seed: scenario?.seed ?? seed,
      factorAt: (t) => {
        const spike = this.pending.find((p) => p.op.t === "traffic") ?? this.changes.find((p) => p.op.t === "traffic");
        return spike && spike.op.t === "traffic" && t >= spike.at ? spike.op.factor : 1;
      },
      hostileAfter: scenario?.hostileNote ? 6000 : null,
    });
  }

  get now(): number {
    return this.world.clock.now;
  }

  /** Runs one second of shop time. Returns the incident capture on the second it is ready. */
  async second(): Promise<Capture | null> {
    const end = Math.round(this.now / 1000) * 1000 + 1000;
    while (this.pending[0] && this.pending[0].at < end) {
      const change = this.pending.shift()!;
      this.changes.push(change);
      this.world.schedule([toChange("", change.at, change.op)]);
    }
    const arrivals = this.traffic.until(end);
    if (!this.captured) this.tape.push(...arrivals);
    this.world.send(arrivals);
    await this.world.runUntil(end);
    this.forget();
    return this.watch();
  }

  health(window?: number): Health {
    return measureHealth(this.records, this.now, window);
  }

  /** Health of one side of a gradual rollout. */
  fleetHealth(fleet: "stable" | "canary", window: number): Health {
    return measureHealth(this.records.filter((r) => r.fleet === fleet), this.now, window);
  }

  private watch(): Capture | null {
    if (!this.scenario || this.captured) return null;
    if (this.detectedAt === null) {
      this.failingFor = this.health().failing ? this.failingFor + 1 : 0;
      if (this.failingFor < FAILING_SECONDS) return null;
      this.detectedAt = this.now;
    }
    if (this.now < this.detectedAt + SETTLE_MS) return null;
    this.captured = true;
    return this.capture();
  }

  private capture(): Capture {
    const health = this.health();
    const seen = [
      ...this.changes.filter((c) => c.op.t !== "traffic" && c.op.t !== "bank"),
      ...measureConditions(this.tape, this.records, this.now),
    ].sort((a, b) => a.at - b.at);
    const s = this.scenario!;
    const facts: IncidentFacts = {
      id: "",
      scenarioId: s.id,
      title: s.title,
      openedAtWall: 0,
      detectedAt: this.detectedAt!,
      tapeEnd: this.now,
      // The alarm needs a failing window, but it may recover between crashes: describe the worst one.
      fingerprint: fingerprint(health) ?? fingerprint(measureHealth(this.records, this.detectedAt!))!,
      health,
      baseline: BASELINE.health,
      changes: seen.map((c, i) => toChange(`c${i + 1}`, c.at, c.op)),
      nodes: this.nodes(),
      tape: this.tape,
    };
    return {
      facts,
      records: this.records,
      logs: this.logs,
      gauges: this.gauges,
      queries: [...this.world.queryCosts].map(([name, q]) => ({
        name,
        sql: q.sql,
        pages: q.pages,
        plan: q.plan,
        baselinePages: BASELINE.pages[name] ?? q.pages,
      })),
    };
  }

  nodes(window = 5000): NodeStat[] {
    const from = this.now - window;
    const spans = this.records.filter((r) => r.end > from).flatMap((r) => r.spans);
    return NODES.map((node) => {
      const own = spans.filter((s) => s.node === node);
      return {
        node,
        callsPerSec: Math.round((own.length / (Math.min(window, Math.max(this.now, 1000)) / 1000)) * 10) / 10,
        p95: p95(own.map((s) => s.ms)),
        errorRate: own.length ? own.filter((s) => s.error).length / own.length : 0,
        baselineP95: BASELINE.nodes[node],
      };
    });
  }

  tick(): LiveTick {
    const now = this.now;
    const { settings } = this.world.config;
    const series: LiveTick["series"] = [];
    for (let t = Math.max(0, now - 40_000); t < now; t += 1000) {
      const bucket = this.records.filter((r) => r.end > t && r.end <= t + 1000);
      series.push({
        at: t + 1000,
        perSec: bucket.length,
        errorRate: bucket.length ? bucket.filter((r) => !r.ok).length / bucket.length : 0,
        p95: p95(bucket.map((r) => r.end - r.at)),
      });
    }
    return {
      now,
      health: this.health(),
      nodes: this.nodes(),
      gauge: this.world.gauge(),
      series,
      recent: this.records.slice(-14).map(toLiveRequest),
      sample: this.sample(),
      logs: this.logs.flatMap((l, i) => (l.at > now - 40_000 && l.level !== "info" ? [{ id: l.at * 1000 + i, at: l.at, service: l.service, level: l.level, text: l.text }] : [])).slice(-12),
      poolSizes: { cart: settings.cart.poolSize, inventory: settings.inventory.poolSize, payments: settings.payments.poolSize },
      queries: [...this.world.queryCosts].map(([name, q]) => ({ name, pages: q.pages, baselinePages: BASELINE.pages[name] ?? q.pages, plan: q.plan })),
      changes: this.changes.map((c, i) => toChange(`c${i + 1}`, c.at, c.op)),
      canaryPercent: this.world.canaryPercent,
      scenarioId: this.scenario?.id ?? null,
    };
  }

  /** A failed request first, else the one with the most steps. It changes every four seconds, slow enough to read. */
  private sample(): LiveRequest | null {
    if (this.shown && this.now - this.shown.at < 4000) return this.shown.request;
    const recent = this.records.slice(-20);
    const pick = recent.findLast((r) => !r.ok && r.spans.length > 1) ?? recent.reduce<RequestRecord | null>((best, r) => (r.spans.length > (best?.spans.length ?? 0) ? r : best), null);
    if (pick) this.shown = { at: this.now, request: toLiveRequest(pick) };
    return this.shown?.request ?? null;
  }

  // -------------------------------------------------------------- repairs on the live shop

  /** Starts a repaired version next to the current one, or widens it. */
  async canary(key: string, actions: RepairAction[], changes: Change[], percent: number): Promise<void> {
    if (this.applied.has(`${key}:promote`)) return; // everyone already has it
    this.world.openCanary(percent);
    await this.once(`${key}:prepare`, () => applyActions(this.world, actions, changes, "canary"));
  }

  promote(key: string): Promise<void> {
    return this.once(`${key}:promote`, async () => this.world.promoteCanary());
  }

  undo(key: string): Promise<void> {
    return this.once(`${key}:undo`, async () => this.world.undoRollout());
  }

  direct(key: string, actions: RepairAction[], changes: Change[]): Promise<void> {
    return this.once(`${key}:direct`, () => applyActions(this.world, actions, changes));
  }

  /** A step that already happened is skipped, so a resumed engine never repeats a repair. */
  private async once(key: string, work: () => Promise<void>): Promise<void> {
    if (this.applied.has(key)) return;
    this.applied.add(key);
    await work();
  }

  private forget(): void {
    if (this.records.length > 0 && this.records[0]!.end < this.now - KEEP_MS - 5000) {
      this.records = this.records.filter((r) => r.end > this.now - KEEP_MS);
      this.logs = this.logs.filter((l) => l.at > this.now - KEEP_MS);
      this.gauges = this.gauges.filter((g) => g.at > this.now - KEEP_MS);
    }
  }
}

const MAX_SPANS = 9;
function toLiveRequest(r: RequestRecord): LiveRequest {
  return {
    id: r.id,
    route: r.route,
    ok: r.ok,
    ms: Math.round(r.end - r.at),
    ...(r.error ? { error: r.error } : {}),
    ...(r.failedAt ? { failedAt: r.failedAt } : {}),
    spans: r.spans.slice(0, MAX_SPANS).map((s) => ({ ...s, start: Math.round(s.start - r.at), ms: Math.round(s.ms) })),
    moreSpans: Math.max(0, r.spans.length - MAX_SPANS),
  };
}

export async function applyActions(
  world: World,
  actions: RepairAction[],
  changes: Change[],
  target: "stable" | "canary" = "stable",
): Promise<void> {
  for (const a of actions) {
    if (a.t === "set") {
      await world.apply({ t: "setting", service: a.service, key: a.key, from: a.from, to: a.to }, target);
    } else {
      const change = changes.find((c) => c.id === a.changeId);
      if (!change) throw new Error(`unknown change ${a.changeId}`);
      await world.revert(change.op, target);
    }
  }
}
