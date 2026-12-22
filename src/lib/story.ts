import { toView } from "@/core/engine/view";
import type { AgentId, IncidentView, JournalEvent, JournalRow, RunSpec, TheoryView } from "@/core/types";
import { sameSet } from "./format";

/**
 * The engine solves an outage in seconds, far too fast to follow. A story is the same journal told
 * one scene at a time, at reading speed. Nothing here is made up: a scene only exists once the
 * rows behind it do, and a beat only plays once its result is in the journal.
 */
export type StepId = "alarm" | "investigate" | "theories" | "test" | "challenge" | "repair" | "rollout" | "report";
export const STORY_STEPS: { id: StepId; label: string }[] = [
  { id: "alarm", label: "Alarm" },
  { id: "investigate", label: "Investigate" },
  { id: "theories", label: "Suspects" },
  { id: "test", label: "Experiment" },
  { id: "challenge", label: "Challenge" },
  { id: "repair", label: "Repair" },
  { id: "rollout", label: "Roll out" },
  { id: "report", label: "Report" },
];

export type SceneKind = "alarm" | "memory" | "shield" | "agent" | "theories" | "rebuild" | "test" | "skeptic" | "proof" | "repair" | "approve" | "rollout";

export interface Beat {
  /** How long it stays before the next one may start. */
  ms: number;
  /** False while the engine is still working on it. */
  ready: boolean;
}
export interface Scene {
  id: string;
  kind: SceneKind;
  step: StepId;
  beats: Beat[];
  agent?: AgentId;
  theoryId?: string;
  round?: number;
}

const INVESTIGATORS = ["traces", "data", "changes"] as const;
export const TEST_ARMS = ["fixed", "isolation", "putback", "unrelated"] as const;

/** Reading speeds, tuned by watching the whole story: about two and a half minutes for one plain outage. */
const MS = { think: 1800, lookup: 3400, answer: 6500, item: 2800, copy: 1300, arm: 3600, verdict: 3800, proof: 5200, diff: 5600, step: 3600 };

/** Long enough to read a text that an agent wrote: about 260 words a minute, after it has arrived. */
const toRead = (text: string | undefined, atLeast: number): number => Math.max(atLeast, 2600 + (text?.split(/\s+/).length ?? 0) * 240);

const beat = (ms: number, ready = true): Beat => ({ ms, ready });

export const runsOf = (view: IncidentView, theory: TheoryView, arm: RunSpec["arm"]) =>
  view.runs.filter((r) => r.spec.arm === arm && (r.spec.suspects.length === 0 || sameSet(r.spec.suspects, theory.suspects)));

/** The arms this theory needed. A theory that fell early never got the last two. */
export const armsOf = (view: IncidentView, theory: TheoryView) =>
  TEST_ARMS.filter((arm) => (arm === "unrelated" ? runsOf(view, theory, "putback").length > 0 : true) && runsOf(view, theory, arm).length > 0);

export const countersOf = (view: IncidentView, theory: TheoryView) => runsOf(view, theory, "counter").filter((r) => r.spec.suspects.length > 0);

/**
 * Every repair that was tried on failing copies, in order. The engine writes "chosen" only for the one
 * that worked, which is `view.repair`. A rejected one is known by its test and the list it came from.
 */
export function attemptsOf(view: IncidentView) {
  if (!view.repair) return [];
  const tests = view.rows.flatMap(({ event: e }) => (e.type === "repair_tested" ? [e] : []));
  const rejected = tests.filter((e) => !e.healthy).flatMap((e) => view.repairOptions.filter((o) => o.id === e.repairId));
  return [...rejected.filter((r) => r.id !== view.repair!.id), view.repair].map((repair) => {
    const test = tests.find((e) => e.repairId === repair.id);
    return { repair, copies: view.runs.filter((r) => r.spec.arm === "repair" && r.spec.id.startsWith(`repair:${repair.id}:`)), test: test ? { healthy: test.healthy, note: test.note } : null };
  });
}

export function toScenes(view: IncidentView): Scene[] {
  const scenes: Scene[] = [];
  const add = (s: Scene) => void scenes.push(s);
  const closed = view.outcome !== "open";
  let rebuilt = false;

  /** Tests are told once a whole round is judged, so the proven one can come last. */
  const tests = (round: number): boolean => {
    const all = view.theories.filter((t) => t.round === round);
    if (all.length === 0) return false;
    if (!rebuilt) {
      const copies = view.runs.filter((r) => r.spec.arm === "untouched");
      add({ id: "rebuild", kind: "rebuild", step: "test", beats: [beat(MS.think), ...(copies.length ? copies : [null]).map((c) => beat(MS.copy, !!c?.result)), beat(MS.verdict, view.rebuild !== null)] });
      rebuilt = true;
      if (!view.rebuild?.matches) return false;
    }
    if (!all.every((t) => t.verdict)) return false;
    const proven = all.find((t) => t.verdict?.status === "proven");
    for (const t of [...all.filter((x) => x !== proven), ...(proven ? [proven] : [])]) {
      const counters = countersOf(view, t);
      const survived = counters.length > 0;
      add({ id: `test:${t.id}`, kind: "test", step: "test", theoryId: t.id, beats: [beat(MS.think), ...armsOf(view, t).map(() => beat(MS.arm)), beat(MS.verdict)] });
      if (survived) add({ id: `skeptic:${t.id}`, kind: "skeptic", step: "challenge", theoryId: t.id, beats: [beat(MS.think), ...counters.map(() => beat(MS.arm)), beat(MS.verdict)] });
      if (t === proven) add({ id: "proof", kind: "proof", step: "challenge", theoryId: t.id, beats: [beat(1600), beat(MS.proof)] });
    }
    return true;
  };

  const tell = () => {
    add({ id: "alarm", kind: "alarm", step: "alarm", beats: [beat(3800), ...view.facts.changes.map(() => beat(2200)), beat(3600)] });
    if (view.blocked.some((b) => isHostile(b.path))) add({ id: "shield", kind: "shield", step: "investigate", beats: [beat(2600), beat(2600), beat(MS.verdict)] });
    if (view.memoryMatch) {
      add({ id: "memory", kind: "memory", step: "investigate", beats: [beat(MS.think), beat(MS.answer)] });
      if (!tests(0)) return;
    }
    if (!view.theories.some((t) => t.round === 0 && t.verdict?.status === "proven")) {
      for (const who of INVESTIGATORS) {
        const a = view.agents[who];
        if (!a) return;
        const answer = a.answer;
        add({ id: `agent:${who}`, kind: "agent", step: "investigate", agent: who, beats: [beat(MS.think), ...(answer?.tools ?? []).map(() => beat(MS.lookup)), beat(toRead(answer?.summary, MS.answer), !!answer)] });
        if (!answer) return;
      }
      for (const round of [1, 2, 3]) {
        const all = view.theories.filter((t) => t.round === round && !isTrimmed(t.id));
        const who = round === 1 ? "lead" : round === 2 ? "lead_revised" : undefined;
        const started = who ? view.agents[who] : all[0];
        if (!started) break;
        add({ id: `theories:${round}`, kind: "theories", step: "theories", round, agent: who, beats: [beat(MS.think), ...(all.length ? all : [null]).map((t) => beat(toRead(t?.claim, MS.item), t !== null))] });
        if (all.length === 0 && !(round === 2 && view.agents.lead_revised?.answer)) return;
        if (all.length > 0 && !tests(round)) return;
        // Only this round: a later one may already hold the proof when the engine is far ahead.
        if (view.theories.some((t) => t.round === round && t.verdict?.status === "proven")) break;
      }
    }
    if (!view.theories.some((t) => t.verdict?.status === "proven")) return;

    if (view.repair) {
      const tries = attemptsOf(view).flatMap((t) => [beat(MS.diff), ...t.copies.map((c) => beat(MS.copy, !!c.result)), beat(MS.verdict, t.test !== null)]);
      add({ id: "repair", kind: "repair", step: "repair", beats: [beat(MS.think), ...tries] });
    } else if (view.agents.fixer && !closed) add({ id: "repair", kind: "repair", step: "repair", beats: [beat(MS.think), beat(MS.diff, false)] });
    if (view.approval === null) return;
    add({ id: "approve", kind: "approve", step: "repair", beats: [beat(4200), beat(2600, view.approval !== "waiting")] });
    if (view.approval === "waiting" || view.approval === "declined") return;
    const percents = view.repair?.gradual ? [10, 50, 100] : [100];
    const reached = view.rolledBack ? percents.slice(0, view.rollout.length) : percents;
    add({ id: "rollout", kind: "rollout", step: "rollout", beats: [beat(1800), ...reached.map((p) => beat(MS.step, view.rollout.some((r) => r.percent === p))), beat(3000, closed)] });
  };
  tell();
  // A closed incident has nothing left to wait for.
  return closed ? scenes.map((s) => ({ ...s, beats: s.beats.filter((b) => b.ready) })) : scenes;
}

export const isTrimmed = (id: string) => /^[tr]\d+a+$/.test(id);
export const isHostile = (path: string[]) => /note/i.test(path[0] ?? "");

// ---------------------------------------------------------------- what the other pages may show

function sceneOf(e: JournalEvent, view: IncidentView): string | null {
  const testOf = (ids: string[]) => {
    const t = view.theories.find((x) => sameSet(x.suspects, ids));
    return t ? `test:${t.id}` : "rebuild";
  };
  switch (e.type) {
    case "opened":
    case "resumed":
      return null;
    case "memory_match":
      return "memory";
    case "blocked":
      return isHostile(e.path) ? "shield" : "agent:traces";
    case "agent_started":
    case "agent_finished": {
      const who = e.type === "agent_started" ? e.agent : e.answer.agent;
      if (who === "lead") return "theories:1";
      if (who === "lead_revised") return "theories:2";
      if (who === "fixer") return "repair";
      return who === "skeptic" ? "proof" : `agent:${who}`;
    }
    case "theories":
      return e.round === 0 ? "memory" : `theories:${e.round}`;
    case "rebuild_checked":
      return "rebuild";
    case "run_started":
    case "run_finished": {
      const spec = e.type === "run_started" ? e.spec : e.result.spec;
      if (spec.arm === "untouched") return "rebuild";
      if (spec.arm === "repair") return "repair";
      if (spec.arm === "unrelated") return "proof";
      return spec.arm === "counter" ? testOf(spec.suspects).replace("test:", "skeptic:") : testOf(spec.suspects);
    }
    case "verdict":
      return e.verdict.status === "proven" ? "proof" : `test:${e.theoryId}`;
    case "repair_chosen":
    case "repair_tested":
      return "repair";
    case "approval_needed":
    case "approved":
    case "declined":
      return "approve";
    case "rollout_step":
    case "rolled_back":
      return "rollout";
    case "learned":
    case "closed":
      return "report";
  }
}

/** When the engine really did each step, in milliseconds after the alarm. */
export function timesOf(view: IncidentView): Map<string, { from: number; to: number }> {
  const start = view.rows[0]?.wall ?? 0;
  const times = new Map<string, { from: number; to: number }>();
  for (const row of view.rows) {
    const id = row.event.type === "opened" ? "alarm" : sceneOf(row.event, view);
    if (!id) continue;
    const at = row.wall - start;
    times.set(id, { from: times.get(id)?.from ?? at, to: at });
  }
  return times;
}

/** The incident as far as its story has been told, so no other page gives away the ending. */
export function toldSoFar(view: IncidentView, scene: number): IncidentView {
  return { ...toView(rowsTold(view, scene))!, rows: view.rows };
}

/** The journal rows behind the steps up to this one, in the order they are told. */
export function rowsTold(view: IncidentView, scene: number): JournalRow[] {
  const place = new Map(toScenes(view).map((s, i) => [s.id, i]));
  const kept: { row: JournalRow; at: number }[] = [];
  for (const row of view.rows) {
    const id = sceneOf(row.event, view);
    const at = id === null ? -1 : (place.get(id) ?? Infinity);
    if (at <= scene) kept.push({ row, at });
  }
  kept.sort((a, b) => a.at - b.at || a.row.seq - b.row.seq);
  return kept.map((k) => k.row);
}

// ---------------------------------------------------------------- the playhead

export interface Playhead {
  scene: number;
  beat: number;
}

/** One step on. Null means the next piece is not in the journal yet, or the story is over. */
export function nextBeat(scenes: Scene[], at: Playhead): Playhead | null {
  const here = scenes[at.scene];
  if (!here) return null;
  const next = here.beats[at.beat + 1];
  if (next) return next.ready ? { scene: at.scene, beat: at.beat + 1 } : null;
  return scenes[at.scene + 1] ? { scene: at.scene + 1, beat: 0 } : null;
}

/** The last beat of a scene that can be shown now, for a reader who steps by hand. */
export function lastReady(scene: Scene): number {
  const stop = scene.beats.findIndex((b) => !b.ready);
  return (stop === -1 ? scene.beats.length : Math.max(1, stop)) - 1;
}
