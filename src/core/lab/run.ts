import type { PGlite } from "@electric-sql/pglite";
import type { ChangeOp, IncidentFacts, RequestRecord, RunResult, RunSpec, ServiceId, ShopRequest } from "../types";
import { SERVICES } from "../types";
import { fingerprint, measureHealth, p95 } from "../shop/health";
import { applyActions } from "../shop/live";
import { Traffic, shift, thin } from "../shop/traffic";
import { World } from "../shop/world";

/** A copy counts as failing if any of its last few seconds look failing. */
const CHECK_SECONDS = 4;
/**
 * How long a copy goes on after the recording ends. The slowest single fault needs about 35 s of
 * shop time to show, and a copy that stops sooner could call half a cause the whole one.
 */
export const AFTER_MS = 45_000;
/** Time for queues to clear after a change, before the copy is judged. */
const SETTLE_MS = 10_000;

/** The harmless change of the "unrelated" arm: turn on more logging. */
export const HARMLESS: ChangeOp = { t: "setting", service: "gateway", key: "logLevel", from: "info", to: "debug" };
export const ALL_SERVICES: ServiceId[] = [...SERVICES];

/**
 * Rebuilds the outage in a sealed copy and runs one experiment on it.
 * healthy snapshot + change log + recorded traffic = the same outage again. Some copies then go on
 * with new shoppers, to see what a longer look would show.
 */
export async function runSpec(db: PGlite, facts: IncidentFacts, spec: RunSpec): Promise<RunResult> {
  const began = performance.now();
  const records: RequestRecord[] = [];
  const world = new World(db, { onRequest: (r) => records.push(r) });
  const end = facts.tapeEnd;

  world.schedule(facts.changes.filter((c) => !spec.omit.includes(c.id)));
  world.send(tapeFor(facts, spec.omit, spec.variant));
  await world.runUntil(end);
  const mid = judge(records, end);

  let final = mid;
  const { apply = [], op = [], restart = [] } = spec.secondPass ?? {};
  const changed = !!spec.repair || apply.length + op.length + restart.length > 0;
  // A run that only goes on for longer has its answer as soon as it fails.
  if (changed || (spec.secondPass && !mid.failed)) {
    const stillOut = spec.omit.filter((id) => !apply.includes(id));
    for (const id of apply) await world.apply(facts.changes.find((c) => c.id === id)!.op);
    for (const o of op) await world.apply(o);
    for (const service of restart) world.restart(service);
    if (spec.repair) await applyActions(world, spec.repair, facts.changes);
    world.send(crowdAfter(facts, stillOut, spec.variant), end);
    // After a change, only requests that came later count: nothing can rescue one that was already stuck.
    const judged = () => (changed ? records.filter((r) => r.at >= end) : records);
    final = { failed: false, print: null };
    for (let t = end + 1000; t <= end + AFTER_MS && !final.failed; t += 1000) {
      await world.runUntil(t);
      if (changed && t < end + SETTLE_MS) continue;
      const health = measureHealth(judged(), t);
      if (health.failing) final = { failed: true, print: fingerprint(health) };
    }
  }

  return {
    spec,
    failed: final.failed,
    fingerprint: final.print,
    ...(changed ? { midFailed: mid.failed, changedAt: end } : {}),
    series: perSecond(records, world.clock.now),
    requests: records.length,
    wallMs: Math.round(performance.now() - began),
  };
}

function judge(records: RequestRecord[], to: number) {
  for (let i = 0; i < CHECK_SECONDS; i++) {
    const health = measureHealth(records, to - i * 1000);
    if (health.failing) return { failed: true, print: fingerprint(health) };
  }
  return { failed: false, print: null };
}

function tapeFor(facts: IncidentFacts, omit: string[], variant: number): ShopRequest[] {
  const spike = facts.changes.find((c) => c.op.t === "traffic");
  const factor = spike?.op.t === "traffic" ? spike.op.factor : 1;
  if (variant >= 100) {
    // Different shoppers with the same busyness, to check the result is not about one set of requests.
    const calm = !spike || omit.includes(spike.id);
    const factorAt = (t: number) => (calm || t < spike!.at ? 1 : factor);
    return new Traffic({ seed: variant * 977, factorAt, hostileAfter: null }).until(facts.tapeEnd);
  }
  const base = spike && omit.includes(spike.id) ? thin(facts.tape, spike.at, factor) : facts.tape;
  return shift(base, variant);
}

/**
 * New shoppers for after the recording: as many as were arriving when it ended, so a crowd that
 * was there stays there. The same copy always gets the same ones.
 */
function crowdAfter(facts: IncidentFacts, omit: string[], variant: number): ShopRequest[] {
  const spike = facts.changes.find((c) => c.op.t === "traffic");
  const factor = spike?.op.t === "traffic" && !omit.includes(spike.id) ? spike.op.factor : 1;
  const crowd = new Traffic({ seed: 4099 + variant * 977, factorAt: () => factor, hostileAfter: null }).until(AFTER_MS);
  return crowd.map((r) => ({ ...r, id: r.id + 1_000_000 }));
}

function perSecond(records: RequestRecord[], until: number): RunResult["series"] {
  const out: RunResult["series"] = [];
  for (let t = 0; t < until; t += 1000) {
    const bucket = records.filter((r) => r.end > t && r.end <= t + 1000);
    out.push({
      at: t + 1000,
      errorRate: bucket.length ? Math.round((bucket.filter((r) => !r.ok).length / bucket.length) * 100) / 100 : 0,
      p95: p95(bucket.map((r) => r.end - r.at)),
    });
  }
  return out;
}
