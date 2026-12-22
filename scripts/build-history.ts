/**
 * Makes the sample history a new visitor starts with. Every incident is a real run of the engine on
 * a real outage, with the answers real models gave in the exams. Only the dates are chosen, so the
 * list looks like a few weeks of use, and the app labels all of it as sample data.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { answerKey, type Ask } from "../src/core/engine/ask";
import { verifyChain } from "../src/core/engine/journal";
import { composeScenario } from "../src/core/scenarios";
import type { DecoyId, FaultId, JournalRow, MemoryItem } from "../src/core/types";
import { memoryNotes, runIncident } from "./harness";

const file = (p: string) => new URL(p, import.meta.url);
const saved = JSON.parse(readFileSync(file("./data/arena-answers.json"), "utf8")) as Record<string, unknown>;
const lessons = JSON.parse(readFileSync(file("../src/data/lessons.json"), "utf8")) as string[];

/**
 * None of these causes is behind a ready-made outage. If one were, memory would answer it at once
 * and a visitor would never see the agents work.
 */
const PAST: { when: string; title: string; faults: FaultId[]; decoys: DecoyId[]; decline?: boolean }[] = [
  { when: "2026-12-04T10:12:00-08:00", title: "Product pages stop loading", faults: ["small_pool"], decoys: ["log_setting", "receipt_deploy", "banner_deploy"] },
  { when: "2026-12-07T19:41:00-08:00", title: "Checkout stalls in the evening", faults: ["slow_bank", "traffic_spike"], decoys: ["banner_deploy", "log_setting"] },
  { when: "2026-12-09T14:05:00-08:00", title: "Shop goes down every few seconds", faults: ["memory_leak", "chatty_deploy"], decoys: ["label_deploy", "banner_deploy"] },
  { when: "2026-12-12T09:26:00-08:00", title: "Slow pages on a busy morning", faults: ["missing_index", "traffic_spike"], decoys: ["label_deploy", "receipt_deploy"], decline: true },
  { when: "2026-12-15T16:58:00-08:00", title: "Product pages stop loading again", faults: ["small_pool"], decoys: ["label_deploy", "log_setting", "banner_deploy"] },
  { when: "2026-12-17T11:33:00-08:00", title: "Browsing crawls after a release", faults: ["chatty_deploy"], decoys: ["receipt_deploy", "log_setting", "banner_deploy"] },
  { when: "2026-12-20T20:14:00-08:00", title: "Orders fail during the sale", faults: ["short_timeout", "traffic_spike"], decoys: ["log_setting", "label_deploy"] },
];

const realNow = Date.now.bind(Date);
const memory = memoryNotes([] as MemoryItem[]);
const incidents: JournalRow[][] = [];
for (const [i, p] of PAST.entries()) {
  const began = realNow();
  // Real durations, on a chosen day.
  Date.now = () => Date.parse(p.when) + realNow() - began;
  let missed = 0;
  const ask: Ask = async (step, input) => {
    const output = saved[await answerKey(step, input)];
    if (output === undefined) missed++;
    return output === undefined ? null : { output: output as never, source: "recorded" };
  };
  const out = await runIncident({ ...composeScenario(p.faults, p.decoys, false), title: p.title }, `FL-${i + 1}`, ask, {
    lessons,
    memory,
    decision: async () => (p.decline ? "decline" : "approve"),
  });
  if (!out) throw new Error(`${p.title}: the shop coped`);
  const chain = await verifyChain(out.rows);
  if (!chain.ok) throw new Error(`${p.title}: broken chain at ${chain.brokenAt}`);
  incidents.push(out.rows);
  console.log(`FL-${i + 1} ${p.title}: ${out.view.outcome}, ${missed} questions without a saved answer, tape ${JSON.stringify(out.view.facts.tape).length}\n   ${out.view.summary}`);
}
Date.now = realNow;
writeFileSync(file("../public/sample-history.json"), JSON.stringify({ rows: incidents.flat(), memory: memory.items }));
console.log("memory:", memory.items.map((m) => `${m.incidentId} x${m.timesSeen}`).join(", "));
process.exit(0);
