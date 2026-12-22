/** Saves one real run of "The innocent deploy", with its recorded answers, for the landing page. */
import { readFileSync, writeFileSync } from "node:fs";
import { answerKey } from "../src/core/engine/ask";
import { SCENARIOS } from "../src/core/scenarios";
import { runIncident } from "./harness";

const file = (p: string) => new URL(p, import.meta.url);
const recordings = JSON.parse(readFileSync(file("../public/recordings.json"), "utf8")) as Record<string, unknown>;
const lessons = JSON.parse(readFileSync(file("../src/data/lessons.json"), "utf8")) as string[];
const out = await runIncident(
  SCENARIOS[0]!,
  "FL-1",
  async (step, input) => {
    const found = recordings[await answerKey(step, input)];
    if (!found) throw new Error(`no recorded answer for ${step}: record the scenario again`);
    return { output: found as never, source: "recorded" };
  },
  { lessons },
);
const view = structuredClone(out!.view);
view.facts.tape = []; // thousands of requests nobody looks at here
view.rows = [];
writeFileSync(file("../src/data/example.json"), `${JSON.stringify(view)}\n`);
console.log(view.outcome, view.summary, JSON.stringify(view).length, "bytes");
process.exit(0);
