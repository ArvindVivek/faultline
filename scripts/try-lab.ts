/** Runs the full set of experiments on every change of every scenario, with no AI. */
import type { RunResult, RunSpec } from "../src/core/types";
import { runSpec } from "../src/core/lab/run";
import { onItsOwn, putBack, unrelated, untouched, without } from "../src/core/lab/specs";
import { LiveShop } from "../src/core/shop/live";
import { SCENARIOS } from "../src/core/scenarios";
import { decideCause, rebuildMatches } from "../src/core/verdict";
import { freshDb } from "./node-db";

const only = process.argv[2];
const once = (specs: RunSpec[]) => specs.slice(0, 1);
for (const s of SCENARIOS.filter((x) => !only || x.id === only)) {
  const live = await freshDb();
  const shop = new LiveShop(live, s);
  let cap = null;
  while (!cap && shop.now < 45_000) cap = await shop.second();
  await live.close();
  if (!cap) { console.log(s.id, "COPED"); continue; }
  const { facts } = cap;
  const run = async (specs: RunSpec[]) => {
    const out: RunResult[] = [];
    for (const spec of once(specs)) { const db = await freshDb(); out.push(await runSpec(db, facts, spec)); await db.close(); }
    return out;
  };
  const base = await run(untouched());
  const shared = await run(unrelated());
  console.log(`\n${s.id}: live ${JSON.stringify(facts.fingerprint)} copy ${JSON.stringify(base[0]!.fingerprint)} unrelated ${shared[0]!.failed} (${base[0]!.wallMs}ms/${shared[0]!.wallMs}ms)`);
  for (const c of facts.changes) {
    const e = { rebuildMatches: rebuildMatches(base, facts.fingerprint), suspects: [c.id], fixed: await run(without([c.id])), isolation: await run(onItsOwn([c.id], facts.changes)), putback: await run(putBack([c.id])), unrelated: shared, counter: [] };
    const v = decideCause(e);
    console.log(`  ${c.id} ${c.title} @${c.at} -> ${v.status}: ${v.reason}`);
  }
}
process.exit(0);
