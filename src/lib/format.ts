import type {
  AgentId,
  AnswerSource,
  ArmKind,
  Change,
  ChangeOp,
  ErrorCode,
  Fingerprint,
  Health,
  IncidentView,
  JournalEvent,
  NodeId,
  NodeStat,
  Phase,
  RepairAction,
  RouteId,
  RunResult,
  RunSpec,
  TheoryView,
} from "@/core/types";

// ---------------------------------------------------------------- numbers

export function pct(rate: number): string {
  const p = rate * 100;
  if (p > 0 && p < 1) return "under 1%";
  return `${Math.round(p)}%`;
}

export function speed(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)} s`;
  return `${Math.round(ms)} ms`;
}

/** Shop time as minutes and seconds, "1:07". */
export function shopTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A length of real time: "8 s", "1 min 12 s". */
export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (ms > 0 && ms < 1000) return "under 1 s";
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}

export function clock(wall: number): string {
  return new Date(wall).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export function day(wall: number): string {
  return new Date(wall).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function shortHash(hash: string): string {
  return hash.slice(0, 8);
}

// ---------------------------------------------------------------- names

export const ROUTE_LABEL: Record<RouteId, string> = {
  browse: "Browse",
  add_to_cart: "Add to cart",
  checkout: "Checkout",
};

const ROUTE_THINGS: Record<RouteId, string> = {
  browse: "page views",
  add_to_cart: "add-to-cart clicks",
  checkout: "checkouts",
};

export const NODE_LABEL: Record<NodeId, string> = {
  gateway: "Gateway",
  cart: "Cart",
  inventory: "Inventory",
  payments: "Payments",
  postgres: "Postgres",
  bank: "Bank",
};

export const NODE_PLAIN: Record<NodeId, string> = {
  gateway: "The front door. Every request enters here.",
  cart: "Keeps what each shopper has picked.",
  inventory: "Knows what is in stock.",
  payments: "Works out the total and charges the card.",
  postgres: "The database that three services share.",
  bank: "An outside company. We cannot change it.",
};

export const ERROR_LABEL: Record<ErrorCode, string> = {
  POOL_TIMEOUT: "No database connection",
  TOTAL_MISMATCH: "Wrong order total",
  BANK_TIMEOUT: "The bank took too long",
  OUT_OF_MEMORY: "Ran out of memory",
  RESTARTING: "Service was restarting",
  GATEWAY_BUSY: "Gateway was full",
  GATEWAY_TIMEOUT: "Gateway gave up waiting",
};

/** One plain line for every code that agents, settings and queries bring onto the screen. */
export const GLOSSARY: Record<string, string> = {
  POOL_TIMEOUT: "The request waited for a free database connection, got none in time and failed.",
  TOTAL_MISMATCH: "The order total did not match the sum of its items, so the order was refused.",
  BANK_TIMEOUT: "Payments stopped waiting for the bank before it answered.",
  OUT_OF_MEMORY: "The service used up all its memory and crashed.",
  RESTARTING: "The service was starting again and could not answer yet.",
  GATEWAY_BUSY: "The front door was already handling as many requests as it can.",
  GATEWAY_TIMEOUT: "The front door waited too long for an answer and gave up.",
  bankTimeoutMs: "How long payments waits for the bank, in milliseconds. 1000 is one second.",
  poolSize: "How many database connections one service may use at the same time.",
  poolWaitMs: "How long a request may wait for a free database connection, in milliseconds.",
  timeoutMs: "How long the front door waits for an answer, in milliseconds.",
  logLevel: "How much detail a service writes in its log. Shoppers never notice it.",
  expectedCents: "What the order should cost, in cents.",
  add_to_cart: "The step where a shopper puts an item in the cart.",
  units_sold: "A database query. It adds up how many of one item were sold.",
  items_in_category: "A database query. It finds the products of one category.",
  stock_for_items: "A database query. It looks up how many of each item are left.",
  prices_for_items: "A database query. It looks up what each item costs.",
  coupon_is_valid: "A database query. It checks if a coupon can be used.",
  insert_cart_item: "A database query. It saves one item in a cart.",
  insert_order: "A database query. It saves a paid order.",
  order_lines: "The database table that lists every item ever ordered.",
  order_lines_item_idx: "An index: a shortcut that lets the database find sales of one item without reading them all.",
  "0042_tidy_indexes": "A database clean-up that removes a shortcut called an index.",
};

export const AGENT_INFO: Record<AgentId, { name: string; job: string }> = {
  traces: { name: "Request investigator", job: "Follows slow and failed requests from service to service." },
  data: { name: "Database investigator", job: "Looks at queries, connections and how much Postgres had to read." },
  changes: { name: "Change investigator", job: "Reads every deploy and setting change before the alarm." },
  lead: { name: "Lead", job: "Turns the findings into at most three theories." },
  lead_revised: { name: "Lead, second look", job: "If no theory holds, reads what every copy did and suggests other causes." },
  skeptic: { name: "Skeptic", job: "Tries to break the winning theory with extra tests." },
  fixer: { name: "Fixer", job: "Suggests repairs for the proven cause." },
};

export const SOURCE_INFO: Record<AnswerSource, { label: string; plain: string }> = {
  live: { label: "Live AI", plain: "The model answered just now." },
  recorded: { label: "Recorded AI answer", plain: "A real model answer to this same scenario, saved earlier." },
  cached: { label: "Saved AI answer", plain: "The same question was asked before, so its answer was reused." },
  rules: { label: "Rules, no AI", plain: "Simple rules wrote this. No model was used." },
};

export const PHASES: { id: Phase; label: string }[] = [
  { id: "investigate", label: "Investigate" },
  { id: "theorize", label: "Theories" },
  { id: "experiment", label: "Experiments" },
  { id: "challenge", label: "Skeptic" },
  { id: "repair", label: "Repair" },
  { id: "approve", label: "Approval" },
  { id: "rollout", label: "Rollout" },
];

const PHASE_NOW: Record<Phase, string> = {
  investigate: "Investigating",
  theorize: "Writing theories",
  experiment: "Running experiments",
  challenge: "Skeptic is testing the answer",
  repair: "Testing a repair",
  approve: "Waiting for your approval",
  rollout: "Rolling out the repair",
  closed: "Closed",
};

export interface ArmInfo {
  name: string;
  /** Three words at most, for the column heads. */
  short: string;
  what: string;
  /** What must happen if the theory is true. */
  expect: "fail" | "healthy" | "varies";
}

export const ARM_INFO: Record<ArmKind, ArmInfo> = {
  untouched: { name: "Untouched", short: "all changes in", what: "Every change left in, exactly like the live shop.", expect: "fail" },
  fixed: { name: "Without it", short: "suspect out", what: "The suspect never happens.", expect: "healthy" },
  putback: { name: "Put back", short: "suspect back", what: "Starts healthy. Then the suspect is added to the same copy.", expect: "fail" },
  unrelated: { name: "Unrelated change", short: "harmless edit", what: "A harmless change and a restart. Rules out \"any change fixes it\".", expect: "fail" },
  isolation: { name: "On its own", short: "suspect alone", what: "Only the suspect, on an otherwise healthy shop.", expect: "fail" },
  // What an extra test should show depends on the test: ask counterExpectsFailure in core/verdict.
  counter: { name: "Extra test", short: "chosen by the Skeptic", what: "A test chosen to catch a wrong answer.", expect: "varies" },
  repair: { name: "Repaired", short: "repair applied", what: "The repair is applied to the failing copy.", expect: "healthy" },
};

export const GRID_ARMS = ["untouched", "fixed", "putback", "unrelated", "isolation"] as const satisfies readonly ArmKind[];

// ---------------------------------------------------------------- sentences

/** "41% of checkouts failing" */
export function symptom(f: Fingerprint): string {
  if (f.kind === "slow") return `${ROUTE_LABEL[f.route]} is slow: ${speed(f.p95)}`;
  return `${pct(f.errorRate)} of ${ROUTE_THINGS[f.route]} failing`;
}

export function shopSentence(h: Health): string {
  const bad = h.routes.filter((r) => r.failing);
  const worst = [...bad].sort((a, b) => b.errorRate - a.errorRate || b.p95 - a.p95)[0];
  if (!worst) return "The shop is healthy";
  if (worst.errorRate >= 0.03) return `${pct(worst.errorRate)} of ${ROUTE_THINGS[worst.route]} are failing`;
  return `${ROUTE_LABEL[worst.route]} is slow: ${speed(worst.p95)}`;
}

export type NodeState = "ok" | "slow" | "fail";

/** 5% errors is where the shop's own alarm sits; three times the usual speed is plainly slow. */
export function nodeState(n: NodeStat): NodeState {
  if (n.errorRate > 0.05) return "fail";
  if (n.baselineP95 > 0 && n.p95 > n.baselineP95 * 3 && n.p95 - n.baselineP95 > 40) return "slow";
  return "ok";
}

export function phaseNow(v: IncidentView): string {
  if (v.outcome === "resolved") return "Resolved";
  if (v.outcome === "needs_person") return "Needs a person";
  return PHASE_NOW[v.phase];
}

export function changeKind(op: ChangeOp): string {
  switch (op.t) {
    case "deploy":
      return "Deploy";
    case "setting":
      return "Setting";
    case "migration":
      return "Database change";
    case "traffic":
      return "Traffic";
    case "bank":
      return "Outside";
  }
}

export function changeTitle(changes: Change[], id: string): string {
  return changes.find((c) => c.id === id)?.title ?? id;
}

export function suspectTitle(changes: Change[], ids: string[]): string {
  return ids.map((id) => changeTitle(changes, id)).join(" + ");
}

export function provenTheory(v: IncidentView): TheoryView | null {
  return v.theories.find((t) => t.verdict?.status === "proven") ?? null;
}

export function causeTitle(v: IncidentView): string | null {
  const t = provenTheory(v);
  if (t?.verdict?.status !== "proven") return null;
  return suspectTitle(v.facts.changes, t.verdict.cause);
}

/** Wall time from the alarm to the first proven verdict. */
export function timeToCause(v: IncidentView): number | null {
  const start = v.rows.find((r) => r.event.type === "opened");
  const end = v.rows.find((r) => r.event.type === "verdict" && r.event.verdict.status === "proven");
  return start && end ? end.wall - start.wall : null;
}

export function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

export interface RunSlot {
  spec: RunSpec;
  result: RunResult | null;
}

/** Runs that count for one theory in one arm. Shared arms carry no suspects and count for all. */
export function runsFor(v: IncidentView, theory: TheoryView, arm: ArmKind): RunSlot[] {
  return v.runs.filter((r) => r.spec.arm === arm && (r.spec.suspects.length === 0 || sameSet(r.spec.suspects, theory.suspects)));
}

/**
 * When something was changed in a running copy, in shop time. Incidents saved by older builds only
 * recorded that it happened, and those copies were changed at the half.
 */
export function changeTime(run: RunResult): number | undefined {
  return run.changedAt ?? (run.midFailed === undefined ? undefined : run.series[Math.floor(run.series.length / 2)]?.at);
}

export type ArmOutcome = "empty" | "running" | "fail" | "healthy" | "mixed";

export function armOutcome(runs: RunSlot[]): ArmOutcome {
  if (runs.length === 0) return "empty";
  const done = runs.flatMap((r) => (r.result ? [r.result] : []));
  if (done.length < runs.length) return "running";
  const failed = done.filter((r) => r.failed).length;
  if (failed === done.length) return "fail";
  return failed === 0 ? "healthy" : "mixed";
}

export function actionText(a: RepairAction, changes: Change[]): string {
  switch (a.t) {
    case "rollback":
      return `Roll back "${changeTitle(changes, a.changeId)}"`;
    case "restore_setting":
      return `Restore the old value of "${changeTitle(changes, a.changeId)}"`;
    case "undo_migration":
      return `Undo the database change "${changeTitle(changes, a.changeId)}"`;
    case "set":
      return `Set ${a.service} ${a.key} from ${String(a.from)} to ${String(a.to)}`;
  }
}

/** The same difference read backwards: what was added is removed and what was removed returns. */
export function invertDiff(diff: string): string {
  return diff
    .split("\n")
    .map((l) => (l.startsWith("+") ? `-${l.slice(1)}` : l.startsWith("-") ? `+${l.slice(1)}` : l))
    .join("\n");
}

function copyName(spec: RunSpec): string {
  const who = spec.suspects.length ? ` (${spec.suspects.join(", ")})` : "";
  return `${ARM_INFO[spec.arm].name}${who}, ${spec.variant >= 100 ? "different shoppers" : `run ${spec.variant + 1}`}`;
}

export function eventText(e: JournalEvent): string {
  switch (e.type) {
    case "opened":
      return `Alarm. ${symptom(e.facts.fingerprint)}`;
    case "agent_started":
      return `${AGENT_INFO[e.agent].name} started`;
    case "agent_finished":
      return `${AGENT_INFO[e.answer.agent].name} finished (${SOURCE_INFO[e.answer.source].label})`;
    case "blocked":
      return `Blocked: ${e.what}`;
    case "memory_match":
      return `Looks like ${e.incidentId}`;
    case "theories":
      return `${plural(e.theories.length, "theory", "theories")} written, round ${e.round}`;
    case "run_started":
      return `Copy started: ${copyName(e.spec)}`;
    case "run_finished":
      return `Copy ${e.result.failed ? "failed" : "stayed healthy"}: ${copyName(e.result.spec)}`;
    case "rebuild_checked":
      return e.matches ? "The untouched copy fails the same way as the live shop" : "The untouched copy does not match the live shop";
    case "verdict":
      return `Verdict on ${e.theoryId}: ${e.verdict.status === "proven" ? "proven" : e.verdict.status === "ruled_out" ? "ruled out" : "not proven"}`;
    case "repair_chosen":
      return `Repair chosen: ${e.repair.title}`;
    case "repair_tested":
      return e.healthy ? "Repair worked on a copy" : "Repair did not work on a copy";
    case "approval_needed":
      return "Waiting for a person to approve";
    case "approved":
      return e.by === "person" ? "Approved by a person" : "Approved by the low-risk rule";
    case "declined":
      return "Declined by a person";
    case "rollout_step":
      return `Repair on ${e.percent}% of traffic: ${e.ok ? "healthy" : "failing"}`;
    case "rolled_back":
      return "Repair undone automatically";
    case "resumed":
      return `Engine resumed. ${plural(e.skipped, "finished step")} reused`;
    case "learned":
      return "Saved to memory";
    case "closed":
      return e.outcome === "resolved" ? "Closed: resolved" : "Closed: needs a person";
  }
}

const shortName = (c: Change): string => (c.op.t === "setting" ? c.op.key : c.op.t === "traffic" ? "the traffic rise" : c.op.t === "bank" ? "the slow bank" : c.op.t === "migration" ? "the database change" : `"${c.title}"`);

/** Agents call changes c1, c2 and so on. A reader sees a name instead, or nothing where the code only repeats. */
export function withNames(text: string, changes: Change[]): string {
  const said = text
    .replace(/ \(c\d+(?:(?:, | and |, and |\/)c\d+)*\)/g, "")
    .replace(/ (?:in|from) c\d+\b(?!'|\/|,| and c| or c)/g, "")
    .replace(/\bc\d+\b/g, (id) => {
      const c = changes.find((x) => x.id === id);
      return c ? shortName(c) : id;
    });
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/** The part of the shop a person should look at first: the one shown in red, else the most unusual one. */
export function brokenNode(view: IncidentView): NodeId {
  const { fingerprint, nodes } = view.facts;
  const score = (n: NodeStat) => (fingerprint.kind === "slow" ? n.p95 / Math.max(1, n.baselineP95) : n.errorRate);
  const inside = nodes.filter((n) => n.node !== "gateway").sort((a, b) => score(b) - score(a));
  const worst = inside.find((n) => nodeState(n) === "fail") ?? inside[0];
  return worst && score(worst) > (fingerprint.kind === "slow" ? 1.5 : 0.02) ? worst.node : "gateway";
}
