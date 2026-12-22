import type { Change, ChangeOp, DecoyId, FaultId, NodeId, Scenario } from "./types";
import { COMMITS, HEALTHY } from "./shop/config";
import { CREATE_ITEM_INDEX, DROP_ITEM_INDEX } from "./shop/schema";

/** When things happen, in shop time. The misleading change lands just before the failure shows. */
export const CAUSE_AT = 5000;
const SECOND_CAUSE_AT = 7000;

/** Faults that only hurt in company. Alone, `faultOp` gives them a harsher value. */
const PARTNER: Partial<Record<FaultId, FaultId>> = {
  short_timeout: "slow_bank",
  slow_bank: "short_timeout",
  traffic_spike: "smaller_payment_pool",
  smaller_payment_pool: "traffic_spike",
};

export function faultOp(fault: FaultId, all: FaultId[]): ChangeOp {
  const paired = PARTNER[fault] !== undefined && all.includes(PARTNER[fault]);
  const pay = HEALTHY.settings.payments;
  switch (fault) {
    case "connection_leak":
      return { t: "deploy", service: "cart", commit: "coupon-check" };
    case "memory_leak":
      return { t: "deploy", service: "gateway", commit: "page-cache" };
    case "bad_deploy":
      return { t: "deploy", service: "payments", commit: "round-totals" };
    case "chatty_deploy":
      return { t: "deploy", service: "inventory", commit: "stock-loop" };
    case "missing_index":
      return { t: "migration", name: "0042_tidy_indexes", up: DROP_ITEM_INDEX, down: CREATE_ITEM_INDEX };
    case "small_pool":
      return { t: "setting", service: "inventory", key: "poolSize", from: HEALTHY.settings.inventory.poolSize, to: 1 };
    case "slow_bank":
      return { t: "bank", factor: paired ? 3 : 14 };
    case "short_timeout":
      return { t: "setting", service: "payments", key: "bankTimeoutMs", from: pay.bankTimeoutMs, to: paired ? 250 : 90 };
    case "traffic_spike":
      return { t: "traffic", factor: paired ? 3 : 7 };
    case "smaller_payment_pool":
      return { t: "setting", service: "payments", key: "poolSize", from: pay.poolSize, to: paired ? 1 : 0 };
  }
}

export function decoyOp(decoy: DecoyId): ChangeOp {
  switch (decoy) {
    case "banner_deploy":
      return { t: "deploy", service: "gateway", commit: "holiday-banner" };
    case "receipt_deploy":
      return { t: "deploy", service: "payments", commit: "receipt-wording" };
    case "label_deploy":
      return { t: "deploy", service: "inventory", commit: "stock-labels" };
    case "log_setting":
      return { t: "setting", service: "cart", key: "logLevel", from: "info", to: "debug" };
  }
}

/** About when each fault starts to hurt, so a decoy can land right before it. */
const ONSET: Record<FaultId, number> = {
  connection_leak: 14000,
  memory_leak: 11000,
  bad_deploy: 6500,
  chatty_deploy: 7500,
  missing_index: 7500,
  small_pool: 7500,
  slow_bank: 7500,
  short_timeout: 7500,
  traffic_spike: 7500,
  smaller_payment_pool: 7500,
};

export interface PlannedChange {
  at: number;
  op: ChangeOp;
}

/** The hidden truth of a scenario. Only the injector and the scorer may read `causes`. */
export function plan(s: Scenario): { causes: PlannedChange[]; decoys: PlannedChange[] } {
  const causes = s.faults.map((f, i) => ({ at: i === 0 ? CAUSE_AT : SECOND_CAUSE_AT, op: faultOp(f, s.faults) }));
  const onset = Math.max(...s.faults.map((f) => ONSET[f]));
  // Every second one lands before the cause, so neither "blame the newest" nor "blame the oldest" works.
  const decoys = s.decoys.map((d, i) => ({ at: i % 2 === 0 ? onset - 500 + i * 200 : 2000 + i * 500, op: decoyOp(d) }));
  return { causes, decoys };
}

export function changeTitle(op: ChangeOp): string {
  switch (op.t) {
    case "deploy":
      return COMMITS[op.commit]!.title;
    case "setting":
      return `Set ${op.service} ${op.key} from ${op.from} to ${op.to}`;
    case "migration":
      return `Database migration ${op.name}`;
    case "traffic":
      return `Traffic rose to about ${round1(op.factor)} times normal`;
    case "bank":
      return `The bank now answers about ${round1(op.factor)} times slower`;
  }
}

export function changeNode(op: ChangeOp): NodeId {
  if (op.t === "migration") return "postgres";
  if (op.t === "traffic") return "gateway";
  if (op.t === "bank") return "bank";
  return op.service;
}

export function changeDiff(op: ChangeOp): string {
  switch (op.t) {
    case "deploy":
      return COMMITS[op.commit]!.diff;
    case "setting":
      return `${op.service} settings\n-  ${op.key}: ${op.from}\n+  ${op.key}: ${op.to}`;
    case "migration":
      return `migrations/${op.name}.sql\n+  ${op.up};`;
    case "traffic":
      return "Measured from arriving requests. Nobody on the team changed this.";
    case "bank":
      return "Measured from the bank's answer times. Nobody on the team changed this.";
  }
}

export function toChange(id: string, at: number, op: ChangeOp): Change {
  return {
    id,
    at,
    op,
    title: changeTitle(op),
    service: changeNode(op),
    origin: op.t === "traffic" || op.t === "bank" ? "outside" : "ours",
    diff: changeDiff(op),
  };
}

/** Two operations that mean the same thing, allowing for measured factors being approximate. */
export function sameOp(a: ChangeOp, b: ChangeOp): boolean {
  if (a.t !== b.t) return false;
  if (a.t === "deploy" && b.t === "deploy") return a.commit === b.commit;
  if (a.t === "setting" && b.t === "setting") return a.service === b.service && a.key === b.key;
  if (a.t === "migration" && b.t === "migration") return a.name === b.name;
  return true;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
