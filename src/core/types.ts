/**
 * Shared contracts for the whole system. The shop, the lab, the agents, the journal and the
 * screens all build against this file, so change it first and everything else second.
 *
 * Every time in this file is shop time: milliseconds on the shop's own clock, starting at 0
 * when an incident world boots. Wall-clock time appears only where a name says so (`wallMs`).
 */

// ---------------------------------------------------------------- the shop

export const SERVICES = ["gateway", "cart", "inventory", "payments"] as const;
export type ServiceId = (typeof SERVICES)[number];

/** Everything on the map: our services plus the two things they depend on. */
export const NODES = [...SERVICES, "postgres", "bank"] as const;
export type NodeId = (typeof NODES)[number];

export const ROUTES = ["browse", "add_to_cart", "checkout"] as const;
export type RouteId = (typeof ROUTES)[number];

export type ErrorCode =
  | "POOL_TIMEOUT" // no free database connection in time
  | "TOTAL_MISMATCH" // payments rejected its own arithmetic
  | "BANK_TIMEOUT"
  | "OUT_OF_MEMORY"
  | "RESTARTING"
  | "GATEWAY_BUSY"
  | "GATEWAY_TIMEOUT";

export interface GatewaySettings {
  workers: number;
  timeoutMs: number;
  /** Percent of browse traffic politely turned away, to protect checkout. */
  shedBrowsePct: number;
  logLevel: "info" | "debug";
}
export interface DbServiceSettings {
  poolSize: number;
  poolWaitMs: number;
  logLevel: "info" | "debug";
}
export interface PaymentsSettings extends DbServiceSettings {
  bankTimeoutMs: number;
  bankRetries: number;
  /** Take the order now and charge the card later when the bank is slow. */
  payLater: boolean;
}
export interface ShopSettings {
  gateway: GatewaySettings;
  cart: DbServiceSettings;
  inventory: DbServiceSettings;
  payments: PaymentsSettings;
}

export interface ShopConfig {
  settings: ShopSettings;
  /** Commits running on top of the healthy release, per service. */
  commits: Record<ServiceId, string[]>;
}

export interface ShopRequest {
  id: number;
  at: number;
  route: RouteId;
  shopper: number;
  /** Item ids. */
  items: number[];
  coupon: string | null;
  /** Free text typed by the shopper. Never trusted. */
  note: string | null;
}

// ---------------------------------------------------------------- changes

export type ChangeOp =
  | { t: "deploy"; service: ServiceId; commit: string }
  | { t: "setting"; service: ServiceId; key: string; from: string | number | boolean; to: string | number | boolean }
  | { t: "migration"; name: string; up: string; down: string }
  /** Measured, not chosen by us: the outside world moved. */
  | { t: "traffic"; factor: number }
  | { t: "bank"; factor: number };

export interface Change {
  id: string; // "c1", "c2", in time order
  at: number;
  op: ChangeOp;
  title: string;
  service: NodeId;
  /** "ours" came through the change log. "outside" was measured from telemetry. */
  origin: "ours" | "outside";
  /** Code or setting difference, for people and for the change investigator. */
  diff: string;
}

// ---------------------------------------------------------------- telemetry

export interface Span {
  node: NodeId;
  op: string;
  start: number;
  ms: number;
  error?: ErrorCode;
}

export interface RequestRecord {
  id: number;
  route: RouteId;
  at: number;
  end: number;
  ok: boolean;
  error?: ErrorCode;
  /** Which service raised the error. */
  failedAt?: NodeId;
  fleet: "stable" | "canary";
  spans: Span[];
}

export interface LogLine {
  at: number;
  service: ServiceId;
  level: "info" | "warn" | "error";
  text: string;
  /** Text a customer typed. Kept apart from `text`, which only our code writes. */
  customerText?: string;
}

export interface RouteHealth {
  route: RouteId;
  requests: number;
  errorRate: number; // 0..1
  p95: number; // ms
  topError: ErrorCode | null;
  failing: boolean;
}

export interface Health {
  from: number;
  to: number;
  failing: boolean;
  routes: RouteHealth[];
}

/** The shape of a failure, used to compare two outages and to look up memory. */
export interface Fingerprint {
  route: RouteId;
  kind: "errors" | "slow";
  error: ErrorCode | null;
  errorRate: number;
  p95: number;
}

export interface NodeStat {
  node: NodeId;
  callsPerSec: number;
  p95: number;
  errorRate: number;
  baselineP95: number;
}

export interface Gauge {
  at: number;
  /** Connections in use, by service. */
  pools: Record<"cart" | "inventory" | "payments", number>;
  gatewayMemoryMb: number;
}

// ---------------------------------------------------------------- incident facts

/** Everything known when the alarm rings. All of it is measured by code. */
export interface IncidentFacts {
  id: string;
  scenarioId: string;
  title: string;
  /** Wall clock, for lists only. Never sent to an agent. */
  openedAtWall: number;
  detectedAt: number;
  tapeEnd: number;
  fingerprint: Fingerprint;
  health: Health;
  baseline: Health;
  changes: Change[];
  nodes: NodeStat[];
  /** The real requests of the outage, replayed in every copy. */
  tape: ShopRequest[];
}

// ---------------------------------------------------------------- experiments

export type ArmKind =
  | "untouched" // all changes: must fail like the live shop
  | "fixed" // the suspect never happens
  | "putback" // healthy first, then the suspect is applied to the same copy
  | "unrelated" // a harmless change plus a restart: must still fail
  | "isolation" // only the suspect, on an otherwise healthy shop
  | "counter" // the suspect stays, something else is removed
  | "repair"; // a repair applied to the failing copy

export interface RunSpec {
  id: string; // "fixed:c2:1", stable across resumes
  arm: ArmKind;
  /** Change ids under test. Empty for shared arms. */
  suspects: string[];
  /** Change ids left out of this copy's history. */
  omit: string[];
  /** Keeps the copy running after the recording ends, with new shoppers, and makes these changes first. */
  secondPass?: { apply?: string[]; op?: ChangeOp[]; restart?: ServiceId[] };
  /** For the "repair" arm: what is done to the failing copy when the recording ends. */
  repair?: RepairAction[];
  /** 0 is the exact tape, 1 and 2 shift arrivals slightly, 100 and up are different shoppers. */
  variant: number;
}

export interface RunResult {
  spec: RunSpec;
  failed: boolean;
  fingerprint: Fingerprint | null;
  /** Health when the recording ended, if something was changed at that moment. */
  midFailed?: boolean;
  /** Shop time of that change. */
  changedAt?: number;
  /** One point per second of shop time, for the small charts. */
  series: { at: number; errorRate: number; p95: number }[];
  requests: number;
  wallMs: number;
}

export interface Theory {
  id: string; // "t1"
  /** Change ids that together are claimed to be the cause. */
  suspects: string[];
  claim: string;
  prediction: string;
  from: "lead" | "lead_revised" | "memory" | "rules" | "combination";
}

export type Verdict =
  | { status: "proven"; cause: string[]; reason: string }
  | { status: "ruled_out"; reason: string }
  | { status: "not_proven"; reason: string };

export interface Evidence {
  rebuildMatches: boolean;
  suspects: string[];
  fixed: RunResult[];
  putback: RunResult[];
  unrelated: RunResult[];
  isolation: RunResult[];
  counter: RunResult[];
}

// ---------------------------------------------------------------- repairs

export type RepairAction =
  | { t: "rollback"; changeId: string }
  | { t: "restore_setting"; changeId: string }
  | { t: "undo_migration"; changeId: string }
  | { t: "set"; service: ServiceId; key: string; from: string | number | boolean; to: string | number | boolean };

export interface Repair {
  id: string; // "r1"
  title: string;
  why: string;
  actions: RepairAction[];
  risk: "low" | "high";
  riskReason: string;
  /** Can it go to 10% of traffic first? Database changes cannot. */
  gradual: boolean;
  undo: string;
}

// ---------------------------------------------------------------- agents

export const AGENTS = ["traces", "data", "changes", "lead", "lead_revised", "skeptic", "fixer"] as const;
export type AgentId = (typeof AGENTS)[number];

/** Where an answer came from. Always shown on screen. */
export type AnswerSource = "live" | "recorded" | "cached" | "rules";

export interface ToolCall {
  tool: string;
  args: Record<string, string | number>;
  result: string;
}

export interface Finding {
  text: string;
  /** Ids that back it: "c2", "trace:812", "query:stock_by_item". Checked by code. */
  evidence: string[];
  confidence: "low" | "medium" | "high";
}

export interface AgentAnswer {
  agent: AgentId;
  source: AnswerSource;
  model: string;
  summary: string;
  findings: Finding[];
  tools: ToolCall[];
  wallMs: number;
  calls: number;
}

// ---------------------------------------------------------------- journal

/** One entry in the record. `key` is unique per incident, which is what makes resume safe. */
export type JournalEvent =
  | { type: "opened"; key: "opened"; facts: IncidentFacts }
  | { type: "agent_started"; key: string; agent: AgentId }
  | { type: "agent_finished"; key: string; answer: AgentAnswer }
  | { type: "blocked"; key: string; what: string; reason: string; path: string[] }
  | { type: "memory_match"; key: string; incidentId: string; note: string }
  | { type: "theories"; key: string; round: number; theories: Theory[] }
  | { type: "run_started"; key: string; spec: RunSpec }
  | { type: "run_finished"; key: string; result: RunResult }
  | { type: "rebuild_checked"; key: string; matches: boolean; note: string }
  | { type: "verdict"; key: string; theoryId: string; verdict: Verdict }
  | { type: "repair_chosen"; key: string; repair: Repair; options: Repair[] }
  | { type: "repair_tested"; key: string; repairId: string; healthy: boolean; note: string }
  | { type: "approval_needed"; key: string; repairId: string; reason: string }
  | { type: "approved"; key: string; repairId: string; by: "person" | "policy" }
  | { type: "declined"; key: string; repairId: string }
  | { type: "rollout_step"; key: string; percent: 10 | 50 | 100; canary: Health | null; stable: Health | null; ok: boolean; note: string }
  | { type: "rolled_back"; key: string; reason: string }
  | { type: "resumed"; key: string; skipped: number }
  | { type: "learned"; key: string; note: string }
  | { type: "closed"; key: "closed"; outcome: "resolved" | "needs_person"; summary: string };

export interface JournalRow {
  incidentId: string;
  seq: number;
  wall: number;
  event: JournalEvent;
  /** SHA-256 of the previous row's hash plus this row's content. */
  prev: string;
  hash: string;
}

// ---------------------------------------------------------------- what the screens read

export type Phase =
  | "investigate"
  | "theorize"
  | "experiment"
  | "challenge"
  | "repair"
  | "approve"
  | "rollout"
  | "closed";

export interface TheoryView extends Theory {
  verdict: Verdict | null;
  round: number;
}

/** Built from journal rows by one pure function, so the screen can never disagree with the record. */
export interface IncidentView {
  id: string;
  facts: IncidentFacts;
  phase: Phase;
  outcome: "open" | "resolved" | "needs_person";
  summary: string | null;
  agents: Partial<Record<AgentId, { status: "running" | "done"; answer: AgentAnswer | null }>>;
  theories: TheoryView[];
  runs: { spec: RunSpec; result: RunResult | null }[];
  rebuild: { matches: boolean; note: string } | null;
  repair: Repair | null;
  repairOptions: Repair[];
  repairTest: { healthy: boolean; note: string } | null;
  approval: "not_needed" | "waiting" | "approved" | "declined" | null;
  approvalReason: string | null;
  rollout: { percent: 10 | 50 | 100; canary: Health | null; stable: Health | null; ok: boolean; note: string }[];
  rolledBack: string | null;
  blocked: { what: string; reason: string; path: string[] }[];
  resumed: number;
  memoryMatch: { incidentId: string; note: string } | null;
  rows: JournalRow[];
}

// ---------------------------------------------------------------- scenarios

export type FaultId =
  | "connection_leak"
  | "missing_index"
  | "memory_leak"
  | "bad_deploy"
  | "small_pool"
  | "chatty_deploy"
  | "slow_bank"
  | "traffic_spike"
  | "short_timeout"
  | "smaller_payment_pool";

export type DecoyId = "banner_deploy" | "log_setting" | "receipt_deploy" | "label_deploy";

export interface Scenario {
  id: string;
  title: string;
  /** What the visitor sees before choosing. Never names the cause. */
  teaser: string;
  faults: FaultId[];
  decoys: DecoyId[];
  hostileNote: boolean;
  seed: number;
}

// ---------------------------------------------------------------- live shop feed

/** One finished request with its steps, short enough to send to the screen twice a second. */
export interface LiveRequest {
  id: number;
  route: RouteId;
  ok: boolean;
  ms: number;
  error?: ErrorCode;
  failedAt?: NodeId;
  /** Starts are relative to the request. */
  spans: Span[];
  moreSpans: number;
}

export interface LiveTick {
  now: number;
  health: Health;
  nodes: NodeStat[];
  gauge: Gauge;
  series: { at: number; perSec: number; errorRate: number; p95: number }[];
  recent: LiveRequest[];
  /** One request worth reading, kept for a few seconds so a person can. */
  sample: LiveRequest | null;
  /** Newest last. What customers typed is never in here. */
  logs: { id: number; at: number; service: ServiceId; level: LogLine["level"]; text: string }[];
  poolSizes: Gauge["pools"];
  queries: { name: string; pages: number; baselinePages: number; plan: string }[];
  changes: Change[];
  canaryPercent: number;
  scenarioId: string | null;
}

// ---------------------------------------------------------------- memory

export interface MemoryItem {
  id: string;
  incidentId: string;
  learnedAtWall: number;
  fingerprint: Fingerprint;
  /** The proven cause, described without ids so it can be matched later. */
  cause: { op: ChangeOp["t"]; service: NodeId; detail: string }[];
  repairTitle: string;
  timesSeen: number;
}
