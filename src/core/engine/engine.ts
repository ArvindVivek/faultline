import { LIMITS, MODELS, type StepId } from "../../agents/contracts";
import { decideCause, rebuildMatches } from "../verdict";
import { ALL_SERVICES } from "../lab/run";
import { counterTests, onItsOwn, putBack, repairRuns, unrelated, untouched, without, type CounterTest } from "../lab/specs";
import type { Capture } from "../shop/live";
import type {
  AgentAnswer,
  AgentId,
  AnswerSource,
  Change,
  Evidence,
  Finding,
  Health,
  IncidentFacts,
  Repair,
  RepairAction,
  RunResult,
  RunSpec,
  Theory,
  ToolCall,
  Verdict,
} from "../types";
import type { Ask } from "./ask";
import { asToolCall, brief, changeList, lookup, symptom, type Investigator } from "./evidence";
import { allowLookup, allowSuspects, hostileText, realEvidence, type Block } from "./gate";
import type { Journal } from "./journal";
import { learn, recall, type MemoryStore } from "./memory";
import { repairOptions } from "./repairs";

/** What the engine may do to the live shop. Every action has a key, so doing it twice is harmless. */
export interface ShopPort {
  /** Starts or widens a rollout: `percent` of shoppers get the repaired version. */
  canary(key: string, actions: RepairAction[], changes: Change[], percent: number): Promise<void>;
  /** The repaired version serves everyone. */
  promote(key: string): Promise<void>;
  /** Everyone goes back to the version from before the rollout. */
  undo(key: string): Promise<void>;
  /** For database changes, which every shopper shares. */
  direct(key: string, actions: RepairAction[], changes: Change[]): Promise<void>;
  /** Lets the shop run for a while, then reads the health of both versions. */
  observe(shopMs: number): Promise<{ canary: Health; stable: Health; all: Health }>;
}

export interface EngineDeps {
  journal: Journal;
  capture: Capture;
  lab: (facts: IncidentFacts, spec: RunSpec) => Promise<RunResult>;
  ask: Ask;
  shop: ShopPort;
  memory: MemoryStore;
  /** Resolves when a person answers. */
  decision: () => Promise<"approve" | "decline">;
  /** Slows steps slightly on screen so a person can follow. Scripts pass a no-op. */
  pace: (ms: number) => Promise<void>;
  /** Practice tries different advice for the Lead. The app ships with the version that won. */
  lessons?: string[];
}

const LOOK_MS = 8000;
/** A rollback can need a moment for queues to clear, so the last check may be repeated. */
const FINAL_CHECKS = 3;
/** At 10%, about two shoppers reach checkout in one look. */
const MAX_LOOKS = 3;
const ENOUGH_SHOPPERS = 5;
/** Long enough to take in the finished grid, short enough that nobody thinks the engine stopped. */
const READING_MS = 3000;

/**
 * Runs one incident from alarm to recovery. Each step first looks in the journal, so starting
 * the engine again after a crash skips everything already done and carries on.
 */
export class Engine {
  private facts: IncidentFacts;
  private results = new Map<string, Promise<RunResult>>();
  private proven: { cause: string[] } | null = null;

  constructor(private d: EngineDeps) {
    this.facts = d.capture.facts;
  }

  async run(): Promise<void> {
    const { journal } = this.d;
    if (journal.has("closed")) return;
    if (journal.rows.length > 1) {
      await journal.write({ type: "resumed", key: `resumed:${journal.rows.length}`, skipped: journal.rows.length });
    }
    await journal.write({ type: "opened", key: "opened", facts: this.facts });
    for (const [i, b] of hostileText(this.d.capture.logs).entries()) await this.block(`hostile:${i}`, b);

    // The first copy starts while the agents are still reading.
    const rebuild = this.checkRebuild();
    rebuild.catch(() => {}); // awaited below; this only covers a failure before we get there
    const remembered = await this.fromMemory();
    if (remembered && (await rebuild)) await this.evaluate(remembered, 0);

    if (!this.proven) {
      const theories = await this.theorize(await this.investigate());
      if (!(await rebuild)) return this.giveUp("The copies did not fail the way the live shop did, so no experiment could be trusted.");
      // Every rival is tested, even once one is proven: clearing the innocent change matters too.
      for (const t of theories) {
        void this.runAll([...without(t.suspects), ...onItsOwn(t.suspects, this.facts.changes)]).catch(() => {});
      }
      for (const t of theories) await this.evaluate(t, 1);
      if (!this.proven) for (const t of await this.thinkAgain(theories)) await this.evaluate(t, 2);
      if (!this.proven) await this.searchCombinations();
    }
    if (!this.proven) return this.giveUp("No cause could be proven. Everything that was ruled out is listed here.");
    // Time to read the finished experiments before the page moves on to the repair.
    if (!journal.has("repair")) await this.d.pace(READING_MS);
    await this.repair(this.proven.cause);
  }

  // -------------------------------------------------------------- investigate

  private async investigate(): Promise<Finding[]> {
    const answers = await Promise.all((["traces", "data", "changes"] as const).map((who) => this.investigator(who)));
    return answers.flatMap((a) => a.findings);
  }

  private async investigator(who: Investigator): Promise<AgentAnswer> {
    return this.agent(who, async (say) => {
      const b = brief(who, this.d.capture);
      const first = await say(`${who}.look`, b);
      const wanted = first?.lookups.slice(0, LIMITS.lookups) ?? defaultLookups(who, this.d.capture);
      const tools: ToolCall[] = [];
      for (const [i, w] of wanted.entries()) {
        const blocked = allowLookup(b, w.tool, w.target);
        if (blocked) await this.block(`lookup:${who}:${i}`, blocked);
        else tools.push(asToolCall(w.tool, w.target, lookup(this.d.capture, w.tool, w.target)));
      }
      const report = await say(`${who}.report`, {
        symptom: b.symptom,
        alarmAt: b.alarmAt,
        overview: b.overview,
        lookups: tools.map((t) => ({ tool: t.tool, target: t.args.target, result: t.result })),
      });
      const findings = (report?.findings ?? []).slice(0, LIMITS.findings).map((f) => realEvidence(f, (id) => this.exists(id)));
      return {
        tools,
        findings,
        summary: report?.summary ?? "No AI answer was available, so only the raw readings are shown.",
      };
    });
  }

  private exists(id: string): boolean {
    const [kind, rest] = id.split(":");
    if (kind === "trace") return this.d.capture.records.some((r) => String(r.id) === rest);
    if (kind === "query") return this.d.capture.queries.some((q) => q.name === rest);
    return this.facts.changes.some((c) => c.id === id);
  }

  /** Wraps one agent's work: start and finish rows, timing, and where the answers came from. */
  private async agent(
    who: AgentId,
    work: (say: <S extends StepId>(step: S, input: unknown) => ReturnType<typeof this.say<S>>) => Promise<Pick<AgentAnswer, "summary" | "findings" | "tools">>,
    about = "",
  ): Promise<AgentAnswer> {
    const key = `agent:${who}${about}:done`;
    const done = this.d.journal.get("agent_finished", key);
    if (done) return done.answer;
    await this.d.journal.write({ type: "agent_started", key: `agent:${who}${about}`, agent: who });
    await this.d.pace(500);
    const began = performance.now();
    const sources: AnswerSource[] = [];
    const result = await work(async (step, input) => {
      const a = await this.d.ask(step, input);
      sources.push(a?.source ?? "rules");
      return a?.output ?? null;
    });
    const source = (["rules", "live", "cached", "recorded"] as const).find((s) => sources.includes(s)) ?? "rules";
    const answer: AgentAnswer = {
      agent: who,
      source,
      model: source === "rules" ? "none" : MODELS[who],
      ...result,
      wallMs: Math.round(performance.now() - began),
      calls: sources.filter((s) => s !== "rules").length,
    };
    await this.d.journal.write({ type: "agent_finished", key, answer });
    return answer;
  }

  private async say<S extends StepId>(step: S, input: unknown) {
    return (await this.d.ask(step, input))?.output ?? null;
  }

  // -------------------------------------------------------------- theories

  private async fromMemory(): Promise<Theory | null> {
    const saved = this.d.journal.get("theories", "theories:0");
    if (saved) return saved.theories[0]!;
    // Decided once per incident: a resume must not start reading memory halfway through.
    if (this.d.journal.has("agent:traces")) return null;
    const match = recall(this.facts, await this.d.memory.list());
    if (!match) return null;
    const theory: Theory = {
      id: "t0",
      suspects: match.suspects,
      claim: `The same failure was caused by this before: ${this.names(match.suspects)}.`,
      prediction: "A copy without it will be healthy.",
      from: "memory",
    };
    await this.d.journal.write({
      type: "memory_match",
      key: "memory",
      incidentId: match.item.incidentId,
      note: `Same kind of failure as ${match.item.incidentId}. It is tested first, not trusted.`,
    });
    await this.d.journal.write({ type: "theories", key: "theories:0", round: 0, theories: [theory] });
    return theory;
  }

  private async theorize(findings: Finding[]): Promise<Theory[]> {
    const saved = this.d.journal.get("theories", "theories:1");
    if (saved) return saved.theories;
    let theories: Theory[] = [];
    await this.agent("lead", async (say) => {
      const out = await say("lead.theories", {
        symptom: symptom(this.facts.fingerprint),
        alarmAtSeconds: this.facts.detectedAt / 1000,
        changes: changeList(this.d.capture),
        findings: findings.map((f) => ({ text: f.text, evidence: f.evidence, confidence: f.confidence })),
        lessons: this.d.lessons ?? [],
      });
      for (const [i, t] of (out?.theories ?? []).slice(0, LIMITS.theories).entries()) {
        const suspects = [...new Set(t.suspects)].slice(0, LIMITS.suspects).sort();
        const blocked = allowSuspects(suspects, this.facts.changes);
        if (blocked) await this.block(`theory:${i}`, blocked);
        else if (!theories.some((x) => x.suspects.join() === suspects.join())) {
          theories.push({ id: `t${theories.length + 1}`, suspects, claim: t.claim, prediction: t.prediction, from: "lead" });
        }
      }
      if (theories.length === 0) theories = this.newestFirst();
      // Written before the agent's own row, so a crash in between cannot lose the theories.
      await this.d.journal.write({ type: "theories", key: "theories:1", round: 1, theories });
      return { summary: out?.summary ?? "No AI answer was available, so the newest changes are tested in order.", findings: [], tools: [] };
    });
    return theories;
  }

  /** Nothing was proven, so the Lead sees what every copy did and gets one more try. */
  private async thinkAgain(tested: Theory[]): Promise<Theory[]> {
    const saved = this.d.journal.get("theories", "theories:2");
    if (saved) return saved.theories;
    const theories: Theory[] = [];
    await this.agent("lead_revised", async (say) => {
      const out = await say("lead.revise", {
        symptom: symptom(this.facts.fingerprint),
        changes: changeList(this.d.capture),
        results: tested.map((t) => this.resultOf(t)),
      });
      const known = new Set(tested.map((t) => t.suspects.join()));
      for (const [i, t] of (out?.theories ?? []).slice(0, LIMITS.theories - 1).entries()) {
        const suspects = [...new Set(t.suspects)].slice(0, LIMITS.suspects).sort();
        const blocked = allowSuspects(suspects, this.facts.changes);
        if (blocked) await this.block(`theory:again:${i}`, blocked);
        else if (!known.has(suspects.join())) {
          known.add(suspects.join());
          theories.push({ id: `r${theories.length + 1}`, suspects, claim: t.claim, prediction: t.prediction, from: "lead_revised" });
        }
      }
      await this.d.journal.write({ type: "theories", key: "theories:2", round: 2, theories });
      return { summary: out?.summary ?? "No AI answer was available, so code searches every combination.", findings: [], tools: [] };
    });
    return theories;
  }

  /** One tested theory in words an agent can use. */
  private resultOf(t: Theory) {
    const say = (arm: string) => {
      const runs = this.d.journal.rows.flatMap((r) => (r.event.type === "run_finished" && r.event.result.spec.id.startsWith(`${arm}:${t.suspects.join("+")}:`) ? [r.event.result] : []));
      // Copies finish in any order. The question must not depend on it, or a saved answer is not found.
      const bad = runs.filter((r) => r.failed).sort((a, b) => a.spec.variant - b.spec.variant);
      const how = bad[0]?.fingerprint;
      if (runs.length === 0) return "not run";
      return bad.length === 0 ? "healthy" : `failed in ${bad.length} of ${runs.length}${how ? `: ${how.route} ${how.error ?? "slow"}` : ""}`;
    };
    return { suspects: t.suspects, withoutThem: say("fixed"), onTheirOwn: say("isolation"), verdict: this.d.journal.get("verdict", `verdict:${t.id}`)?.verdict.reason ?? "not tested" };
  }

  /** What to test when no AI is available: the most recent changes, one by one. */
  private newestFirst(): Theory[] {
    return [...this.facts.changes].reverse().slice(0, LIMITS.theories).map((c, i) => ({
      id: `t${i + 1}`,
      suspects: [c.id],
      claim: `"${c.title}" is one of the newest changes.`,
      prediction: "A copy without it will be healthy.",
      from: "rules" as const,
    }));
  }

  // -------------------------------------------------------------- experiments

  private async checkRebuild(): Promise<boolean> {
    const runs = await this.runAll(untouched());
    const matches = rebuildMatches(runs, this.facts.fingerprint);
    await this.d.journal.write({
      type: "rebuild_checked",
      key: "rebuild",
      matches,
      note: matches ? "The untouched copies fail the same way as the live shop." : "The untouched copies do not fail the way the live shop did.",
    });
    return matches;
  }

  private async evidence(suspects: string[], counter: RunResult[] = []): Promise<Evidence> {
    const [base, fixed, isolation] = await Promise.all([
      this.runAll(untouched()),
      this.runAll(without(suspects)),
      this.runAll(onItsOwn(suspects, this.facts.changes)),
    ]);
    const e: Evidence = {
      rebuildMatches: rebuildMatches(base, this.facts.fingerprint),
      suspects,
      fixed,
      isolation,
      putback: [],
      unrelated: [],
      counter,
    };
    // The two slower arms only matter for a theory that is still standing.
    if (fixed.every((r) => !r.failed) && isolation.every((r) => r.failed)) {
      [e.putback, e.unrelated] = await Promise.all([this.runAll(putBack(suspects)), this.runAll(unrelated())]);
    }
    return e;
  }

  /** Tests one theory. A theory that survives must also survive the Skeptic. */
  private async evaluate(t: Theory, round: number): Promise<void> {
    const key = `verdict:${t.id}`;
    const saved = this.d.journal.get("verdict", key);
    if (saved) {
      if (saved.verdict.status === "proven") this.proven ??= { cause: saved.verdict.cause };
      const smaller = this.d.journal.get("theories", `theories:${t.id}a`)?.theories[0];
      return smaller && this.evaluate(smaller, round);
    }
    // Whoever named the pair, an innocent change must not be blamed along with the real cause.
    if (t.suspects.length === 2) {
      const extra = await this.unneeded(t.suspects);
      if (extra) {
        const trimmed: Theory = { ...t, id: `${t.id}a`, suspects: [extra.enough], from: "combination", claim: `${this.names([extra.enough])} causes this without any help.` };
        await this.d.journal.write({ type: "theories", key: `theories:${trimmed.id}`, round, theories: [trimmed] });
        await this.verdict(t, { status: "ruled_out", reason: `${this.names([extra.other])} is not needed. ${this.names([extra.enough])} is enough by itself.` });
        return this.evaluate(trimmed, round);
      }
    }
    let e = await this.evidence(t.suspects);
    let v = decideCause(e);
    if (v.status === "proven" && !this.proven) {
      e = { ...e, counter: await this.challenge(t) };
      v = decideCause(e);
    }
    await this.verdict(t, v);
  }

  private async verdict(t: Theory, verdict: Verdict): Promise<void> {
    await this.d.journal.write({ type: "verdict", key: `verdict:${t.id}`, theoryId: t.id, verdict });
    if (verdict.status === "proven") this.proven ??= { cause: verdict.cause };
    await this.d.pace(500);
  }

  /** Of a claimed pair, is one member already enough alone? Then the other is a bystander. */
  private async unneeded(pair: string[]): Promise<{ enough: string; other: string } | null> {
    for (const [i, id] of pair.entries()) {
      const [fixed, alone] = await Promise.all([this.runAll(without([id])), this.runAll(onItsOwn([id], this.facts.changes))]);
      if (fixed.every((r) => !r.failed) && alone.every((r) => r.failed)) return { enough: id, other: pair[1 - i]! };
    }
    return null;
  }

  private async challenge(t: Theory): Promise<RunResult[]> {
    const tests = counterTests(t.suspects, this.facts.changes);
    if (t.from === "memory") return this.runAll([tests[0]!.spec]);
    const key = `challenge:${t.id}`;
    let picked: CounterTest[] = [];
    await this.agent("skeptic", async (say) => {
      const out = await say("skeptic.tests", {
        symptom: symptom(this.facts.fingerprint),
        theory: { claim: t.claim, suspects: t.suspects },
        changes: changeList(this.d.capture),
        tests: tests.map((x) => ({ id: x.id, does: x.label })),
      });
      const chosen: Finding[] = [];
      for (const [i, p] of (out?.tests ?? []).slice(0, LIMITS.tests).entries()) {
        const test = tests.find((x) => x.id === p.id);
        if (test) {
          picked.push(test);
          chosen.push({ text: `${test.label}. ${p.why}`, evidence: [test.spec.id], confidence: "medium" });
        } else {
          await this.block(`${key}:${i}`, { what: `Test "${p.id.slice(0, 60)}"`, reason: "The Skeptic may only pick tests from the list.", path: ["agent answer", "test list check", "stopped"] });
        }
      }
      if (picked.length === 0) {
        picked = [tests[0]!];
        chosen.push({ text: `${tests[0]!.label}.`, evidence: [tests[0]!.spec.id], confidence: "medium" });
      }
      return { summary: out?.summary ?? "No AI answer was available, so the standard extra test is used.", findings: chosen, tools: [] };
    }, `:${t.id}`).then((a) => {
      const ids = a.findings.flatMap((f) => f.evidence);
      picked = tests.filter((x) => ids.includes(x.spec.id));
    });
    return this.runAll((picked.length ? picked : [tests[0]!]).map((x) => x.spec));
  }

  /**
   * No theory held. Code now asks two questions of every change: does removing it help, and does it
   * break the shop alone? The answers show which changes only do harm together, or which broke
   * separately. If that is still unclear, code starts from every change and leaves out one at a
   * time while the rest still explains the failure.
   */
  private async searchCombinations(): Promise<void> {
    const saved = this.d.journal.get("theories", "theories:3");
    if (saved) return this.evaluate(saved.theories[0]!, 3);
    const all = this.facts.changes;
    const first = (specs: RunSpec[]) => this.runOne(specs[0]!);
    const answers = await Promise.all(
      all.map(async (c) => ({ id: c.id, helps: !(await first(without([c.id]))).failed, breaks: (await first(onItsOwn([c.id], all))).failed })),
    );
    const together = answers.filter((a) => a.helps && !a.breaks).map((a) => a.id);
    const breakers = answers.filter((a) => a.breaks).map((a) => a.id);
    let suspects = breakers.length > 0 ? breakers : together;
    if (suspects.length < 2 && !answers.some((a) => a.helps && a.breaks)) {
      suspects = all.map((c) => c.id);
      for (const c of [...all].reverse()) {
        const fewer = suspects.filter((id) => id !== c.id);
        if (fewer.length > 0 && !(await first(without(fewer))).failed) suspects = fewer;
      }
    }
    if (suspects.length === 0) return;
    const separate = suspects.every((id) => breakers.includes(id));
    const theory: Theory = {
      id: "c1",
      suspects,
      claim:
        suspects.length === 1
          ? `${this.names(suspects)} causes this by itself. The agents had not suspected it.`
          : separate
            ? `${this.names(suspects)}. Each breaks the shop by itself, and both happened.`
            : `${this.names(suspects)}. Together they cause this.`,
      prediction: "A copy without them will be healthy, and a copy with only them will fail.",
      from: "combination",
    };
    await this.d.journal.write({ type: "theories", key: "theories:3", round: 3, theories: [theory] });
    return this.evaluate(theory, 3);
  }

  private runAll(specs: RunSpec[]): Promise<RunResult[]> {
    return Promise.all(specs.map((s) => this.runOne(s)));
  }

  /** Each experiment runs once, however many theories need its result. */
  private runOne(spec: RunSpec): Promise<RunResult> {
    const key = `run:${spec.id}:done`;
    const saved = this.d.journal.get("run_finished", key);
    if (saved) return Promise.resolve(saved.result);
    let running = this.results.get(spec.id);
    if (!running) {
      running = (async () => {
        await this.d.journal.write({ type: "run_started", key: `run:${spec.id}`, spec });
        const result = await this.d.lab(this.facts, spec);
        await this.d.journal.write({ type: "run_finished", key, result });
        return result;
      })();
      this.results.set(spec.id, running);
    }
    return running;
  }

  // -------------------------------------------------------------- repair

  private async repair(causeIds: string[]): Promise<void> {
    const cause = this.facts.changes.filter((c) => causeIds.includes(c.id));
    const repair = await this.chooseRepair(cause);
    if (!repair) return this.giveUp("The cause is proven, but none of the known repairs fixed the copy.");
    if (!(await this.approved(repair))) return this.giveUp(`The cause is proven. The repair "${repair.title}" was declined, so a person needs to take over.`);
    const recovered = repair.gradual ? await this.rollOut(repair) : await this.applyAtOnce(repair);
    if (!recovered) {
      return this.giveUp(
        repair.gradual
          ? "The repair did not help the live shop, so it was undone."
          : `"${repair.title}" is in place, but the live shop is still not healthy. A person needs to look at it.`,
      );
    }

    const { item, again } = await learn(this.d.memory, this.facts, causeIds, repair.title);
    await this.d.journal.write({
      type: "learned",
      key: "learned",
      note: again ? `Seen ${item.timesSeen} times now. Next time this cause is tested first.` : "Saved to memory. Next time this cause is tested first.",
    });
    await this.d.journal.write({ type: "closed", key: "closed", outcome: "resolved", summary: `${this.names(causeIds)} caused it. The repair that worked: ${repair.title}.` });
  }

  private async chooseRepair(cause: Change[]): Promise<Repair | null> {
    const chosen = this.d.journal.get("repair_chosen", "repair");
    if (chosen && this.d.journal.get("repair_tested", `repair:${chosen.repair.id}:tested`)?.healthy) return chosen.repair;
    const options = repairOptions(cause);
    let order: string[] = [];
    const answer = await this.agent("fixer", async (say) => {
      const out = await say("fixer.order", {
        symptom: symptom(this.facts.fingerprint),
        provenCause: cause.map((c) => `${c.id}: ${c.title}`),
        options: options.map((o) => ({ id: o.id, title: o.title, why: o.why, risk: o.risk, riskReason: o.riskReason, undo: o.undo })),
      });
      return {
        summary: out?.summary ?? "No AI answer was available, so repairs are tried in their standard order.",
        findings: (out?.order ?? []).filter((id) => options.some((o) => o.id === id)).map((id) => ({ text: options.find((o) => o.id === id)!.title, evidence: [id], confidence: "medium" as const })),
        tools: [],
      };
    });
    order = answer.findings.flatMap((f) => f.evidence);
    const sorted = [...order.map((id) => options.find((o) => o.id === id)!), ...options.filter((o) => !order.includes(o.id))];
    for (const r of sorted) {
      const runs = await this.runAll(repairRuns(r.id, r.actions));
      const healthy = runs.every((x) => !x.failed);
      if (!healthy) {
        await this.d.journal.write({ type: "repair_tested", key: `repair:${r.id}:tested`, repairId: r.id, healthy, note: `"${r.title}" did not heal the copy, so it was not used.` });
        continue;
      }
      await this.d.journal.write({ type: "repair_chosen", key: "repair", repair: r, options });
      await this.d.journal.write({ type: "repair_tested", key: `repair:${r.id}:tested`, repairId: r.id, healthy, note: "The failing copy recovered in 3 of 3 runs." });
      return r;
    }
    return null;
  }

  private async approved(r: Repair): Promise<boolean> {
    const { journal } = this.d;
    if (journal.has("approved")) return true;
    if (journal.has("declined")) return false;
    if (r.risk === "low") {
      await journal.write({ type: "approved", key: "approved", repairId: r.id, by: "policy" });
      return true;
    }
    await journal.write({ type: "approval_needed", key: "approval", repairId: r.id, reason: r.riskReason });
    const answer = await this.d.decision();
    if (answer === "approve") await journal.write({ type: "approved", key: "approved", repairId: r.id, by: "person" });
    else await journal.write({ type: "declined", key: "declined", repairId: r.id });
    return answer === "approve";
  }

  private async rollOut(r: Repair): Promise<boolean> {
    const { journal, shop } = this.d;
    const key = `${this.facts.id}:${r.id}`;
    for (const percent of [10, 50, 100] as const) {
      const step = `rollout:${percent}`;
      const saved = journal.get("rollout_step", step);
      if (saved?.ok) continue;
      if (journal.has("rolled_back")) return false;
      // Also before the last step: after a page reload the shop is a new one that never saw 10% or 50%.
      await shop.canary(key, r.actions, this.facts.changes, percent === 100 ? 50 : percent);
      if (percent === 100) await shop.promote(key);

      let seen = await shop.observe(LOOK_MS);
      let ok = !seen.all.failing;
      if (percent < 100) {
        // Few shoppers reach the page that broke in the first step, so wait until enough of them have.
        const looks = [seen];
        while (looks.length < MAX_LOOKS && !seen.canary.failing && this.onBrokenPage(looks).seen < ENOUGH_SHOPPERS) looks.push((seen = await shop.observe(LOOK_MS)));
        ok = canaryIsBetter(seen.canary, seen.stable) && this.onBrokenPage(looks).fine;
      }
      for (let i = 1; percent === 100 && !ok && i < FINAL_CHECKS; i++) {
        seen = await shop.observe(LOOK_MS);
        ok = !seen.all.failing;
      }
      await journal.write({
        type: "rollout_step",
        key: step,
        percent,
        canary: percent === 100 ? seen.all : seen.canary,
        stable: percent === 100 ? null : seen.stable,
        ok,
        note: rolloutNote(percent, seen, ok),
      });
      if (!ok) {
        await shop.undo(key);
        await journal.write({ type: "rolled_back", key: "rolled_back", reason: `At ${percent}% the repaired version was not healthy, so everyone went back to the version before it.` });
        return false;
      }
    }
    return true;
  }

  /** The page that broke, on the repaired version, over every look so far. */
  private onBrokenPage(looks: { canary: Health; stable: Health }[]): { seen: number; fine: boolean } {
    const count = (side: "canary" | "stable") => {
      const page = looks.flatMap((l) => l[side].routes.filter((r) => r.route === this.facts.fingerprint.route));
      return { seen: page.reduce((n, r) => n + r.requests, 0), failed: Math.round(page.reduce((n, r) => n + r.requests * r.errorRate, 0)) };
    };
    const [repaired, rest] = [count("canary"), count("stable")];
    // One failure can be bad luck. More have to be far rarer than for everyone else.
    return { seen: repaired.seen, fine: repaired.failed <= 1 || repaired.failed / repaired.seen < rest.failed / Math.max(1, rest.seen) / 2 };
  }

  private async applyAtOnce(r: Repair): Promise<boolean> {
    const { journal, shop } = this.d;
    const saved = journal.get("rollout_step", "rollout:100");
    if (saved) return saved.ok;
    await shop.direct(`${this.facts.id}:${r.id}`, r.actions, this.facts.changes);
    let seen = await shop.observe(LOOK_MS);
    for (let i = 1; seen.all.failing && i < FINAL_CHECKS; i++) seen = await shop.observe(LOOK_MS);
    const ok = !seen.all.failing;
    await journal.write({ type: "rollout_step", key: "rollout:100", percent: 100, canary: seen.all, stable: null, ok, note: rolloutNote(100, seen, ok) });
    return ok;
  }

  // -------------------------------------------------------------- small helpers

  private giveUp(summary: string): Promise<void> {
    return this.d.journal.write({ type: "closed", key: "closed", outcome: "needs_person", summary });
  }

  private block(key: string, b: Block): Promise<void> {
    return this.d.journal.write({ type: "blocked", key: `blocked:${key}`, ...b });
  }

  private names(ids: string[]): string {
    return ids.map((id) => `"${this.facts.changes.find((c) => c.id === id)?.title ?? id}"`).join(" and ");
  }
}

function defaultLookups(who: Investigator, c: Capture): { tool: string; target: string }[] {
  const route = c.facts.fingerprint.route;
  if (who === "traces") return [{ tool: "failing_request", target: route }, { tool: "over_time", target: route }];
  if (who === "data") {
    const jump = [...c.queries].sort((a, b) => b.pages / b.baselinePages - a.pages / a.baselinePages)[0];
    return [...(jump ? [{ tool: "query_plan", target: jump.name }] : []), ...ALL_SERVICES.filter((s) => s !== "gateway").map((target) => ({ tool: "connections", target }))].slice(0, LIMITS.lookups);
  }
  return c.facts.changes.slice(-LIMITS.lookups).map((x) => ({ tool: "read_change", target: x.id }));
}

const errorsIn = (h: Health) => {
  const total = h.routes.reduce((n, r) => n + r.requests, 0);
  return total ? h.routes.reduce((n, r) => n + r.errorRate * r.requests, 0) / total : 0;
};

/** Few shoppers see the first step, so it is judged on all pages together. */
export function canaryIsBetter(canary: Health, stable: Health): boolean {
  if (canary.failing) return false;
  return errorsIn(canary) < 0.1 || errorsIn(canary) < errorsIn(stable) / 2;
}

function rolloutNote(percent: number, seen: { canary: Health; stable: Health; all: Health }, ok: boolean): string {
  const slowest = (h: Health) => (Math.max(0, ...h.routes.map((r) => r.p95)) / 1000).toFixed(1);
  const say = (h: Health) => `${Math.round(errorsIn(h) * 100)}% of requests failing, slowest page ${slowest(h)} s`;
  if (percent === 100) return ok ? `Everyone is on the repaired version. ${say(seen.all)}.` : `Still unhealthy with everyone on the repaired version. ${say(seen.all)}.`;
  return `Repaired version: ${say(seen.canary)}. Everyone else: ${say(seen.stable)}.`;
}
