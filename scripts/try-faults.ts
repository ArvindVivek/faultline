/** Prints when each fault breaks the shop and how. Used to tune the fault list. */
import type { FaultId, Scenario } from "../src/core/types";
import { GIVE_UP_MS, LiveShop } from "../src/core/shop/live";
import { SCENARIOS, composeScenario } from "../src/core/scenarios";
import { freshDb } from "./node-db";

const faults: FaultId[] = ["connection_leak","missing_index","memory_leak","bad_deploy","small_pool","chatty_deploy","slow_bank","short_timeout","traffic_spike","smaller_payment_pool"];
const list: Scenario[] = [...SCENARIOS, ...faults.map((f) => composeScenario([f], [], false))];
for (const s of list) {
  const t = performance.now();
  const db = await freshDb();
  const shop = new LiveShop(db, s);
  let cap = null;
  while (!cap && shop.now < GIVE_UP_MS) cap = await shop.second();
  const f = cap?.facts;
  console.log(s.id.padEnd(28), f ? `alarm ${f.detectedAt / 1000}s ${f.fingerprint.route} ${f.fingerprint.kind} ${f.fingerprint.error} ${f.fingerprint.errorRate} p95 ${f.fingerprint.p95} n=${f.tape.length} [${f.changes.map((c) => `${c.at / 1000}:${c.op.t}${"factor" in c.op ? c.op.factor : ""}`)}]` : "COPED", `${Math.round(performance.now() - t)}ms`);
  await db.close();
}
process.exit(0);
