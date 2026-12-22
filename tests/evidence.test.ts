import { describe, expect, it } from "vitest";
import history from "../public/sample-history.json";
import type { JournalRow } from "@/core/types";
import { callName, callResult, readBuckets, readDiff, readLogs, readPlan, readSamples, readTrace, repairFiles } from "@/lib/evidence";

const rows = (history as unknown as { rows: JournalRow[] }).rows;
const calls = rows.flatMap((r) => (r.event.type === "agent_finished" ? r.event.answer.tools : []));

describe("evidence readers", () => {
  it("draw every lookup in the seven real sample incidents", () => {
    const read: Record<string, (t: string) => unknown> = { failing_request: readTrace, over_time: readBuckets, around_change: readBuckets, query_plan: readPlan, connections: readSamples, memory: readSamples, logs: readLogs, read_change: readDiff };
    const plain = ["No warnings or errors.", "No requests on this page in the window."];
    expect(calls.length).toBeGreaterThan(20);
    for (const c of calls) if (!plain.includes(c.result)) expect(read[c.tool]!(c.result), `${callName(c)}\n${c.result}`).toBeTruthy();
  });

  it("keep every step of a trace", () => {
    for (const c of calls.filter((x) => x.tool === "failing_request")) {
      const t = readTrace(c.result);
      if (t) expect(t.spans.length + (t.more ? 1 : 0)).toBe(c.result.split("\n").length - 1);
    }
  });

  it("sum up a lookup in one line", () => {
    for (const c of calls) expect(callResult(c)).not.toMatch(/\n/);
  });
});

describe("the files a repair changes", () => {
  const opened = rows.find((r) => r.incidentId === "FL-4" && r.event.type === "opened")!.event;
  const changes = opened.type === "opened" ? opened.facts.changes : [];

  it("undo a migration with the statement the engine runs, and keep one service's settings in one file", () => {
    const files = repairFiles([{ t: "undo_migration", changeId: "c2" }, { t: "set", service: "payments", key: "poolSize", from: 6, to: 24 }, { t: "set", service: "payments", key: "bankRetries", from: 1, to: 0 }], changes);
    expect(files.map((f) => f.file)).toEqual(["migrations/0042_tidy_indexes.down.sql", "payments settings"]);
    expect(files[0]!.lines[0]).toMatch(/^\+ {2}CREATE INDEX order_lines_item_idx/);
    expect(files[1]!.lines).toHaveLength(4);
  });

  it("show the removed line above the one that replaces it", () => {
    const [f] = repairFiles([{ t: "rollback", changeId: "c1" }], changes);
    expect(f!.lines.map((l) => l[0])).toEqual(["-", "+"]);
    expect(f!.lines[1]).toContain("Transaction complete");
  });
});
