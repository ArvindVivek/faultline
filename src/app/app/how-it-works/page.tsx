import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LIMITS, MODELS } from "@/agents/contracts";
import { cx } from "@/components/classes";
import { Block, PAGE, PageTop } from "@/components/page-top";
import { SystemDiagram } from "@/components/system/diagram";
import { MAX_ERROR_RATE, MAX_P95_MS, WINDOW_MS } from "@/core/shop/health";
import type { Evidence, RunResult, Verdict } from "@/core/types";
import { decideCause } from "@/core/verdict";
import { CAPS } from "@/server/store";
import pkg from "../../../../package.json";

export const metadata: Metadata = { title: "How it works" };
export const dynamic = "force-static";

/** Read from the real file while building, so this page can never show a different rule. */
async function decisionCode(): Promise<string> {
  const source = await readFile(path.join(process.cwd(), "src/core/verdict.ts"), "utf8");
  return /export function decideCause[\s\S]*?\n}\n/.exec(source)?.[0].trimEnd() ?? "";
}

const MODEL_NAME = { "claude-haiku-5-5": "Haiku 5.5", "claude-opus-5-6": "Opus 5.6" } as const;

// ---------------------------------------------------------------- the pipeline

interface Step {
  name: string;
  runs: ReactNode;
  reads: string;
  writes: string[];
  by: "Code" | "AI" | "Person or code";
  model?: string;
}
const STEPS: Step[] = [
  { name: "Alarm", runs: `Over the last ${WINDOW_MS / 1000} s, a page has ${MAX_ERROR_RATE * 100}% errors or its slowest 5% take over ${MAX_P95_MS} ms`, reads: "Every request", writes: ["opened"], by: "Code" },
  { name: "Hide customer text", runs: "Everything a shopper typed is withheld from every agent. Attempts to give orders are listed", reads: "Service logs", writes: ["blocked"], by: "Code" },
  { name: "Rebuild", runs: "3 untouched copies have to fail like the live shop", reads: "Database snapshot, change log, recorded requests", writes: ["run_started", "run_finished", "rebuild_checked"], by: "Code" },
  { name: "Recall", runs: "A matching memory becomes the first suspect", reads: "Memory, change log", writes: ["memory_match", "theories"], by: "Code" },
  { name: "Investigate", runs: `3 investigators at once, up to ${LIMITS.lookups} lookups each`, reads: "Traces, logs, query plans, connection pools, change diffs", writes: ["agent_started", "agent_finished", "blocked"], by: "AI", model: MODEL_NAME[MODELS.traces] },
  { name: "Name suspects", runs: `The Lead gives up to ${LIMITS.theories} theories, each with at most ${LIMITS.suspects} changes`, reads: "Findings, change log", writes: ["agent_finished", "theories"], by: "AI", model: MODEL_NAME[MODELS.lead] },
  { name: "Experiment", runs: "Without the suspect, on its own, put back, and an unrelated change. 3 runs each", reads: "Snapshot, changes, recorded requests", writes: ["run_started", "run_finished"], by: "Code" },
  { name: "Challenge", runs: `The Skeptic picks up to ${LIMITS.tests} extra tests from a fixed list. Code runs them`, reads: "Leading theory, list of tests", writes: ["agent_finished", "run_finished"], by: "AI", model: MODEL_NAME[MODELS.skeptic] },
  { name: "Decide", runs: "decideCause(), shown below", reads: "Results of every copy", writes: ["verdict"], by: "Code" },
  { name: "Look again", runs: "Only if nothing was proven: the Lead sees the results and tries once more", reads: "Results of every copy", writes: ["agent_finished", "theories"], by: "AI", model: MODEL_NAME[MODELS.lead_revised] },
  { name: "Search", runs: "Only if that fails too: every change is tested alone, then combined", reads: "Change log", writes: ["theories", "run_finished", "verdict"], by: "Code" },
  { name: "Repair", runs: "The Fixer orders a fixed list. A repair must heal the failing copy 3 times out of 3", reads: "Proven cause, list of repairs", writes: ["repair_chosen", "repair_tested"], by: "AI", model: MODEL_NAME[MODELS.fixer] },
  { name: "Approve", runs: "Low risk goes ahead. High risk waits for a person", reads: "Risk of the repair", writes: ["approval_needed", "approved", "declined"], by: "Person or code" },
  { name: "Roll out", runs: "10%, 50%, then 100% of shoppers, compared with everyone else. Undone if it is not healthy", reads: "Live health of both sides", writes: ["rollout_step", "rolled_back"], by: "Code" },
  { name: "Learn", runs: "Cause and repair are saved once the shop is healthy", reads: "Verdict, rollout", writes: ["learned", "closed"], by: "Code" },
];

// ---------------------------------------------------------------- the verdict

const run = (failed: boolean, more: Partial<RunResult> = {}): RunResult => ({ spec: { id: "", arm: "counter", suspects: ["c1"], omit: ["c1"], variant: 0 }, failed, fingerprint: null, series: [], requests: 0, wallMs: 0, ...more });
const FAILS = [run(true)];
const HEALTHY = [run(false)];
const PROOF: Evidence = { rebuildMatches: true, suspects: ["c1"], fixed: HEALTHY, isolation: FAILS, putback: [run(true, { midFailed: false })], unrelated: FAILS, counter: HEALTHY };

/** Each case is put to the real function while building, so the answers cannot drift from the code. */
const CASES: { when: string; evidence: Evidence }[] = [
  { when: "Untouched copies do not fail like the live shop", evidence: { ...PROOF, rebuildMatches: false } },
  { when: "No copy ran without the suspect", evidence: { ...PROOF, fixed: [] } },
  { when: "Without it: some copies fail, some do not", evidence: { ...PROOF, fixed: [run(false), run(true)], isolation: HEALTHY } },
  { when: "Without it: still fails. On its own: fails", evidence: { ...PROOF, fixed: FAILS } },
  { when: "Without it: still fails. On its own: healthy", evidence: { ...PROOF, fixed: FAILS, isolation: HEALTHY } },
  { when: "No copy ran with only the suspect", evidence: { ...PROOF, isolation: [] } },
  { when: "On its own: healthy", evidence: { ...PROOF, isolation: HEALTHY } },
  { when: "Put back: stays healthy", evidence: { ...PROOF, putback: HEALTHY } },
  { when: "Unrelated change and restart: healthy", evidence: { ...PROOF, unrelated: HEALTHY } },
  { when: "An extra test comes out against it", evidence: { ...PROOF, counter: FAILS } },
  { when: "Every check above passes", evidence: PROOF },
];
const VERDICT: Record<Verdict["status"], string> = { proven: "Proven", ruled_out: "Ruled out", not_proven: "Not proven" };

// ---------------------------------------------------------------- safety, storage, stack

const SAFETY: { name: string; rule: string; where: string }[] = [
  { name: "Gate", rule: "An agent can only name a tool, change or test that exists. Anything else is stopped and shown.", where: "core/engine/gate.ts" },
  { name: "Customer text", rule: "Marked by where it came from, not by what it says. No agent ever sees it.", where: "core/engine/gate.ts" },
  { name: "Input shape", rule: "The server accepts only the exact evidence shape of each step. The prompts live on the server.", where: "server/inputs.ts" },
  { name: "Spend limits", rule: `$${CAPS.totalUsd} in total, $${CAPS.dayUsd} a day, and ${CAPS.visitorCallsPerDay} calls or $${CAPS.visitorUsdPerDay.toFixed(2)} a day per visitor. The worst case is reserved before each call.`, where: "server/store.ts" },
  { name: "No AI available", rule: "Code tests the newest changes first, then combinations. The verdict rules stay the same.", where: "core/engine/engine.ts" },
  { name: "Approval", rule: "Database changes, turning shoppers away and unpaid orders wait for a person.", where: "core/engine/repairs.ts" },
  { name: "Undo", rule: "Every repair has a way back. A gradual one is undone by itself if the repaired side is not healthy.", where: "core/engine/engine.ts" },
  { name: "Journal", rule: "Each row holds a SHA-256 hash of itself and the row before it. An edited row, or one taken from the middle, breaks the chain. Without its last rows an incident shows as unfinished.", where: "core/engine/journal.ts" },
];

const version = (name: keyof typeof pkg.dependencies | keyof typeof pkg.devDependencies) => ({ ...pkg.dependencies, ...pkg.devDependencies })[name].replace("^", "");
const STACK: { name: string; version: string; use: string }[] = [
  { name: "Next.js", version: version("next"), use: "Website and the /api/agent route, on Vercel" },
  { name: "React", version: version("react"), use: "Every screen, drawn from journal rows" },
  { name: "PGlite", version: version("@electric-sql/pglite"), use: "Postgres in WebAssembly: the shop and every copy" },
  { name: "Anthropic SDK", version: version("@anthropic-ai/sdk"), use: "Calls to Claude Haiku 5.5 and Opus 5.6" },
  { name: "Supabase", version: version("@supabase/supabase-js"), use: "Saved answers and the AI budget" },
  { name: "zod", version: version("zod"), use: "Checks every agent answer and every request" },
  { name: "TypeScript", version: version("typescript"), use: "All of the code" },
  { name: "Vitest, Playwright", version: `${version("vitest")}, ${version("@playwright/test")}`, use: "Unit tests, and tests in a real browser" },
];

const REAL = ["Postgres, running in your browser", "Every request, failure and experiment", "The AI answers. Ready-made outages play back saved ones", "The stop button, the undo and the journal"];
const MADE_UP = ["The shop, its shoppers and the bank", "The clock. The shop runs on its own time", "The outage. You pick it, and the agents are never told", "The dates on the sample incidents"];

// ---------------------------------------------------------------- page

const HEAD = "h-8 px-3 text-left text-xs font-normal text-ink-3 first:pl-6 last:pr-6";
const ROW = "border-b align-top last:border-b-0 max-lg:block max-lg:px-4 max-lg:py-3 sm:max-lg:px-6";
const CELL = "max-lg:block lg:px-3 lg:py-2 lg:first:pl-6 lg:last:pr-6";

export default async function HowItWorks() {
  const code = await decisionCode();
  return (
    <div className={PAGE}>
      <PageTop title="How it works" line="Agents suggest. Experiments test. Code decides." />

      <Block id="parts" title="Architecture" line="The shop, the experiments and the engine all run in your browser. Only AI calls leave it.">
        <div className="px-2 pb-6 sm:px-6">
          <SystemDiagram />
        </div>
      </Block>

      <Block id="pipeline" title="One incident, step by step" line="Every step is written to the journal, so a stopped engine carries on where it was." meta={`${STEPS.length} steps`}>
        <Table label="Pipeline" heads={["Step", "What runs", "Reads", "Writes to the journal", "Who"]}>
          {STEPS.map((s, i) => (
            <tr key={s.name} role="row" className={ROW}>
              <th scope="row" role="rowheader" className={cx(CELL, "text-left font-medium whitespace-nowrap")}>
                <span className="num mr-2.5 inline-block text-xs font-normal text-ink-3 lg:w-4 lg:text-right">{i + 1}</span>
                {s.name}
              </th>
              <td role="cell" className={cx(CELL, "text-ink-2 lg:w-[34%]")}>{s.runs}</td>
              <td role="cell" className={cx(CELL, "text-ink-2 max-lg:flex lg:w-[22%]")}>
                <Label>Reads</Label>
                {s.reads}
              </td>
              <td role="cell" className={cx(CELL, "num text-xs leading-5 text-ink-3 max-lg:flex")}>
                <Label>Writes</Label>
                {s.writes.join(", ")}
              </td>
              <td role="cell" className={cx(CELL, "text-xs leading-5 whitespace-nowrap max-lg:flex")}>
                <Label>Who</Label>
                <span className={s.by === "AI" ? "text-accent" : "text-ink-2"}>{s.by}</span>
                {s.model && <span className="text-ink-3">, {s.model}</span>}
              </td>
            </tr>
          ))}
        </Table>
      </Block>

      <Block id="verdict" title="The verdict" line="Checked in this order. The first line that applies is the answer. No AI is involved." meta="src/core/verdict.ts">
        <div className="grid border-t xl:grid-cols-2">
          <ol className="min-w-0">
            {CASES.map(({ when, evidence }, i) => {
              const v = decideCause(evidence);
              return (
                <li key={when} className="grid grid-cols-[16px_minmax(0,1fr)_auto] gap-x-3 border-b px-4 py-2 last:border-b-0 sm:px-6">
                  <span className="num text-right text-xs leading-5 text-ink-3">{i + 1}</span>
                  <span className="font-medium">{when}</span>
                  <span className={cx("text-xs leading-5", v.status === "proven" ? "font-medium text-ink" : "text-ink-2")}>{VERDICT[v.status]}</span>
                  <span className="col-span-2 col-start-2 text-xs text-ink-3">{v.reason}</span>
                </li>
              );
            })}
          </ol>
          {code && <pre className="min-w-0 border-t bg-panel px-4 py-3 font-mono text-xs leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-2 sm:px-6 xl:border-t-0 xl:border-l">{code}</pre>}
        </div>
      </Block>

      <Block id="safety" title="Safety rules" line="Enforced by code, not by asking the model.">
        <Table label="Safety rules" heads={["Rule", "What it does", "File in src"]}>
          {SAFETY.map((s) => (
            <tr key={s.name} role="row" className={ROW}>
              <th scope="row" role="rowheader" className={cx(CELL, "text-left font-medium whitespace-nowrap")}>{s.name}</th>
              <td role="cell" className={cx(CELL, "text-ink-2")}>{s.rule}</td>
              <td role="cell" className={cx(CELL, "num text-xs leading-5 whitespace-nowrap text-ink-3")}>{s.where}</td>
            </tr>
          ))}
        </Table>
      </Block>

      <Block id="stack" title="Stack">
        <Table label="Stack" heads={["Software", "Version", "Used for"]}>
          {STACK.map((s) => (
            <tr key={s.name} role="row" className={ROW}>
              <th scope="row" role="rowheader" className={cx(CELL, "text-left font-medium whitespace-nowrap")}>{s.name}</th>
              <td role="cell" className={cx(CELL, "num text-xs leading-5 whitespace-nowrap text-ink-2")}>{s.version}</td>
              <td role="cell" className={cx(CELL, "text-ink-2 lg:w-[70%]")}>{s.use}</td>
            </tr>
          ))}
        </Table>
      </Block>

      <Block id="real" title="What is real here" line="The engine works in seconds. The app plays each step slower, so you can follow it.">
        <div className="grid gap-px border-t bg-line md:grid-cols-2">
          <List title="Real" items={REAL} />
          <List title="Made up" items={MADE_UP} />
        </div>
      </Block>
    </div>
  );
}

/** Narrow screens stack each row. The roles keep it a table for screen readers. */
function Table({ label, heads, children }: { label: string; heads: string[]; children: ReactNode }) {
  return (
    <table role="table" aria-label={label} className="w-full border-t text-left max-lg:block">
      <thead className="max-lg:sr-only">
        <tr role="row" className="border-b bg-panel">
          {heads.map((h) => (
            <th key={h} role="columnheader" scope="col" className={HEAD}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-lg:block">{children}</tbody>
    </table>
  );
}

/** The column's name, for screens where the column heads are gone. */
function Label({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="w-13 shrink-0 font-sans text-xs leading-5 tracking-normal text-ink-3 lg:hidden">
      {children}
    </span>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="bg-canvas px-4 py-3 sm:px-6">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="mt-1">
        {items.map((x) => (
          <li key={x} className="py-0.5 text-ink-2">{x}</li>
        ))}
      </ul>
    </div>
  );
}
