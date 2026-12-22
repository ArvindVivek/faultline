import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { toView } from "../src/core/engine/view";
import type { IncidentView, JournalRow } from "../src/core/types";
import { attemptsOf, lastReady, nextBeat, toldSoFar, toScenes } from "../src/lib/story";

const sample = JSON.parse(readFileSync(new URL("../public/sample-history.json", import.meta.url), "utf8")) as { rows: JournalRow[] };
const rowsOf = (id: string) => sample.rows.filter((r) => r.incidentId === id);
const ids = [...new Set(sample.rows.map((r) => r.incidentId))];
const view = (id: string, upTo = Infinity): IncidentView => toView(rowsOf(id).slice(0, upTo))!;

describe("a story", () => {
  test.each(ids)("%s: scenes only ever grow at the end while the engine works", (id) => {
    const rows = rowsOf(id);
    let before: string[] = [];
    for (let n = 1; n <= rows.length; n++) {
      const now = toScenes(view(id, n)).map((s) => s.id);
      expect(now.slice(0, before.length)).toEqual(before);
      before = now;
    }
  });

  test.each(ids)("%s: can be played from start to end, and beats never move under the reader", (id) => {
    const rows = rowsOf(id);
    let at = { scene: 0, beat: 0 };
    // The worst case: the reader is always right behind the engine.
    for (let n = 1; n <= rows.length; n++) {
      const scenes = toScenes(view(id, n));
      for (let next = nextBeat(scenes, at); next; next = nextBeat(scenes, at)) at = next;
    }
    const all = toScenes(view(id));
    expect(at.scene).toBe(all.length - 1);
    expect(at.beat).toBeGreaterThanOrEqual(lastReady(all.at(-1)!) - 0);
  });

  test("a resolved outage goes through every step in order", () => {
    const steps = toScenes(view("FL-1")).map((s) => s.step);
    expect([...new Set(steps)]).toEqual(["alarm", "investigate", "theories", "test", "challenge", "repair", "rollout"]);
  });

  test("a cause seen before is tested without asking the agents again", () => {
    const scenes = toScenes(view("FL-5")).map((s) => s.kind);
    expect(scenes).toContain("memory");
    expect(scenes).not.toContain("agent");
    expect(scenes).toContain("proof");
  });

  test("other pages never learn the ending before the reader does", () => {
    const full = view("FL-1");
    const scenes = toScenes(full);
    const proof = scenes.findIndex((s) => s.kind === "proof");
    const early = toldSoFar(full, proof - 1);
    expect(early.outcome).toBe("open");
    expect(early.theories.some((t) => t.verdict?.status === "proven")).toBe(false);
    expect(early.repair).toBeNull();
    expect(toldSoFar(full, proof).theories.some((t) => t.verdict?.status === "proven")).toBe(true);
    expect(toldSoFar(full, scenes.length - 1).outcome).toBe("open"); // closed only by the report
  });

  test("a second round is told even when the engine has already proven it", () => {
    // The proven theory of a sample is moved to a second round, after a first one that missed.
    const rows = rowsOf("FL-1");
    const lead = rows.find((r) => r.event.type === "agent_finished" && r.event.answer.agent === "lead")!;
    const theories = rows.find((r) => r.event.type === "theories")!;
    if (theories.event.type !== "theories" || lead.event.type !== "agent_finished") throw new Error("the sample changed");
    const [proven] = theories.event.theories;
    const miss = { ...proven!, id: "t0", suspects: ["c9"] };
    const at = rows.indexOf(theories);
    const told = [
      ...rows.slice(0, at),
      { ...theories, event: { ...theories.event, theories: [miss] } },
      { ...theories, event: { type: "verdict", key: "verdict:t0", theoryId: "t0", verdict: { status: "ruled_out", reason: "" } } },
      { ...lead, event: { type: "agent_finished", key: "x", answer: { ...lead.event.answer, agent: "lead_revised" } } },
      { ...theories, event: { ...theories.event, round: 2 } },
      ...rows.slice(at + 1),
    ] as JournalRow[];
    const scenes = toScenes(toView(told)!).map((s) => s.id);
    expect(scenes).toContain("theories:2");
    expect(scenes).toContain("proof");
    expect(scenes.indexOf("theories:2")).toBeLessThan(scenes.indexOf("proof"));
  });

  test("a fix that did not heal the copies is told before the one that did", () => {
    const tries = attemptsOf(view("FL-7"));
    expect(tries.map((t) => [t.copies.length, t.test?.healthy])).toEqual([[3, false], [3, true]]);
    expect(tries[0]!.copies.some((c) => c.result?.failed)).toBe(true);
    // One beat to choose, then the change, each copy and the result for both.
    expect(toScenes(view("FL-7")).find((s) => s.kind === "repair")!.beats).toHaveLength(1 + 5 + 5);
  });
});
