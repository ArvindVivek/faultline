/** Plays the built-in outages with real Claude answers and saves them for the app. Costs no API money. */
import { SCENARIOS } from "../src/core/scenarios";
import lessons from "../src/data/lessons.json";
import { runIncident } from "./harness";
import { calls, recordingAsk } from "./subscription";

const only = process.argv[2];
const ask = recordingAsk(new URL("../public/recordings.json", import.meta.url));
for (const s of SCENARIOS.filter((x) => !only || x.id === only)) {
  const out = await runIncident(s, "FL-1", ask, { lessons });
  if (!out) throw new Error(`${s.id} did not break the shop`);
  const { view: v } = out;
  console.log(`\n${s.id}: ${v.outcome}. ${v.summary}`);
  for (const [who, a] of Object.entries(v.agents)) {
    console.log(`  ${who} (${a!.answer?.source}, ${a!.answer?.calls} calls): ${a!.answer?.summary}`);
    if (process.argv[3]) for (const f of a!.answer?.findings ?? []) console.log(`     - ${f.text} [${f.evidence.join(", ")}]`);
  }
  for (const t of v.theories) console.log(`  [${t.from}] ${t.suspects.join("+")} ${t.claim} -> ${t.verdict?.status}`);
  for (const b of v.blocked) console.log("  blocked:", b.what.slice(0, 100));
}
console.log(`\n${calls} new answers`);
process.exit(0);
