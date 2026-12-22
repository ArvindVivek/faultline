import { describe, expect, it } from "vitest";
import { plan, sameOp } from "../src/core/faults";
import { runSpec } from "../src/core/lab/run";
import { repairOptions } from "../src/core/engine/repairs";
import { onItsOwn, repairRuns, untouched, without } from "../src/core/lab/specs";
import { Clock, Slots } from "../src/core/sim/clock";
import { SCENARIOS, composeScenario } from "../src/core/scenarios";
import { LiveShop } from "../src/core/shop/live";
import type { FaultId } from "../src/core/types";
import { breakShop } from "../scripts/harness";
import { freshDb } from "../scripts/node-db";

describe("the clock", () => {
  it("fires timers in order, ties by who came first", async () => {
    const c = new Clock();
    const seen: string[] = [];
    c.at(20, () => seen.push("b"));
    c.at(10, () => seen.push("a"));
    c.at(20, () => seen.push("c"));
    await c.runUntil(15);
    expect([seen.join(""), c.now]).toEqual(["a", 15]);
    await c.runUntil(30);
    expect(seen.join("")).toBe("abc");
  });

  it("holds still while real work is under way", async () => {
    const c = new Clock();
    const seen: number[] = [];
    c.at(5, () => void c.real(() => new Promise((r) => setTimeout(r, 20))).then(() => seen.push(c.now)));
    c.at(6, () => seen.push(c.now));
    await c.runUntil(10);
    expect(seen).toEqual([5, 6]);
  });

  it("hands out slots first come, first served, and gives up on time", async () => {
    const c = new Clock();
    const s = new Slots(c, 1);
    const got: string[] = [];
    void s.take().then(() => got.push("a"));
    void s.take(10).then((ok) => got.push(`b ${ok}`));
    void s.take(100).then((ok) => got.push(`c ${ok}`));
    c.at(50, () => s.release());
    await c.runUntil(200);
    expect(got).toEqual(["a", "b false", "c true"]);
  });
});

describe("the shop on real Postgres", () => {
  it("stays healthy for a minute when nothing is broken", async () => {
    const shop = new LiveShop(await freshDb(), null);
    for (let i = 0; i < 60; i++) {
      await shop.second();
      expect(shop.health().failing, `at ${i} s`).toBe(false);
    }
  });

  it("rebuilds the same outage exactly, then heals without the cause", async () => {
    const { capture } = (await breakShop(SCENARIOS[0]!))!;
    const { facts } = capture;
    const run = async (spec: Parameters<typeof runSpec>[2]) => runSpec(await freshDb(), facts, spec);
    const [copy, again] = [await run(untouched()[0]!), await run(untouched()[0]!)];
    expect(copy.fingerprint).toEqual(facts.fingerprint);
    expect(again.series).toEqual(copy.series);
    expect((await run(without(["c1"])[0]!)).failed).toBe(false);
    expect((await run(without(["c2"])[0]!)).failed).toBe(true);
    expect((await run(onItsOwn(["c1"], facts.changes)[0]!)).failed).toBe(true);
  });

  it("does not blame one change for two failures when the second one is slower to show", async () => {
    const { capture } = (await breakShop(composeScenario(["memory_leak", "bad_deploy"], ["banner_deploy", "log_setting"], false)))!;
    const id = capture.facts.changes.find((c) => c.op.t === "deploy" && c.op.commit === "round-totals")!.id;
    expect((await runSpec(await freshDb(), capture.facts, without([id])[0]!)).failed).toBe(true);
  });

  it("heals a bug and a slow bank only when both are answered", async () => {
    const { facts } = (await breakShop(composeScenario(["slow_bank", "bad_deploy"], ["label_deploy", "log_setting", "receipt_deploy"], false)))!.capture;
    const cause = facts.changes.filter((c) => c.op.t === "bank" || (c.op.t === "deploy" && c.op.commit === "round-totals"));
    const healed: boolean[] = [];
    for (const o of repairOptions(cause)) healed.push(!(await runSpec(await freshDb(), facts, repairRuns(o.id, o.actions)[0]!)).failed);
    expect(healed).toEqual([false, false, true]);
  });

  it.each<[FaultId, FaultId]>([["missing_index", "traffic_spike"], ["memory_leak", "small_pool"]])("keeps failing without %s when %s broke it too", async (a, b) => {
    const s = composeScenario([a, b], ["banner_deploy"], false);
    const { facts } = (await breakShop(s))!.capture;
    const cause = plan(s).causes.map((c) => facts.changes.find((x) => sameOp(c.op, x.op))!.id);
    for (const id of cause) expect((await runSpec(await freshDb(), facts, without([id])[0]!)).failed).toBe(true);
    expect((await runSpec(await freshDb(), facts, without(cause)[0]!)).failed).toBe(false);
  });

  const faults: FaultId[] = ["connection_leak", "missing_index", "memory_leak", "bad_deploy", "small_pool", "chatty_deploy", "slow_bank", "short_timeout", "traffic_spike", "smaller_payment_pool"];
  it.each(faults)("raises the alarm for %s", async (fault) => {
    expect(await breakShop(composeScenario([fault], [], false))).not.toBeNull();
  });

  it("never fails because of a misleading change", async () => {
    const shop = new LiveShop(await freshDb(), { ...composeScenario(["bad_deploy"], ["banner_deploy", "receipt_deploy", "label_deploy", "log_setting"], false) });
    // Same outage with its cause taken out: only the four harmless changes are left.
    (shop as unknown as { pending: { op: { t: string; commit?: string } }[] }).pending = (shop as unknown as { pending: { op: { t: string; commit?: string } }[] }).pending.filter((p) => p.op.commit !== "round-totals");
    for (let i = 0; i < 30; i++) {
      await shop.second();
      expect(shop.health().failing).toBe(false);
    }
  });
});
