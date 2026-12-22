import type { PGlite } from "@electric-sql/pglite";
import type {
  Change,
  ChangeOp,
  ErrorCode,
  Gauge,
  LogLine,
  NodeId,
  RequestRecord,
  ServiceId,
  ShopConfig,
  ShopRequest,
  Span,
} from "../types";
import { Clock, Slots } from "../sim/clock";
import { chance } from "../sim/random";
import { HEALTHY, cloneConfig } from "./config";

/** Postgres can work on this many queries at once. */
const DB_CORES = 2;
/** Shop-time cost of a query: a fixed part, plus a part for each 8 KB page Postgres reports reading. */
const QUERY_BASE_MS = 4;
const MS_PER_PAGE = 0.4;

const BANK_MS = 120;
/** How long inventory keeps its connection while it works out prices. */
const PRICE_RULES_MS = 80;

const MEMORY_START_MB = 180;
const MEMORY_LIMIT_MB = 512;
const PAGE_MB = 7;
const RESTART_MS = 300;
const CRASH_RESTART_MS = 3000;

class Failure extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly node: NodeId,
  ) {
    super(code);
  }
}

/** One running copy of the services. A gradual rollout runs two side by side. */
class Fleet {
  config: ShopConfig;
  pools: Record<"cart" | "inventory" | "payments", Slots>;
  workers: Slots;
  memoryMb = MEMORY_START_MB;
  downUntil = 0;
  /** A planned restart holds new requests briefly. Only a crash drops them. */
  holdUntil = 0;
  /** Bumped on a restart, so a request that outlives its service does not free a new slot. */
  generation = 0;

  constructor(
    private clock: Clock,
    config: ShopConfig,
  ) {
    this.config = cloneConfig(config);
    const s = this.config.settings;
    this.pools = {
      cart: new Slots(clock, s.cart.poolSize),
      inventory: new Slots(clock, s.inventory.poolSize),
      payments: new Slots(clock, s.payments.poolSize),
    };
    this.workers = new Slots(clock, s.gateway.workers);
  }

  /** New settings take effect at once; a pool that grew hands out its new slots. */
  resize(): void {
    const s = this.config.settings;
    for (const name of ["cart", "inventory", "payments"] as const) {
      this.pools[name].size = s[name].poolSize;
      this.pools[name].drain();
    }
    this.workers.size = s.gateway.workers;
    this.workers.drain();
  }

  restart(service: ServiceId): void {
    this.generation++;
    if (service === "gateway") {
      this.memoryMb = MEMORY_START_MB;
      this.holdUntil = this.clock.now + RESTART_MS;
    } else {
      this.pools[service] = new Slots(this.clock, this.config.settings[service].poolSize);
    }
  }

  has(service: ServiceId, commit: string): boolean {
    return this.config.commits[service].includes(commit);
  }
}

export interface WorldEvents {
  onRequest?: (r: RequestRecord) => void;
  onLog?: (l: LogLine) => void;
  onGauge?: (g: Gauge) => void;
}

interface QueryCost {
  pages: number;
  plan: string;
}

/**
 * The shop: four services in front of a real Postgres (PGlite), all on one clock.
 * The live shop and every experiment copy are this same class.
 */
export class World {
  readonly clock = new Clock();
  readonly queryCosts = new Map<string, QueryCost & { sql: string }>();
  canaryPercent = 0;
  private stable: Fleet;
  private canary: Fleet | null = null;
  /** The version from before a completed rollout, kept so it can be brought back. */
  private previous: Fleet | null = null;
  private cores = new Slots(this.clock, DB_CORES);
  private bankFactor = 1;

  constructor(
    private db: PGlite,
    private events: WorldEvents = {},
    config: ShopConfig = HEALTHY,
  ) {
    this.stable = new Fleet(this.clock, config);
    const sample = () => {
      this.events.onGauge?.(this.gauge());
      this.clock.at(this.clock.now + 1000, sample);
    };
    if (events.onGauge) this.clock.at(0, sample);
  }

  get config(): ShopConfig {
    return this.stable.config;
  }

  gauge(): Gauge {
    const { cart, inventory, payments } = this.stable.pools;
    return {
      at: this.clock.now,
      pools: { cart: cart.inUse, inventory: inventory.inUse, payments: payments.inUse },
      gatewayMemoryMb: Math.round(this.stable.memoryMb),
    };
  }

  send(requests: ShopRequest[], offset = 0): void {
    for (const r of requests) this.clock.at(r.at + offset, () => void this.handle(r));
  }

  schedule(changes: Change[], offset = 0): void {
    for (const c of changes) this.clock.at(c.at + offset, () => void this.apply(c.op));
  }

  runUntil(t: number): Promise<void> {
    return this.clock.runUntil(t);
  }

  // -------------------------------------------------------------- changing the shop

  async apply(op: ChangeOp, target: "stable" | "canary" = "stable"): Promise<void> {
    if (op.t === "bank") {
      this.bankFactor = op.factor;
      return;
    }
    if (op.t === "traffic") return; // already in the tape
    if (op.t === "migration") return this.migrate(op.up);
    const fleet = target === "canary" && this.canary ? this.canary : this.stable;
    if (op.t === "deploy") {
      const list = fleet.config.commits[op.service];
      if (!list.includes(op.commit)) list.push(op.commit);
      fleet.restart(op.service);
    } else {
      setSetting(fleet.config, op.service, op.key, op.to);
      fleet.resize();
    }
  }

  async revert(op: ChangeOp, target: "stable" | "canary" = "stable"): Promise<void> {
    if (op.t === "migration") return this.migrate(op.down);
    const fleet = target === "canary" && this.canary ? this.canary : this.stable;
    if (op.t === "deploy") {
      const list = fleet.config.commits[op.service];
      fleet.config.commits[op.service] = list.filter((c) => c !== op.commit);
      fleet.restart(op.service);
    } else if (op.t === "setting") {
      setSetting(fleet.config, op.service, op.key, op.from);
      fleet.restart(op.service);
      fleet.resize();
    }
  }

  restart(service: ServiceId): void {
    this.stable.restart(service);
  }

  /** Starts a second copy of the services with the same settings, for a gradual rollout. */
  openCanary(percent: number): void {
    this.canary ??= new Fleet(this.clock, this.stable.config);
    this.canaryPercent = percent;
  }

  /** The new version takes over completely. */
  promoteCanary(): void {
    if (!this.canary) return;
    this.previous = this.stable;
    this.stable = this.canary;
    this.canary = null;
    this.canaryPercent = 0;
  }

  /** Everyone goes back to the version from before the rollout, wherever it had got to. */
  undoRollout(): void {
    if (this.previous) this.stable = this.previous;
    this.previous = null;
    this.canary = null;
    this.canaryPercent = 0;
  }

  private async migrate(sql: string): Promise<void> {
    await this.clock.real(() => this.db.exec(sql));
    this.queryCosts.clear();
  }

  // -------------------------------------------------------------- serving a request

  private async handle(req: ShopRequest): Promise<void> {
    const start = this.clock.now;
    const useCanary = this.canary !== null && chance(req.id, 5) * 100 < this.canaryPercent;
    const fleet = useCanary ? this.canary! : this.stable;
    const spans: Span[] = [];
    let error: Failure | null = null;

    const limit = fleet.config.settings.gateway.timeoutMs;
    try {
      const work = this.gateway(req, fleet, spans);
      await Promise.race([
        work,
        this.clock.sleep(limit).then(() => {
          throw new Failure("GATEWAY_TIMEOUT", "gateway");
        }),
      ]);
    } catch (e) {
      if (!(e instanceof Failure)) throw e;
      error = e;
    }
    const end = this.clock.now;
    this.events.onRequest?.({
      id: req.id,
      route: req.route,
      at: start,
      end,
      ok: error === null,
      ...(error ? { error: error.code, failedAt: error.node } : {}),
      fleet: useCanary ? "canary" : "stable",
      spans,
    });
    if (error) {
      this.log(error.node === "bank" || error.node === "postgres" ? "payments" : error.node, "error", `${req.route} failed: ${error.code}`);
    }
  }

  private async gateway(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    if (this.clock.now < fleet.holdUntil) await this.clock.sleep(fleet.holdUntil - this.clock.now);
    if (this.clock.now < fleet.downUntil) throw new Failure("RESTARTING", "gateway");
    if (!(await fleet.workers.take(200))) throw new Failure("GATEWAY_BUSY", "gateway");
    const { workers, generation } = fleet;
    try {
      const pressure = fleet.memoryMb > MEMORY_LIMIT_MB * 0.8 ? 400 : 0;
      await this.span(spans, "gateway", "route request", () => this.clock.sleep(3 + pressure));
      if (req.route === "browse") {
        const shed = fleet.config.settings.gateway.shedBrowsePct;
        if (shed > 0 && chance(req.id, 9) * 100 < shed) return; // simple waiting page
        await this.span(spans, "inventory", "list items", () => this.listItems(req, fleet, spans));
        if (fleet.has("gateway", "page-cache")) this.remember(fleet);
      } else if (req.route === "add_to_cart") {
        await this.span(spans, "cart", "add item", () => this.addToCart(req, fleet, spans));
      } else {
        await this.span(spans, "inventory", "check stock", () => this.checkStock(req, fleet, spans));
        await this.span(spans, "payments", "charge", () => this.charge(req, fleet, spans));
      }
      if (fleet.generation !== generation && this.clock.now < fleet.downUntil) {
        throw new Failure("OUT_OF_MEMORY", "gateway");
      }
    } finally {
      workers.release();
    }
  }

  private remember(fleet: Fleet): void {
    fleet.memoryMb += PAGE_MB;
    if (fleet.memoryMb < MEMORY_LIMIT_MB) return;
    this.log("gateway", "error", `out of memory at ${Math.round(fleet.memoryMb)} MB, restarting`);
    fleet.generation++;
    fleet.memoryMb = MEMORY_START_MB;
    fleet.downUntil = this.clock.now + CRASH_RESTART_MS;
  }

  private listItems(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    return this.withConnection("inventory", fleet, async () => {
      const item = req.items[0]!;
      await this.query(spans, "items_in_category", "SELECT id, name, price_cents FROM products WHERE category = $1", [item % 12]);
      if (fleet.has("inventory", "stock-loop")) {
        for (let i = 0; i < 50; i++) {
          await this.query(spans, "stock_for_item", "SELECT stock FROM products WHERE id = $1", [1 + ((item + i * 12) % 240)]);
        }
      }
      await this.query(spans, "units_sold", "SELECT sum(qty) AS sold FROM order_lines WHERE item_id = $1", [item]);
      await this.clock.sleep(PRICE_RULES_MS);
    });
  }

  private checkStock(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    return this.withConnection("inventory", fleet, async () => {
      await this.query(spans, "stock_for_items", "SELECT id, stock FROM products WHERE id = ANY($1)", [req.items]);
      await this.clock.sleep(PRICE_RULES_MS);
    });
  }

  private async addToCart(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    const pool = fleet.pools.cart;
    if (!(await pool.take(fleet.config.settings.cart.poolWaitMs))) throw new Failure("POOL_TIMEOUT", "cart");
    if (req.coupon && fleet.has("cart", "coupon-check")) {
      await this.query(spans, "coupon_is_valid", "SELECT 1 AS ok FROM orders WHERE id = $1", [0]);
      return; // the bug: returns while still holding the connection
    }
    await this.query(spans, "insert_cart_item", "INSERT INTO cart_items (shopper, item_id, qty) VALUES ($1, $2, 1)", [
      req.shopper,
      req.items[0]!,
    ]);
    pool.release();
  }

  private charge(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    return this.withConnection("payments", fleet, async () => {
      const lines = await this.query<{ price_cents: number }>(
        spans,
        "prices_for_items",
        "SELECT price_cents FROM products WHERE id = ANY($1)",
        [req.items],
      );
      const expected = lines.reduce((sum, l) => sum + l.price_cents, 0);
      const total = fleet.has("payments", "round-totals")
        ? lines.reduce((sum, l) => sum + Math.round(l.price_cents / 10) * 10, 0)
        : expected;
      // Rounding is off by a few cents on most orders. Small differences were always let through.
      if (Math.abs(total - expected) > 2) throw new Failure("TOTAL_MISMATCH", "payments");
      if (!fleet.config.settings.payments.payLater) await this.askBank(req, fleet, spans);
      await this.query(spans, "insert_order", "INSERT INTO orders (shopper, total_cents, status) VALUES ($1, $2, 'paid')", [
        req.shopper,
        total,
      ]);
      if (req.note) this.log("payments", "info", `order paid by shopper ${req.shopper}, note attached`, req.note);
    });
  }

  private async askBank(req: ShopRequest, fleet: Fleet, spans: Span[]): Promise<void> {
    const { bankTimeoutMs, bankRetries } = fleet.config.settings.payments;
    for (let attempt = 0; attempt <= bankRetries; attempt++) {
      const answer = BANK_MS * this.bankFactor * (0.8 + 0.4 * chance(req.id, attempt + 100));
      const ok = answer <= bankTimeoutMs;
      const span: Span = { node: "bank", op: "authorize card", start: this.clock.now, ms: 0 };
      spans.push(span);
      await this.clock.sleep(Math.min(answer, bankTimeoutMs));
      span.ms = this.clock.now - span.start;
      if (ok) return;
      span.error = "BANK_TIMEOUT";
    }
    throw new Failure("BANK_TIMEOUT", "bank");
  }

  // -------------------------------------------------------------- shared plumbing

  private async withConnection(service: "inventory" | "payments", fleet: Fleet, work: () => Promise<void>): Promise<void> {
    const pool = fleet.pools[service];
    if (!(await pool.take(fleet.config.settings[service].poolWaitMs))) throw new Failure("POOL_TIMEOUT", service);
    try {
      await work();
    } finally {
      pool.release();
    }
  }

  private async span(spans: Span[], node: NodeId, op: string, work: () => Promise<void>): Promise<void> {
    const span: Span = { node, op, start: this.clock.now, ms: 0 };
    spans.push(span);
    try {
      await work();
    } catch (e) {
      if (e instanceof Failure) span.error = e.code;
      throw e;
    } finally {
      span.ms = this.clock.now - span.start;
    }
  }

  /** Runs the statement for real, then charges shop time for the pages Postgres had to read. */
  private async query<T = Record<string, unknown>>(spans: Span[], name: string, sql: string, params: unknown[]): Promise<T[]> {
    const span: Span = { node: "postgres", op: name, start: this.clock.now, ms: 0 };
    spans.push(span);
    await this.cores.take();
    try {
      const cost = this.queryCosts.get(name) ?? (await this.measure(name, sql, params));
      const rows = await this.clock.real(async () => (await this.db.query<T>(sql, params)).rows);
      await this.clock.sleep(QUERY_BASE_MS + cost.pages * MS_PER_PAGE);
      return rows;
    } finally {
      this.cores.release();
      span.ms = this.clock.now - span.start;
    }
  }

  /** Asks Postgres how much it reads for this query. Repeated only after a migration. */
  private async measure(name: string, sql: string, params: unknown[]): Promise<QueryCost> {
    let cost: QueryCost = { pages: 3, plan: "Insert one row" };
    if (sql.startsWith("SELECT")) {
      const out = await this.clock.real(() =>
        this.db.query<{ "QUERY PLAN": [{ Plan: PlanNode }] }>(`EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) ${sql}`, params),
      );
      const plan = out.rows[0]!["QUERY PLAN"][0].Plan;
      cost = { pages: plan["Shared Hit Blocks"] + plan["Shared Read Blocks"], plan: describePlan(plan) };
    }
    this.queryCosts.set(name, { ...cost, sql });
    return cost;
  }

  private log(service: ServiceId, level: LogLine["level"], text: string, customerText?: string): void {
    this.events.onLog?.({ at: this.clock.now, service, level, text, ...(customerText ? { customerText } : {}) });
  }
}

interface PlanNode {
  "Node Type": string;
  "Relation Name"?: string;
  "Index Name"?: string;
  "Shared Hit Blocks": number;
  "Shared Read Blocks": number;
  "Rows Removed by Filter"?: number;
  Plans?: PlanNode[];
}

function describePlan(p: PlanNode): string {
  if (p.Plans?.[0] && !p["Relation Name"]) return describePlan(p.Plans[0]);
  const using = p["Index Name"] ?? p.Plans?.[0]?.["Index Name"];
  const skipped = p["Rows Removed by Filter"];
  return `${p["Node Type"]} on ${p["Relation Name"] ?? "?"}${using ? ` using ${using}` : ""}${skipped ? `, ${skipped} rows read and thrown away` : ""}`;
}

export function setSetting(config: ShopConfig, service: ServiceId, key: string, value: string | number | boolean): void {
  const target = config.settings[service] as unknown as Record<string, unknown>;
  if (!(key in target)) throw new Error(`unknown setting ${service}.${key}`);
  target[key] = value;
}
