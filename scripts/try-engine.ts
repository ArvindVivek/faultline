/** Plays incidents start to finish with no AI and prints how each one ended. */
import { SCENARIOS } from "../src/core/scenarios";
import { runIncident } from "./harness";

const only = process.argv[2];
for (const s of SCENARIOS.filter((x) => !only || x.id === only)) {
  const t = performance.now();
  const out = await runIncident(s, "FL-1", async () => null);
  if (!out) { console.log(s.id, "COPED"); continue; }
  const { view: v } = out;
  console.log(`\n${s.id}: ${v.outcome} (${Math.round((performance.now() - t) / 1000)}s, ${v.runs.length} runs, ${v.rows.length} rows)\n  ${v.summary}`);
  for (const x of v.theories) console.log(`  [${x.from} r${x.round}] ${x.suspects.join("+")} ${x.verdict?.status}: ${x.verdict?.reason}`);
  console.log(`  repair ${v.repair?.title} / ${v.approval} / ${v.rollout.map((r) => `${r.percent}% ${r.ok} ${r.note}`).join(" | ")}`);
  for (const b of v.blocked) console.log("  blocked:", b.what.slice(0, 90));
}
process.exit(0);
