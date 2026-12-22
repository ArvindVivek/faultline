import type { Evidence, Fingerprint, RunResult, RunSpec, Verdict } from "./types";
import { sameFailure } from "./shop/health";

const allFail = (runs: RunResult[]) => runs.length > 0 && runs.every((r) => r.failed);
const allHealthy = (runs: RunResult[]) => runs.length > 0 && runs.every((r) => !r.failed);

/** Does an untouched copy fail the way the live shop did? If not, no experiment on it counts. */
export function rebuildMatches(untouched: RunResult[], live: Fingerprint): boolean {
  return allFail(untouched) && untouched.some((r) => sameFailure(r.fingerprint, live));
}

/** Is the suspect taken out in this extra test? Then the shop must be healthy. If it stays, the shop must fail. */
export const counterExpectsFailure = (spec: RunSpec): boolean => !spec.suspects.every((id) => spec.omit.includes(id));
export const counterHolds = (r: RunResult): boolean => r.failed === counterExpectsFailure(r.spec);

/**
 * The only place a cause is ever named. No AI is involved: the same runs always give the same
 * verdict, and a missing or mixed result can only end in "not proven". A proof is only as good as
 * the copies behind it: a second failure too slow to show in any copy would go unnoticed.
 */
export function decideCause(e: Evidence): Verdict {
  if (!e.rebuildMatches) return notProven("The copies did not fail the way the live shop did, so nothing tested on them counts.");
  if (e.fixed.length === 0) return notProven("It was not tested.");
  if (!allHealthy(e.fixed)) {
    if (allFail(e.isolation)) return notProven("It breaks the shop by itself, but removing it was not enough. Something else is failing too.");
    if (allFail(e.fixed) && allHealthy(e.isolation)) return ruledOut("The shop kept failing without it.");
    return notProven("Its copies did not agree with each other, or some are missing.");
  }
  if (e.isolation.length === 0) return notProven("It was not tested on its own.");
  if (!allFail(e.isolation)) return notProven("Removing it helps, but on its own it does no harm. It needs something else to cause this.");
  if (!allFail(e.putback) || e.putback.some((r) => r.midFailed)) return notProven("Putting it back did not bring the failure back.");
  if (!allFail(e.unrelated)) return notProven("An unrelated change and a restart also made the failure stop.");
  if (!e.counter.every(counterHolds)) return notProven("One of the Skeptic's tests came out against it.");
  return { status: "proven", cause: e.suspects, reason: "Without it the shop is healthy. Put back, the failure returns. Nothing else explains it." };
}

const ruledOut = (reason: string): Verdict => ({ status: "ruled_out", reason });
const notProven = (reason: string): Verdict => ({ status: "not_proven", reason });
