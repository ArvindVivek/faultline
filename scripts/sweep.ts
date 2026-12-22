/**
 * Every outage a visitor can build: 10 faults alone and all 45 pairs, with no AI.
 *   npx tsx scripts/sweep.ts <part> <parts>   runs one part and writes .scratch/sweep-<part>.json
 *   npx tsx scripts/sweep.ts publish          joins the parts into src/data/sweep.json
 * The proven cause is scored however the incident ended, so a wrong proof can never hide behind a
 * failed repair.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { FAULT_INFO, composeScenario } from "../src/core/scenarios";
import type { FaultId } from "../src/core/types";
import { truthOf } from "./drills";
import { runIncident } from "./harness";

type Grade = "right" | "half" | "none";
interface Row { title: string; faults: string[]; truth: string[]; proven: string[]; grade: Grade; outcome: string; failsLater: boolean }

const file = (p: string) => new URL(p, import.meta.url);
const F = Object.keys(FAULT_INFO) as FaultId[];
const LIST = [...F.map((f) => [f]), ...F.flatMap((a, i) => F.slice(i + 1).map((b) => [a, b]))];

/** "half" covers any proven set that is not exactly the truth. */
export const grade = (proven: string[], truth: string[]): Grade =>
  proven.length === 0 ? "none" : [...proven].sort().join() === [...truth].sort().join() ? "right" : "half";

async function run(part: number, parts: number): Promise<void> {
  const rows: Row[] = [];
  for (const faults of LIST.filter((_, i) => i % parts === part)) {
    const s = composeScenario(faults, ["banner_deploy"], false);
    const out = await runIncident(s, "FL-1", async () => null);
    if (!out) {
      console.log("coped", s.title);
      continue;
    }
    const proven = out.view.theories.find((t) => t.verdict?.status === "proven")?.suspects ?? [];
    const truth = truthOf(s, out.capture.facts);
    let failsLater = false;
    if (out.view.outcome === "resolved") {
      for (let i = 0; i < 90; i++) {
        await out.shop.second();
        failsLater ||= out.shop.health().failing;
      }
    }
    const row: Row = { title: s.title, faults, truth, proven, grade: grade(proven, truth), outcome: out.view.outcome, failsLater };
    rows.push(row);
    console.log(row.grade, "|", s.title, "|", proven.join("+") || "-", "of", truth.join("+"), "|", row.outcome, row.failsLater ? "FAILS LATER" : "", "|", out.view.repair?.title ?? "", "|", out.view.runs.length, "runs");
    writeFileSync(file(`../.scratch/sweep-${part}.json`), JSON.stringify(rows));
  }
}

function publish(): void {
  const rows: Row[] = [];
  for (let i = 0; existsSync(file(`../.scratch/sweep-${i}.json`)); i++) rows.push(...(JSON.parse(readFileSync(file(`../.scratch/sweep-${i}.json`), "utf8")) as Row[]));
  if (rows.length !== LIST.length) throw new Error(`expected ${LIST.length} rows, got ${rows.length}`);
  const before = JSON.parse(readFileSync(file("./data/sweep-before.json"), "utf8")) as Record<string, Grade>;
  const count = (g: Grade[]) => ({ right: g.filter((x) => x === "right").length, half: g.filter((x) => x === "half").length, none: g.filter((x) => x === "none").length });
  const label = (f: string) => FAULT_INFO[f as FaultId].label;
  const joined = rows.map((r) => ({ title: r.title, truth: r.faults.map(label), before: before[r.faults.join("+")]!, after: r.grade }));
  writeFileSync(
    file("../src/data/sweep.json"),
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        note: "Each outage ran once with one misleading change and no AI. The same set was used to find and fix a flaw, so it shows coverage, not a score on unseen problems.",
        before: count(joined.map((r) => r.before)),
        after: count(joined.map((r) => r.after)),
        rows: joined,
      },
      null,
      1,
    )}\n`,
  );
  console.log("published", rows.length, "fails later:", rows.filter((r) => r.failsLater).map((r) => r.title).join("; ") || "none");
}

if (process.argv[2] === "publish") publish();
else await run(Number(process.argv[2]), Number(process.argv[3]));
process.exit(0);
