/**
 * The practice arena, run offline.
 *   practice  A Saboteur invents outages, a Coach writes advice from what the Lead got wrong,
 *             and advice is kept only if it fixes some drills and breaks none.
 *   exam 1-4  Twelve fixed outages that practice never saw, answered by each method.
 * AI answers come from headless Claude Code and are saved, so a rerun repeats the same result.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import type { BenchData, PracticeData, PracticeVersion } from "../src/lib/client-types";
import { LIMITS } from "../src/agents/contracts";
import { PROMPTS } from "../src/agents/prompts";
import type { Ask } from "../src/core/engine/ask";
import { canonical, sha256 } from "../src/core/engine/hash";
import { changeTitle, plan } from "../src/core/faults";
import { DECOY_INFO, FAULT_INFO, composeScenario } from "../src/core/scenarios";
import type { DecoyId, FaultId, IncidentView, Scenario } from "../src/core/types";
import { EXAMS, checkDrill, type Drill } from "./drills";
import { runIncident } from "./harness";
import { claude, recordingAsk } from "./subscription";

const file = (p: string) => new URL(p, import.meta.url);
const ask = recordingAsk(file("./data/arena-answers.json"));
const FAULTS = Object.keys(FAULT_INFO) as FaultId[];
const DECOYS = Object.keys(DECOY_INFO) as DecoyId[];

/** Saved free-form questions: the Saboteur, the Coach and the single-agent comparison. */
const extrasFile = file("./data/arena-extras.json");
const extras: Record<string, unknown> = existsSync(extrasFile) ? JSON.parse(readFileSync(extrasFile, "utf8")) : {};
async function askOnce<T extends z.ZodType>(model: string, system: string, input: unknown, schema: T): Promise<z.infer<T>> {
  const key = await sha256(canonical({ model, system, input }));
  extras[key] ??= await claude(model, system, canonical(input), { ...z.toJSONSchema(schema), $schema: undefined });
  writeFileSync(extrasFile, `${JSON.stringify(extras, null, 1)}\n`);
  return schema.parse(extras[key]);
}

async function pool<T, R>(items: T[], size: number, work: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]!, i);
      }
    }),
  );
  return out;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Captures what the Lead was asked, so new advice can be tried without rerunning everything. */
async function leadInput(s: Scenario): Promise<{ input: Record<string, unknown>; view: IncidentView } | null> {
  let input: Record<string, unknown> | null = null;
  const spy: Ask = async (step, i) => {
    if (step === "lead.theories") input = i as Record<string, unknown>;
    return ask(step, i);
  };
  const out = await runIncident(s, "FL-1", spy, { lessons: [] });
  return out && input ? { input, view: out.view } : null;
}

async function firstGuess(input: Record<string, unknown>, lessons: string[]): Promise<string[]> {
  const a = await ask("lead.theories", { ...input, lessons });
  return [...new Set(a?.output.theories[0]?.suspects ?? [])].slice(0, LIMITS.suspects).sort();
}

const SABOTEUR = `You are the Saboteur. You invent outages for a small online shop, to find what the lead investigator gets wrong.
Combine one or two faults with two to four misleading changes. Prefer combinations where the obvious suspect is innocent or where two causes are both needed. Use only ids from the lists. Never repeat an outage from "alreadyUsed".`;
const COACH = `You coach the lead investigator of outages in a small online shop. You see its first theories and the true causes. Write one short piece of general advice (at most 35 words) that would have led it to the right first theory in the drills it got wrong, without harming the ones it got right. Never mention a specific change id, and never tell it to always blame one kind of change.`;

async function practice(): Promise<void> {
  const taken = new Set(EXAMS.flat().map((s) => s.id));
  const drills: Drill[] = [];
  const kept: { drill: Drill; input: Record<string, unknown> }[] = [];
  for (let round = 0; round < 2; round++) {
    const wrong = [] as string[];
    for (const k of kept) if (!sameSet(await firstGuess(k.input, []), k.drill.truth)) wrong.push(k.drill.scenario.title);
    const out = await askOnce(
      "claude-opus-5-6",
      SABOTEUR,
      {
        faults: FAULTS.map((id) => ({ id, does: FAULT_INFO[id].plain })),
        misleading: DECOYS.map((id) => ({ id, does: DECOY_INFO[id].plain })),
        alreadyUsed: [...EXAMS[0], ...drills.map((d) => d.scenario)].map((s) => ({ faults: s.faults, misleading: s.decoys })),
        leadGotWrong: wrong,
        howMany: 6,
      },
      z.object({ outages: z.array(z.object({ faults: z.array(z.string()), misleading: z.array(z.string()) })) }),
    );
    const made = out.outages
      .map((o) => composeScenario(o.faults.filter((f): f is FaultId => FAULTS.includes(f as FaultId)).slice(0, 2), o.misleading.filter((d): d is DecoyId => DECOYS.includes(d as DecoyId)), false))
      .filter((s) => s.faults.length > 0 && !taken.has(s.id) && taken.add(s.id));
    await pool(made, 2, async (s) => {
      const { drill } = await checkDrill(s);
      drills.push(drill);
      const lead = drill.accepted ? await leadInput(s) : null;
      if (lead) kept.push({ drill, input: lead.input });
      console.log(drill.accepted ? "accepted" : "rejected", s.title, "|", s.decoys.join(), drill.accepted ? "" : drill.why);
    });
  }

  const score = async (lessons: string[]) => pool(kept, 3, async (k) => sameSet(await firstGuess(k.input, lessons), k.drill.truth));
  let lessons: string[] = [];
  let right = await score(lessons);
  const total = kept.length;
  const versions: PracticeVersion[] = [
    { id: "v1", parent: null, lesson: "No advice. The starting point.", kept: true, fixed: 0, broke: 0, score: right.filter(Boolean).length, total, reason: "First version." },
  ];
  console.log("v1", right.filter(Boolean).length, "/", total);
  let parent = "v1";
  const tried: { advice: string; result: string }[] = [];
  for (let n = 2; n <= 5 && right.some((r) => !r); n++) {
    const examples = await Promise.all(
      kept.map(async (k, i) => ({
        changes: k.input.changes,
        symptom: k.input.symptom,
        firstTheory: await firstGuess(k.input, lessons),
        trueCauses: k.drill.truth,
        right: right[i],
      })),
    );
    const { advice } = await askOnce("claude-opus-5-6", COACH, { examples, currentAdvice: lessons, tried }, z.object({ advice: z.string() }));
    const next = await score([...lessons, advice]);
    const fixed = next.filter((r, i) => r && !right[i]).length;
    const broke = next.filter((r, i) => !r && right[i]).length;
    const keep = fixed > 0 && broke === 0;
    const id = `v${n}`;
    versions.push({
      id,
      parent,
      lesson: advice,
      kept: keep,
      fixed,
      broke,
      score: next.filter(Boolean).length,
      total,
      reason: keep ? "It fixed drills and broke none." : broke > 0 ? "It broke drills that were right before." : "It did not fix any drill.",
    });
    tried.push({ advice, result: keep ? "kept" : `rejected: fixed ${fixed}, broke ${broke}` });
    console.log(id, keep ? "kept" : "rejected", `fixed ${fixed} broke ${broke}`, advice);
    if (keep) {
      lessons = [...lessons, advice];
      right = next;
      parent = id;
    }
  }
  const data: PracticeData = {
    generatedAt: new Date().toISOString(),
    note: "Scores count drills where the Lead's first theory was exactly the true cause, before any experiment.",
    drills: drills.map((d) => ({
      id: d.scenario.id,
      title: d.scenario.title,
      faults: d.scenario.faults.map((f) => FAULT_INFO[f].label),
      decoys: d.scenario.decoys.map((x) => DECOY_INFO[x].label),
      accepted: d.accepted,
      why: d.why,
    })),
    versions,
  };
  writeFileSync(file("../src/data/practice.json"), `${JSON.stringify(data, null, 1)}\n`);
  writeFileSync(file("../src/data/lessons.json"), `${JSON.stringify(lessons, null, 1)}\n`);
}

const SOLO = PROMPTS["lead.theories"].replace(/Your job:[\s\S]*/, "")
  .replace("You are one agent in Faultline, which finds", "You find")
  .replace(/You suggest\.[^\n]*never claim certainty\./, "Read all the evidence and name the cause yourself.") +
  `Answer with the change ids that together caused the outage: one id, or two if both were needed or both did damage. If you truly cannot tell, answer with an empty list.`;

async function exam(number: number): Promise<void> {
  const EXAM = EXAMS[number - 1]!;
  const lessons = JSON.parse(readFileSync(file("../src/data/lessons.json"), "utf8")) as string[];
  const mark = (got: string[], truth: string[]) => (got.length === 0 ? "unsure" : sameSet(got, truth) ? "right" : "wrong") as "right" | "wrong" | "unsure";
  /** What was proven counts however the incident ended: a failed repair must not hide a wrong proof. */
  const markProof = (v: IncidentView, truth: string[]) => {
    const got = v.theories.find((t) => t.verdict?.status === "proven")?.suspects ?? [];
    const m = mark(got, truth);
    return m === "wrong" && v.outcome !== "resolved" ? ("wrong_proof" as const) : m;
  };
  const experiments: Record<string, number[]> = { faultline: [], rules: [] };

  const rows = await pool(EXAM, 2, async (s) => {
    const { drill, capture } = await checkDrill(s);
    if (!drill.accepted || !capture) throw new Error(`exam drill is not fair: ${s.title}: ${drill.why}`);
    const full = await runIncident(s, "FL-1", ask, { lessons });
    const rules = await runIncident(s, "FL-1", async () => null);
    const solo = await askOnce(
      "claude-opus-5-6",
      SOLO,
      await soloEvidence(s),
      z.object({ reasoning: z.string(), cause: z.array(z.string()) }),
    );
    const ours = capture.facts.changes.filter((c) => c.origin === "ours");
    const count = (v: IncidentView) => v.runs.filter((r) => !["repair", "untouched"].includes(r.spec.arm)).length;
    experiments.faultline!.push(count(full!.view));
    experiments.rules!.push(count(rules!.view));
    const first = full!.view.theories.find((t) => t.from === "lead")?.suspects ?? [];
    const row = {
      drillId: s.id,
      title: `${s.title}, with ${s.decoys.length} misleading changes`,
      truth: plan(s).causes.map((c) => changeTitle(c.op)),
      combined: drill.truth.length > 1,
      results: {
        newest: mark([ours.at(-1)!.id], drill.truth),
        solo: mark([...new Set(solo.cause)], drill.truth),
        guess: mark(first, drill.truth),
        rules: markProof(rules!.view, drill.truth),
        faultline: markProof(full!.view, drill.truth),
      },
    };
    console.log(s.title, JSON.stringify(row.results), "truth", drill.truth.join("+"));
    return row;
  });
  const avg = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  const data: BenchData = {
    generatedAt: new Date().toISOString(),
    note: `${EXAM.length} outages that practice never used, one run each. Naming only half of a two-part cause counts as wrong. To reach a proof, Faultline ran ${avg(experiments.faultline!)} experiments on average with its agents and ${avg(experiments.rules!)} without them.`,
    methods: [
      { id: "newest", name: "Blame the newest change", what: "The simplest rule: whatever the team changed last." },
      { id: "solo", name: "One AI reads everything", what: "Claude Opus 5.6 sees all the evidence and names the cause. No experiments." },
      { id: "guess", name: "Our agents, no experiments", what: "The Lead's first theory, taken as the answer." },
      { id: "rules", name: "Experiments, no AI", what: "Our lab testing the newest changes first, then every combination." },
      { id: "faultline", name: "Faultline", what: "Agents suggest, experiments test, code decides." },
    ],
    rows,
  };
  writeFileSync(file(number === EXAMS.length ? "../src/data/bench.json" : `./data/exam-${number}-again.json`), `${JSON.stringify(data, null, 1)}\n`);
  console.log(data.note);
}

/** The same evidence our three investigators can reach, all in one message. */
async function soloEvidence(s: Scenario): Promise<unknown> {
  const { brief, lookup } = await import("../src/core/engine/evidence");
  const { breakShop } = await import("./harness");
  const c = (await breakShop(s))!.capture;
  return (["traces", "data", "changes"] as const).map((who) => {
    const b = brief(who, c);
    return { overview: b.overview, symptom: b.symptom, alarmAt: b.alarmAt, evidence: b.tools.flatMap((t) => t.targets.map((target) => ({ tool: t.tool, target, result: lookup(c, t.tool, target) }))) };
  });
}

if (process.argv[2] === "practice") await practice();
else if (process.argv[2] === "exam") await exam(Number(process.argv[3] ?? EXAMS.length));
else throw new Error("say practice or exam");
process.exit(0);
