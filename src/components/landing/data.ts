import { readFileSync } from "node:fs";
import { join } from "node:path";
import { verifyChain } from "@/core/engine/journal";
import { toView } from "@/core/engine/view";
import { FAULT_INFO } from "@/core/scenarios";
import type { ArmKind, Change, Fingerprint, Health, IncidentView, JournalRow, RunResult, ToolCall } from "@/core/types";
import sweepJson from "@/data/sweep.json";
import { callName, callResult, readBuckets, readDiff, readLogs, readPlan, readSamples, readTrace, repairFiles } from "@/lib/evidence";
import { AGENT_INFO, eventText, pct, plural, provenTheory, runsFor, sameSet, shortHash, speed, symptom } from "@/lib/format";
import type { SweepData } from "../sweep";

/**
 * Everything the landing page shows, read at build time from recorded engine runs. Import it from
 * server components only: the recording is about 1 MB, and visitors get just the parts that are
 * drawn. A missing piece stops the build, so the page can never fall back to made-up evidence.
 */

const read = (path: string) => readFileSync(join(/* turbopackIgnore: true */ process.cwd(), path), "utf8");

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`The recorded incidents have no ${what}`);
  return value;
}

const history = (JSON.parse(read("public/sample-history.json")) as { rows: JournalRow[] }).rows;
const incident = (id: string): IncidentView => need(toView(history.filter((r) => r.incidentId === id)), id);

/** The incident the page follows from the alarm to the fix. */
const sale = incident("FL-7");
/** A dropped index: the clearest look into the database. */
const index = incident("FL-4");
/** One query per product: the clearest request to look into. */
const loop = incident("FL-6");

const from = (v: IncidentView) => ({ id: v.id, title: v.facts.title });
export type Source = ReturnType<typeof from>;

const calls = (v: IncidentView): ToolCall[] => Object.values(v.agents).flatMap((a) => a?.answer?.tools ?? []);
const lookup = (v: IncidentView, tool: string, target: string) => need(calls(v).find((c) => c.tool === tool && c.args.target === target), `${tool} of ${target} in ${v.id}`);

/** A change in as few words as possible: "payments.bankTimeoutMs 1500 → 90". */
function shortChange(c: Change): string {
  if (c.op.t === "setting") return `${c.op.service}.${c.op.key} ${String(c.op.from)} → ${String(c.op.to)}`;
  return c.op.t === "traffic" ? `Traffic at ${c.op.factor}x normal` : c.title;
}

/** What a theory blames, in words that fit a step or a line of code. */
function blamed(v: IncidentView, suspects: string[]): string {
  if (suspects.length > 1) return "Both together";
  return v.facts.changes.find((c) => c.id === suspects[0])?.op.t === "traffic" ? "Traffic alone" : "Timeout alone";
}

// ---------------------------------------------------------------- the incident screen

export interface LogStep {
  at: string;
  title: string;
  tone: "fail" | "ok" | "plain";
  /** What was asked, and the start of what came back, so each fits one line. */
  lookups: { call: string; result: string }[];
}

function steps(v: IncidentView): LogStep[] {
  const start = need(v.rows[0], "first row").wall;
  return v.rows.flatMap(({ event: e, wall }): LogStep[] => {
    // A saved answer loads at once, so the time it took says nothing about the model.
    const saved = e.type === "agent_finished" || e.type === "theories";
    const step = (title: string, tone: LogStep["tone"] = "plain", tools: ToolCall[] = []) => [
      { at: saved ? "saved" : `${((wall - start) / 1000).toFixed(1)} s`, title, tone, lookups: tools.map((t) => ({ call: callName(t), result: callResult(t).split(", slowest")[0]! })) },
    ];
    switch (e.type) {
      case "opened":
        return step(`Alarm: ${symptom(e.facts.fingerprint)}`, "fail");
      case "agent_finished":
        return e.answer.tools.length ? step(AGENT_INFO[e.answer.agent].name, "plain", e.answer.tools) : [];
      case "theories":
        return step(`${plural(e.theories.length, "suspect")} named by the Lead`);
      case "rebuild_checked":
        return step(e.matches ? "Rebuilt copies fail the same way" : eventText(e), e.matches ? "plain" : "fail");
      case "verdict": {
        const t = need(v.theories.find((x) => x.id === e.theoryId), e.theoryId);
        return step(`${blamed(v, t.suspects)}: ${e.verdict.status === "proven" ? "proven" : "not the whole cause"}`);
      }
      case "repair_tested":
        return step(e.healthy ? "Second fix heals the failing copy" : "First fix is not enough", e.healthy ? "ok" : "fail");
      case "rollout_step":
        return step(`Fix on ${e.percent}% of shoppers: ${e.ok ? "healthy" : "failing"}`, e.ok ? "ok" : "fail");
      default:
        return [];
    }
  });
}

export async function heroData() {
  const v = sale;
  const chain = await verifyChain(v.rows);
  if (!chain.ok) throw new Error(`The journal of ${v.id} is broken at row ${chain.brokenAt}`);
  const cause = need(provenTheory(v), "proven cause").suspects;
  const live = need(v.runs.find((r) => r.spec.id === "untouched:0")?.result, "untouched copy");
  const end = need(live.series.at(-1), "chart").at;
  const done = v.runs.flatMap((r) => (r.result ? [r.result] : []));
  const last = need(v.rows.at(-1), "last row");
  return {
    ...from(v),
    steps: steps(v),
    chart: {
      end,
      alarm: v.facts.detectedAt,
      points: live.series.map((s) => ({ at: s.at, rate: s.errorRate })),
      peak: pct(Math.max(...live.series.map((s) => s.errorRate))),
      changes: v.facts.changes.map((c) => ({ at: c.at, name: shortChange(c), cause: cause.includes(c.id) })),
    },
    trace: need(readTrace(lookup(v, "failing_request", "checkout").result), "trace"),
    fix: need(repairFiles(need(v.repair, "repair").actions, v.facts.changes)[0], "fix"),
    causes: v.facts.changes.filter((c) => cause.includes(c.id)).map(shortChange),
    alarm: symptom(v.facts.fingerprint),
    error: need(v.facts.fingerprint.error, "error code"),
    copies: done.length,
    requests: done.reduce((n, r) => n + r.requests, 0).toLocaleString("en-US"),
    rows: v.rows.length,
    took: speed(last.wall - need(v.rows[0], "first row").wall),
    lastHash: shortHash(last.hash),
  };
}

// ---------------------------------------------------------------- investigate

export function evidenceData() {
  const page = lookup(loop, "failing_request", "browse");
  const plan = lookup(index, "query_plan", "units_sold");
  const pool = lookup(index, "connections", "inventory");
  const logs = lookup(index, "logs", "inventory");
  const time = lookup(index, "over_time", "browse");
  const change = lookup(index, "read_change", "c2");
  return {
    loop: from(loop),
    index: from(index),
    trace: need(readTrace(page.result), "trace"),
    plan: need(readPlan(plan.result), "query plan"),
    pool: need(readSamples(pool.result), "connections"),
    // The page says that every line has the same reason, so check it.
    logs: need(readLogs(logs.result)?.every((l) => l.text.includes("POOL_TIMEOUT")) ? readLogs(logs.result) : null, "logs with one reason"),
    time: need(readBuckets(time.result), "windows"),
    change: readDiff(change.result),
  };
}

// ---------------------------------------------------------------- prove

/** What the copies of one test did, with one of them to draw. */
export interface Cell {
  failed: number;
  total: number;
  measured: string;
  kind: Fingerprint["kind"];
  run: RunResult;
}

const symptomOf = (f: Fingerprint) => (f.kind === "slow" ? `Slowest 5% of ${f.route === "browse" ? "pages" : "checkouts"}: ${Math.round(f.p95)} ms` : symptom(f));

function cell(results: RunResult[], what: string): Cell {
  const first = need(results[0], what);
  const print = first.fingerprint;
  return {
    failed: results.filter((r) => r.failed).length,
    total: results.length,
    measured: print ? symptomOf(print) : `${first.requests.toLocaleString("en-US")} requests, no alarm`,
    kind: print?.kind ?? "errors",
    // Only what the small line needs. Every number sent here is downloaded by the visitor.
    run: { ...first, series: first.series.map((s) => ({ at: s.at, errorRate: Number(s.errorRate.toFixed(3)), p95: Math.round(s.p95) })) },
  };
}

export function proofData() {
  const v = sale;
  const arm = (kind: ArmKind, suspects: string[]): Cell | null => {
    const theory = need(v.theories.find((t) => sameSet(t.suspects, suspects)), suspects.join("+"));
    const results = runsFor(v, theory, kind).flatMap((r) => (r.result ? [r.result] : []));
    return results.length ? cell(results, kind) : null;
  };
  // One suspect at a time first, then the pair, which is the order the argument is read in.
  const order = [...v.theories].sort((a, b) => a.suspects.length - b.suspects.length || a.suspects.join().localeCompare(b.suspects.join()));
  const rows = order.map((t) => {
    const verdict = need(t.verdict, `verdict on ${t.id}`);
    const pair = t.suspects.length > 1;
    const names = v.facts.changes.filter((c) => t.suspects.includes(c.id)).map(shortChange);
    return {
      id: t.id,
      label: pair ? "Both together" : need(names[0], "suspect"),
      parts: pair ? names : [],
      short: blamed(v, t.suspects),
      proven: verdict.status === "proven",
      reason: verdict.reason,
      without: need(arm("fixed", t.suspects), "copies without it"),
      alone: need(arm("isolation", t.suspects), "copies with only it"),
      // The last two tests only run for a suspect that passed the first two.
      putBack: arm("putback", t.suspects),
      unrelated: verdict.status === "proven" ? arm("unrelated", t.suspects) : null,
    };
  });
  const untouched = v.runs.filter((r) => r.spec.arm === "untouched").flatMap((r) => (r.result ? [r.result] : []));
  const normal = need(v.facts.baseline.routes.find((r) => r.route === "checkout"), "normal checkout").p95;
  return { ...from(v), rows, untouched: cell(untouched, "untouched copies"), normal: Math.round(normal), code: verdictCode(rows) };
}

export interface CodeLine {
  n: number;
  text: string;
  /** Which suspects got their verdict from this line. */
  ended: string[];
}

/** The function that decides, as it is in the source, with the line each suspect ended on. */
function verdictCode(rows: { short: string; reason: string }[]): CodeLine[] {
  const lines = read("src/core/verdict.ts").split("\n");
  const start = lines.findIndex((l) => l.startsWith("export function decideCause"));
  const length = lines.slice(start).findIndex((l) => l === "}");
  if (start < 0 || length < 0) throw new Error("decideCause was not found in src/core/verdict.ts");
  return lines.slice(start, start + length + 1).map((text, i) => ({ n: start + i + 1, text, ended: rows.filter((r) => text.includes(`"${r.reason}"`)).map((r) => r.short) }));
}

// ---------------------------------------------------------------- fix

const checkout = (h: Health | null) => {
  const r = h?.routes.find((x) => x.route === "checkout");
  return r ? { requests: r.requests, failing: pct(r.errorRate), p95: Math.round(r.p95), bad: r.failing || r.errorRate > 0.05 } : null;
};
export type RolloutSide = NonNullable<ReturnType<typeof checkout>>;

export function fixData() {
  const v = sale;
  const repair = need(v.repair, "repair");
  const tried = [...new Set(v.runs.filter((r) => r.spec.arm === "repair").map((r) => need(r.spec.id.split(":")[1], "repair id")))].map((id) => {
    const results = v.runs.filter((r) => r.spec.id.startsWith(`repair:${id}:`)).flatMap((r) => (r.result ? [r.result] : []));
    const print = results[0]?.fingerprint;
    return {
      title: need(v.repairOptions.find((o) => o.id === id), id).title,
      healed: results.filter((r) => !r.failed).length,
      total: results.length,
      note: print ? symptomOf(print) : null,
    };
  });
  const runs = v.runs.filter((r) => r.spec.id.startsWith(`repair:${repair.id}:`)).flatMap((r) => (r.result ? [r.result] : []));
  return {
    ...from(v),
    title: repair.title,
    why: repair.why,
    files: repairFiles(repair.actions, v.facts.changes),
    undo: repair.undo,
    checks: runs.map((r) => ({ ok: !r.failed, exact: r.spec.variant === 0, requests: r.requests.toLocaleString("en-US") })),
    tried,
    rollout: v.rollout.map((s) => ({ percent: s.percent, repaired: need(checkout(s.canary), "repaired side"), others: checkout(s.stable) })),
    declined: { ...from(index), reason: need(index.repair, "repair").riskReason },
  };
}

// ---------------------------------------------------------------- the record

/** The last rows of the journal: enough to see each hash carried into the next row. */
export function journalData() {
  const start = need(sale.rows[0], "first row").wall;
  const rows = sale.rows.slice(-7).map((r) => ({ seq: r.seq, at: `+${((r.wall - start) / 1000).toFixed(2)} s`, text: eventText(r.event), prev: shortHash(r.prev), hash: shortHash(r.hash) }));
  return { id: sale.id, total: sale.rows.length, rows };
}

// ---------------------------------------------------------------- results

export function resultsData() {
  const data = sweepJson as SweepData;
  const faults = Object.values(FAULT_INFO).map((f) => f.label);
  const cells = data.rows.map((r) => {
    const at = r.truth.map((t) => faults.indexOf(t)).sort((a, b) => a - b);
    const col = at[0] ?? -1;
    if (col < 0) throw new Error(`The sweep names a fault the shop does not have: ${r.title}`);
    if (r.after !== "right") throw new Error(`${r.title} is not proven any more: the results section needs new words`);
    return { row: at[1] ?? col, col, title: r.title, before: r.before };
  });
  return { faults, cells, total: cells.length, before: data.before, after: data.after };
}
