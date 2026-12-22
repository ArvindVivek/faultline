/**
 * Practice and exam outages. A drill only counts if code can show it is fair: it raises the
 * alarm, removing the causes heals it, and every listed cause really matters.
 */
import { plan, sameOp } from "../src/core/faults";
import { runSpec } from "../src/core/lab/run";
import { composeScenario } from "../src/core/scenarios";
import type { ChangeOp, DecoyId, FaultId, IncidentFacts, RunSpec, Scenario } from "../src/core/types";
import type { Capture } from "../src/core/shop/live";
import { breakShop } from "./harness";
import { freshDb } from "./node-db";

export interface Drill {
  scenario: Scenario;
  accepted: boolean;
  why: string;
  /** Change ids of the true causes, in the captured incident. */
  truth: string[];
}

export const truthOf = (s: Scenario, facts: IncidentFacts): string[] => {
  const ops: ChangeOp[] = plan(s).causes.map((c) => c.op);
  return facts.changes.filter((c) => ops.some((o) => sameOp(o, c.op))).map((c) => c.id);
};

export async function fails(facts: IncidentFacts, omit: string[]): Promise<boolean> {
  const db = await freshDb();
  try {
    const spec: RunSpec = { id: `check:${omit.join("+")}`, arm: "fixed", suspects: omit, omit, secondPass: {}, variant: 0 };
    return (await runSpec(db, facts, spec)).failed;
  } finally {
    await db.close();
  }
}

export async function checkDrill(s: Scenario): Promise<{ drill: Drill; capture: Capture | null }> {
  const reject = (why: string) => ({ drill: { scenario: s, accepted: false, why, truth: [] }, capture: null });
  const broken = await breakShop(s);
  if (!broken) return reject("The shop coped, so there was no outage.");
  const { facts } = broken.capture;
  const truth = truthOf(s, facts);
  if (truth.length !== s.faults.length) return reject("The alarm rang before every cause had taken effect.");
  if (!(await fails(facts, []))) return reject("The copy did not fail like the live shop.");
  if (await fails(facts, truth)) return reject("Removing the causes did not heal the shop.");
  if (truth.length === 2) {
    const all = facts.changes.map((c) => c.id);
    for (const [i, id] of truth.entries()) {
      const other = truth[1 - i]!;
      const healsWithoutIt = !(await fails(facts, [id]));
      const otherIsEnough = await fails(facts, all.filter((x) => x !== other));
      if (healsWithoutIt && otherIsEnough) continue; // cannot happen for a fair pair, kept for safety
      if (!healsWithoutIt && !(await fails(facts, all.filter((x) => x !== id)))) return reject("One of the two causes does nothing, so there is no single right answer.");
    }
  }
  return { drill: { scenario: s, accepted: true, why: "It breaks the shop, and removing the causes heals it.", truth }, capture: broken.capture };
}

/**
 * The exams are fixed here in code, and practice never uses them. Running the first one exposed a
 * flaw in an extra test. Fixing it means the first exam is no longer unseen, so the second was
 * written before the fixed version ran. That one exposed a half proof and a missing repair, so the
 * third was written before those fixes were graded. A review then found more half proofs outside the
 * exams, so the fourth leans on outages with two causes. All results are published.
 */
const ALL: DecoyId[] = ["banner_deploy", "receipt_deploy", "label_deploy", "log_setting"];
const exam: [FaultId[], DecoyId[], boolean][] = [
  [["connection_leak"], ALL, false],
  [["memory_leak"], ["receipt_deploy", "label_deploy", "log_setting"], false],
  [["missing_index"], ["banner_deploy", "receipt_deploy", "log_setting"], true],
  [["bad_deploy"], ["banner_deploy", "receipt_deploy", "label_deploy"], false],
  [["small_pool"], ["banner_deploy", "receipt_deploy", "label_deploy"], false],
  [["chatty_deploy"], ["banner_deploy", "label_deploy", "log_setting"], false],
  [["slow_bank"], ["receipt_deploy", "banner_deploy", "log_setting"], false],
  [["short_timeout"], ["receipt_deploy", "label_deploy"], true],
  [["slow_bank", "short_timeout"], ["banner_deploy", "label_deploy", "log_setting"], false],
  [["traffic_spike", "smaller_payment_pool"], ["banner_deploy", "receipt_deploy", "log_setting"], false],
  [["missing_index", "bad_deploy"], ["banner_deploy", "log_setting"], false],
  [["bad_deploy", "short_timeout"], ["banner_deploy", "receipt_deploy"], false],
];
const second: [FaultId[], DecoyId[], boolean][] = [
  [["traffic_spike"], ["banner_deploy", "receipt_deploy", "log_setting"], false],
  [["smaller_payment_pool"], ["banner_deploy", "label_deploy", "receipt_deploy"], false],
  [["missing_index"], ["label_deploy", "banner_deploy", "receipt_deploy"], false],
  [["connection_leak"], ["log_setting", "label_deploy", "receipt_deploy"], true],
  [["memory_leak"], ["banner_deploy", "log_setting", "label_deploy"], false],
  [["chatty_deploy"], ["receipt_deploy", "log_setting", "banner_deploy"], false],
  [["small_pool"], ["label_deploy", "log_setting", "banner_deploy"], false],
  [["slow_bank", "short_timeout"], ["receipt_deploy", "log_setting"], false],
  [["slow_bank", "bad_deploy"], ["label_deploy", "log_setting", "receipt_deploy"], false],
  [["memory_leak", "bad_deploy"], ["banner_deploy", "log_setting"], false],
  [["memory_leak", "short_timeout"], ["label_deploy", "receipt_deploy"], false],
  [["missing_index", "short_timeout"], ["banner_deploy", "label_deploy"], false],
];
const third: [FaultId[], DecoyId[], boolean][] = [
  [["bad_deploy"], ["log_setting", "receipt_deploy", "label_deploy"], true],
  [["missing_index"], ["receipt_deploy", "log_setting", "banner_deploy"], false],
  [["traffic_spike"], ["label_deploy", "receipt_deploy", "banner_deploy"], false],
  [["short_timeout"], ["banner_deploy", "log_setting", "label_deploy"], false],
  [["slow_bank"], ["label_deploy", "receipt_deploy", "log_setting"], false],
  [["small_pool"], ["receipt_deploy", "banner_deploy", "label_deploy"], true],
  [["slow_bank", "short_timeout"], ["label_deploy", "banner_deploy", "receipt_deploy"], false],
  [["bad_deploy", "chatty_deploy"], ["label_deploy", "receipt_deploy"], false],
  [["memory_leak", "missing_index"], ["receipt_deploy", "log_setting"], false],
  [["chatty_deploy", "short_timeout"], ["banner_deploy", "log_setting"], false],
  [["connection_leak", "short_timeout"], ["label_deploy", "receipt_deploy"], false],
  [["memory_leak", "smaller_payment_pool"], ["banner_deploy", "receipt_deploy"], false],
];
const fourth: [FaultId[], DecoyId[], boolean][] = [
  [["memory_leak"], ["receipt_deploy", "banner_deploy", "label_deploy"], true],
  [["small_pool"], ["log_setting", "receipt_deploy", "banner_deploy"], false],
  [["smaller_payment_pool"], ["receipt_deploy", "log_setting", "label_deploy"], true],
  [["missing_index", "traffic_spike"], ["label_deploy", "receipt_deploy"], false],
  [["memory_leak", "small_pool"], ["receipt_deploy", "log_setting", "label_deploy"], false],
  [["connection_leak", "missing_index"], ["receipt_deploy", "log_setting"], false],
  [["slow_bank", "traffic_spike"], ["banner_deploy", "log_setting"], false],
  [["small_pool", "smaller_payment_pool"], ["label_deploy", "banner_deploy"], false],
  [["memory_leak", "chatty_deploy"], ["label_deploy", "banner_deploy"], false],
  [["connection_leak", "bad_deploy"], ["label_deploy", "log_setting", "receipt_deploy"], false],
  [["slow_bank", "small_pool"], ["receipt_deploy", "label_deploy"], false],
  [["short_timeout", "traffic_spike"], ["log_setting", "label_deploy"], false],
];
const make = (list: typeof exam) => list.map(([f, d, n]) => composeScenario(f, d, n));
export const EXAMS = [make(exam), make(second), make(third), make(fourth)] as const;

export const DECOYS = ALL;
