import type { ErrorCode, NodeId, RepairAction, Change, ToolCall } from "@/core/types";
import { invertDiff } from "./format";

/**
 * Reads the plain text an investigator got back from a lookup (`core/engine/evidence.ts`) into
 * numbers a screen can draw. The text is what was recorded, so nothing here can add to it. A text
 * that does not match returns null, and the screen shows it as it is.
 */

export interface TraceSpan {
  start: number;
  node: NodeId;
  op: string;
  ms: number;
  error: ErrorCode | null;
}
export interface Trace {
  id: string;
  ms: number;
  ok: boolean;
  error: string | null;
  at: string | null;
  spans: TraceSpan[];
  /** "and 12 more steps like these" */
  more: string | null;
}

export function readTrace(text: string): Trace | null {
  const [head = "", ...rest] = text.split("\n");
  const h = /^trace:(\d+) took (\d+) ms, (?:(succeeded)|failed with (\S+) at (\S+))/.exec(head);
  if (!h) return null;
  const spans: TraceSpan[] = [];
  let more: string | null = null;
  for (const line of rest) {
    const s = /^\s*\+(-?\d+) ms (\S+) (.+): (\d+) ms(?: ([A-Z_]+))?$/.exec(line);
    if (s) spans.push({ start: Number(s[1]), node: s[2] as NodeId, op: s[3]!, ms: Number(s[4]), error: (s[5] as ErrorCode | undefined) ?? null });
    else if (line.trim()) more = line.trim();
  }
  return { id: h[1]!, ms: Number(h[2]), ok: h[3] !== undefined, error: h[4] ?? null, at: h[5] ?? null, spans, more };
}

export interface Bucket {
  label: string;
  requests: number;
  errors: number;
  p95: number;
}
/** Rows such as "9-12 s: 6 requests, 17% errors, slowest 5% 1107 ms". */
export function readBuckets(text: string): Bucket[] | null {
  const rows = text.split("\n").map((line) => {
    const m = /^(.+?): (?:no requests|(\d+) requests, (\d+)% errors, slowest 5% (\d+) ms)$/.exec(line);
    return m && { label: m[1]!, requests: Number(m[2] ?? 0), errors: Number(m[3] ?? 0), p95: Number(m[4] ?? 0) };
  });
  return rows.length > 0 && rows.every((r) => r !== null) ? rows : null;
}

export interface Plan {
  sql: string;
  plan: string;
  pages: number;
  normal: number;
}
export function readPlan(text: string): Plan | null {
  const m = /^([\s\S]+)\nPlan: (.+)\nReads (\d+) pages, normal is (\d+)\.$/.exec(text);
  return m && { sql: m[1]!, plan: m[2]!, pages: Number(m[3]), normal: Number(m[4]) };
}

export interface Samples {
  values: number[];
  note: string;
}
export function readSamples(text: string): Samples | null {
  const m = /^([\d., ]+) \((.+)\)$/.exec(text);
  return m && { values: m[1]!.split(",").map(Number), note: m[2]! };
}

export function readLogs(text: string): { count: number; text: string }[] | null {
  const rows = text.split("\n").map((l) => /^(\d+)x (.+)$/.exec(l));
  return rows.every((r) => r !== null) ? rows.map((r) => ({ count: Number(r![1]), text: r![2]! })) : null;
}

/** The log lookup returns the newest 60 lines at most (`logs` in core/engine/evidence.ts), so 60 is a cut, not a count. */
export function logLines(rows: { count: number }[]): string {
  const n = rows.reduce((sum, r) => sum + r.count, 0);
  return n >= 60 ? `last ${n} lines` : `${n} lines`;
}

const SOURCE: Record<string, string> = {
  failing_request: "traces",
  over_time: "traces",
  logs: "logs",
  query_plan: "postgres",
  connections: "postgres",
  memory: "gateway",
  read_change: "changes",
  around_change: "changes",
};

/** A lookup written the way it was called: `postgres.query_plan("units_sold")`. */
export function callName(call: ToolCall): string {
  return `${SOURCE[call.tool] ?? "tools"}.${call.tool}(${Object.values(call.args).map((v) => JSON.stringify(v)).join(", ")})`;
}

/** What a lookup returned, in one short line, for when it is folded away. */
export function callResult(call: ToolCall): string {
  const t = call.result;
  switch (call.tool) {
    case "failing_request": {
      const r = readTrace(t);
      return r ? `trace ${r.id}: ${r.ms} ms, ${r.ok ? "succeeded" : r.error}` : t;
    }
    case "over_time": {
      const last = readBuckets(t)?.at(-1);
      return last ? `${last.errors}% errors, slowest 5% ${last.p95} ms` : t;
    }
    case "around_change": {
      const [a, b] = readBuckets(t) ?? [];
      return a && b ? `errors ${a.errors}% to ${b.errors}%, slowest 5% ${a.p95} to ${b.p95} ms` : t;
    }
    case "logs": {
      const rows = readLogs(t);
      return rows ? logLines(rows) : t;
    }
    case "query_plan": {
      const p = readPlan(t);
      return p ? `reads ${p.pages} pages, normal is ${p.normal}` : t;
    }
    case "connections":
    case "memory": {
      const s = readSamples(t);
      return s ? `peak ${Math.max(...s.values)}${call.tool === "memory" ? " MB" : " in use"}` : t;
    }
    case "read_change": {
      const n = countDiff(t);
      return `+${n.added} -${n.removed}`;
    }
    default:
      return t.split("\n")[0] ?? "";
  }
}

// ---------------------------------------------------------------- code changes

export interface FileChange {
  file: string;
  /** Lines that start with "+", "-" or a space. */
  lines: string[];
}

const isCode = (line: string) => /^[+\- ]/.test(line);

export function countDiff(diff: string): { added: number; removed: number } {
  const lines = diff.split("\n");
  return { added: lines.filter((l) => l.startsWith("+")).length, removed: lines.filter((l) => l.startsWith("-")).length };
}

/** A recorded difference starts with the name of its file. */
export function readDiff(diff: string): FileChange {
  const [first = "", ...rest] = diff.split("\n");
  return isCode(first) ? { file: "", lines: [first, ...rest] } : { file: first, lines: rest };
}

/** The files a repair changes, and exactly how. Two settings of one service are one file. */
export function repairFiles(actions: RepairAction[], changes: Change[]): FileChange[] {
  const files: FileChange[] = [];
  const add = (f: FileChange) => {
    const same = files.find((x) => x.file === f.file);
    if (same) same.lines.push(...f.lines);
    else files.push(f);
  };
  for (const a of actions) {
    if (a.t === "set") {
      add({ file: `${a.service} settings`, lines: [`-  ${a.key}: ${String(a.from)}`, `+  ${a.key}: ${String(a.to)}`] });
      continue;
    }
    const change = changes.find((c) => c.id === a.changeId);
    if (!change) continue;
    // A migration is undone by its own "down" statement, which is what the engine runs.
    if (change.op.t === "migration") add({ file: `migrations/${change.op.name}.down.sql`, lines: change.op.down.split("\n").map((l, i, all) => `+  ${l}${i === all.length - 1 ? ";" : ""}`) });
    else {
      const back = readDiff(invertDiff(change.diff));
      add({ ...back, lines: removedFirst(back.lines) });
    }
  }
  return files;
}

/** Reading a difference backwards puts the new line above the old one. Diffs are read the other way. */
function removedFirst(lines: string[]): string[] {
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    out.push(...run.filter((l) => l.startsWith("-")), ...run.filter((l) => l.startsWith("+")));
    run = [];
  };
  for (const l of lines) {
    if (l.startsWith("+") || l.startsWith("-")) run.push(l);
    else {
      flush();
      out.push(l);
    }
  }
  flush();
  return out;
}
