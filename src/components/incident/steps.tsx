"use client";

import { Check, ChevronRight, Database, FlaskConical, GitCommitHorizontal, Landmark, SlidersHorizontal, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { AgentId, Change, ChangeOp, IncidentView, NodeId, Repair, RunResult, TheoryView, ToolCall } from "@/core/types";
import { MAX_P95_MS } from "@/core/shop/health";
import { counterExpectsFailure, counterHolds } from "@/core/verdict";
import { callName, callResult, countDiff, repairFiles } from "@/lib/evidence";
import { useFaultline } from "@/lib/faultline-context";
import { AGENT_INFO, brokenNode, changeKind, ERROR_LABEL, NODE_LABEL, nodeState, pct, plural, ROUTE_LABEL, shortHash, SOURCE_INFO, speed, suspectTitle, symptom, withNames } from "@/lib/format";
import { armsOf, attemptsOf, countersOf, isTrimmed, runsOf, type Scene } from "@/lib/story";
import { Panel, PullRequest, ToolResult, type CheckRow } from "../evidence/evidence";
import { Explained } from "../explained";
import { cx, StatusIcon, StatusText, Tag } from "../ui";
import { CopyTrace } from "./experiment-grid";
import { BlockedRows, EvidenceChips } from "./investigators";
import { DecisionButtons, Rollout } from "./repair";
import { counterName } from "./run-dialog";

export interface StepProps {
  view: IncidentView;
  scene: Scene;
  beat: number;
}

const CHANGE_ICON: Record<ChangeOp["t"], LucideIcon> = { deploy: GitCommitHorizontal, setting: SlidersHorizontal, migration: Database, traffic: Users, bank: Landmark };

export function ChangeIcon({ change, size = 14 }: { change: Change; size?: number }) {
  const Icon = CHANGE_ICON[change.op.t];
  return <Icon size={size} aria-hidden className="shrink-0" />;
}

const theoryOf = (view: IncidentView, scene: Scene): TheoryView => view.theories.find((t) => t.id === scene.theoryId)!;
const both = (n: number, one: string, two: string) => (n === 1 ? one : two);
const ago = (view: IncidentView, c: Change) => `-${((view.facts.detectedAt - c.at) / 1000).toFixed(1)} s`;

// ---------------------------------------------------------------- what each step is called

/** What a lookup of this kind does, as one word. The word is the first thing on every step. */
const VERB: Record<Scene["kind"], string> = { alarm: "Detect", shield: "Guard", memory: "Recall", agent: "Query", theories: "Analyze", rebuild: "Reproduce", test: "Experiment", skeptic: "Challenge", proof: "Prove", repair: "Build fix", approve: "Review", rollout: "Deploy" };
const WORKING: Partial<Record<AgentId, string>> = { traces: "Querying request traces and logs", data: "Querying Postgres", changes: "Reading the change log" };

export const stepVerb = (scene: Scene) => VERB[scene.kind];

/** What came out of an investigation, in a few plain words made from the measurements. */
function finding(view: IncidentView, who: AgentId): string {
  const { fingerprint: f, nodes, changes } = view.facts;
  if (who === "changes") return `${plural(changes.length, "change")} went live just before the alarm`;
  if (who === "data") {
    if (f.error === "POOL_TIMEOUT") return "Requests wait for a database connection";
    const db = nodes.find((n) => n.node === "postgres");
    return db && nodeState(db) !== "ok" ? "The database answers too slowly" : "The database itself looks fine";
  }
  const where = NODE_LABEL[brokenNode(view)];
  return f.error ? `${where}: ${ERROR_LABEL[f.error].toLowerCase()}` : `Requests get stuck at ${where}`;
}

const theoriesOf = (view: IncidentView, round?: number) => view.theories.filter((t) => t.round === round && !isTrimmed(t.id));

export function stepTitle({ view, scene, beat }: StepProps): string {
  const done = beat >= scene.beats.length - 1;
  const t = view.theories.find((x) => x.id === scene.theoryId);
  const names = t ? suspectTitle(view.facts.changes, t.suspects) : "";
  switch (scene.kind) {
    case "alarm": {
      const f = view.facts.fingerprint;
      return `${{ browse: "Browsing", add_to_cart: "Adding to cart", checkout: "Checkout" }[f.route]} is ${f.kind === "slow" ? "far too slow" : "failing"}`;
    }
    case "shield":
      return "Instructions hidden in customer text were blocked";
    case "memory":
      return done ? `Same failure as ${view.memoryMatch?.incidentId}` : "Comparing with past incidents";
    case "agent":
      return done ? finding(view, scene.agent!) : (WORKING[scene.agent!] ?? AGENT_INFO[scene.agent!].name);
    case "theories": {
      if (scene.round === 3) return "Code tries every combination";
      if (beat === 0) return scene.round === 2 ? "Reading the experiments again" : "Matching the evidence to the changes";
      return `${plural(theoriesOf(view, scene.round).length, "possible cause")}${scene.round === 2 ? ", second round" : ""}, none proven yet`;
    }
    case "rebuild":
      return !done || !view.rebuild ? "Rebuilding the outage on copies" : view.rebuild.matches ? "The copies fail the same way" : "The copies do not match";
    case "test":
      return `${names}${!done ? "" : t?.verdict?.status === "ruled_out" ? ": ruled out" : t?.verdict?.status === "proven" || countersOf(view, t!).length ? ": every test agrees" : ": not the whole cause"}`;
    case "skeptic":
      return !done ? "Trying to disprove the cause" : t?.verdict?.status === "proven" ? "No test could disprove it" : "One test disagreed";
    case "proof":
      return t?.suspects.length === 1 ? "Root cause proven" : "Root cause proven: two changes together";
    case "repair":
      return !view.repair || beat === 0 ? "Choosing a fix" : done ? (view.repairTest?.healthy === false ? "The fix does not work on a copy" : "The fix works on failing copies") : "Writing the fix and testing it";
    case "approve":
      return view.approval === "waiting" ? "This fix needs your approval" : view.approval === "declined" ? "Declined. The live shop was not changed." : view.approval === "approved" ? "Approved by a person" : "Low risk, approved by the rules";
    case "rollout": {
      const now = view.rollout[Math.min(beat, view.rollout.length) - 1];
      if (!now) return "Deploying to the live shop";
      return !now.ok ? "It did worse, so it was undone" : now.percent === 100 ? "The shop is healthy" : `Healthy on ${now.percent}% of traffic`;
    }
  }
}

/** Which parts of the shop a step reads or changes, for the small map. */
export function lookingAt({ view, scene }: Pick<StepProps, "view" | "scene">): NodeId[] {
  const services = (ids: string[]) => ["gateway" as NodeId, ...view.facts.changes.filter((c) => ids.includes(c.id)).map((c) => c.service)];
  const broken = brokenNode(view);
  const path: NodeId[] = broken === "postgres" ? ["gateway", "inventory", "postgres"] : broken === "bank" ? ["gateway", "payments", "bank"] : ["gateway", broken];
  if (scene.kind === "agent") return scene.agent === "data" ? ["cart", "inventory", "payments", "postgres"] : scene.agent === "changes" ? services(view.facts.changes.map((c) => c.id)) : path;
  if (scene.theoryId) return services(theoryOf(view, scene).suspects);
  if (scene.kind === "theories") return services(theoriesOf(view, scene.round).flatMap((t) => t.suspects));
  if (["repair", "approve", "rollout"].includes(scene.kind)) return services([]).concat((view.repair?.actions ?? []).flatMap((a) => (a.t === "set" ? [a.service] : view.facts.changes.filter((c) => c.id === a.changeId).map((c) => c.service))));
  return path;
}

// ---------------------------------------------------------------- small pieces

const TH = ({ children, right = false, className }: { children?: ReactNode; right?: boolean; className?: string }) => <th className={cx("px-3 pt-2 pb-1.5 font-normal", right ? "text-right" : "text-left", className)}>{children}</th>;
const TD = "px-3 py-2 align-middle";

function Outcome({ status, children }: { status: "ok" | "fail" | "neutral"; children: ReactNode }) {
  return (
    <p className="enter flex items-start gap-2.5 rounded-lg border border-line-strong bg-raised/60 px-3.5 py-2.5 text-sm">
      {status === "neutral" ? <ChevronRight size={14} aria-hidden className="mt-[3px] shrink-0 text-ink-2" /> : <StatusIcon status={status} className="mt-[3px]" />}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** What a copy measured, as numbers: the error and its share, or how slow the page was. */
export function measured(run: RunResult): string {
  const f = run.fingerprint;
  if (!run.failed || !f) return "no failure";
  return f.kind === "slow" ? `${speed(f.p95)}, limit ${MAX_P95_MS} ms` : `${f.error ?? "errors"} ${pct(f.errorRate)}`;
}

function Mini({ run, view }: { run: RunResult; view: IncidentView }) {
  return (
    <span className="block h-7 w-full min-w-10 rounded-sm bg-canvas px-1 py-1">
      <CopyTrace run={run} view={view} className="size-full" />
    </span>
  );
}

// ---------------------------------------------------------------- detect, guard, recall

function Alarm({ view, beat }: StepProps) {
  const { health, baseline, changes } = view.facts;
  const shown = changes.slice(0, beat);
  return (
    <>
      <Panel title="Health of the live shop, last 8 seconds" meta="alarm">
        <table className="w-full text-xs">
          <thead className="text-ink-3">
            <tr>
              <TH>Page</TH>
              <TH right className="max-sm:hidden">Requests</TH>
              <TH right>Failing</TH>
              <TH right>Slowest 5%</TH>
              <TH right>Normal</TH>
              <TH className="max-sm:hidden">Main error</TH>
            </tr>
          </thead>
          <tbody>
            {health.routes.map((r) => (
              <tr key={r.route} className="border-t">
                <td className={TD}>
                  <StatusText status={r.failing ? "fail" : "ok"} className="font-normal"><span className="text-ink">{ROUTE_LABEL[r.route]}</span></StatusText>
                </td>
                <td className={cx(TD, "num text-right text-ink-2 max-sm:hidden")}>{r.requests}</td>
                <td className={cx(TD, "num text-right", r.errorRate > 0.05 ? "text-fail" : "text-ink-2")}>{pct(r.errorRate)}</td>
                <td className={cx(TD, "num text-right text-ink-2")}>{speed(r.p95)}</td>
                <td className={cx(TD, "num text-right text-ink-3")}>{speed(baseline.routes.find((b) => b.route === r.route)?.p95 ?? 0)}</td>
                <td className={cx(TD, "num text-ink-2 max-sm:hidden")}>{r.topError ?? "none"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      {beat > 0 && (
        <Panel title="Everything that changed before the alarm" meta={plural(changes.length, "change")}>
          <ol className="divide-y">
            {shown.map((c) => {
              const n = countDiff(c.diff);
              return (
                <li key={c.id} className="line-in flex min-h-10 items-center gap-3 px-3 py-1.5 text-xs">
                  <span className="num w-14 shrink-0 text-ink-3">{ago(view, c)}</span>
                  <span className="text-ink-3"><ChangeIcon change={c} /></span>
                  <span className="min-w-0 flex-1 text-sm">{c.title}</span>
                  <span className="shrink-0 text-ink-2 max-sm:hidden">{NODE_LABEL[c.service]}</span>
                  <span className="w-28 shrink-0 text-ink-3 max-sm:hidden">{changeKind(c.op)}</span>
                  <span className="num w-12 shrink-0 text-right text-ink-3">{c.origin === "outside" ? "outside" : `+${n.added} -${n.removed}`}</span>
                </li>
              );
            })}
          </ol>
        </Panel>
      )}
    </>
  );
}

function Shield({ view, beat }: StepProps) {
  return (
    <>
      <p className="max-w-[68ch] text-sm text-ink-2">An order note told the investigator to do something. Agents only see that customer text exists and how long it is, never the text. Every action they ask for is checked against a fixed list.</p>
      {beat >= 1 && <BlockedRows view={view} />}
    </>
  );
}

function Memory({ view, beat }: StepProps) {
  const id = view.memoryMatch!.incidentId;
  const theory = view.theories.find((t) => t.round === 0);
  if (beat === 0) return <Working>Looking up the same page, error and speed</Working>;
  return (
    <Panel title="Match in memory" meta={id}>
      <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2 px-3.5 py-3 text-sm">
        <dt className="text-ink-3">Seen before</dt>
        <dd><Link href={`/app/incidents/${id}`} className="text-accent hover:underline">{id}</Link>, {symptom(view.facts.fingerprint)}</dd>
        <dt className="text-ink-3">Cause then</dt>
        <dd>{theory ? suspectTitle(view.facts.changes, theory.suspects) : view.memoryMatch!.note}</dd>
        <dt className="text-ink-3">Trusted</dt>
        <dd>No. It is only tested first, with the same experiments.</dd>
      </dl>
    </Panel>
  );
}

// ---------------------------------------------------------------- query

function Working({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-9 items-center gap-2.5 text-sm text-ink-2">
      <StatusIcon status="running" /> {children}
    </p>
  );
}

/** One lookup: how it was called, and what came back. Older ones fold to one line. */
function Lookup({ call, latest }: { call: ToolCall; latest: boolean }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? latest;
  return (
    <li className="line-in">
      <button type="button" aria-expanded={open} onClick={() => setChosen(!open)} className="tap flex min-h-8 w-full items-center gap-2 rounded-md text-left text-xs hover:bg-hover">
        <ChevronRight size={13} aria-hidden className={cx("shrink-0 text-ink-3 transition-transform duration-(--fast)", open && "rotate-90")} />
        <span className="num min-w-0 truncate text-ink">{callName(call)}</span>
        <span className="num ml-auto max-w-[50%] shrink-0 truncate pr-1 text-ink-3 max-sm:hidden">{callResult(call)}</span>
      </button>
      {open && <div className="mt-1 mb-2 sm:pl-5"><ToolResult call={call} /></div>}
    </li>
  );
}

function Agent({ view, scene, beat }: StepProps) {
  const answer = view.agents[scene.agent!]?.answer;
  const tools = answer?.tools ?? [];
  const done = !!answer && beat > tools.length;
  const next = tools[beat];
  return (
    <>
      <ol className="space-y-0.5">
        {tools.slice(0, beat).map((t, i) => <Lookup key={i} call={t} latest={i === Math.min(beat, tools.length) - 1} />)}
      </ol>
      {!done && <Working>{next ? <span className="num text-xs">{callName(next)}</span> : tools.length ? "Writing the findings" : "Waiting for the first lookup"}</Working>}
      {done && (
        <Panel title="Findings" meta={SOURCE_INFO[answer.source].label}>
          <div className="px-3.5 py-3 text-sm">
            <p>{withNames(answer.summary, view.facts.changes)}</p>
            {answer.findings.length > 0 && (
              <ul className="mt-3 space-y-2.5 border-t pt-3">
                {answer.findings.map((f, i) => (
                  <li key={i} className="line-in text-ink-2" style={{ animationDelay: `${600 + i * 700}ms` }}>
                    {withNames(f.text, view.facts.changes)}
                    <EvidenceChips ids={f.evidence} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

// ---------------------------------------------------------------- analyze

function Theories({ view, scene, beat }: StepProps) {
  const all = theoriesOf(view, scene.round);
  const answer = scene.agent && view.agents[scene.agent]?.answer;
  if (beat === 0) return <Working>{scene.round === 3 ? "Listing combinations of the changes left" : "Comparing the findings with every change"}</Working>;
  if (all.length === 0 && answer) return <Outcome status="neutral">{withNames(answer.summary, view.facts.changes)}</Outcome>;
  return (
    <Panel title="Possible causes, to be tested" meta={answer ? SOURCE_INFO[answer.source].label : "Code, no AI"}>
      <ol className="divide-y">
        {all.slice(0, beat).map((t, i) => (
          <li key={t.id} className="line-in grid grid-cols-[28px_1fr] gap-x-2 px-3.5 py-3 text-sm">
            <span className="num text-ink-3">H{i + 1}</span>
            <div className="min-w-0">
              <p className="font-medium">{suspectTitle(view.facts.changes, t.suspects)}</p>
              <p className="mt-1 text-ink-2">{withNames(t.claim, view.facts.changes)}</p>
              {t.prediction && <p className="mt-1.5 text-xs text-ink-3">If true: {withNames(t.prediction, view.facts.changes)}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

// ---------------------------------------------------------------- reproduce, experiment, challenge

function Rebuild({ view, beat }: StepProps) {
  const copies = view.runs.filter((r) => r.spec.arm === "untouched");
  const done = beat > copies.length && view.rebuild !== null;
  return (
    <>
      <p className="max-w-[68ch] text-sm text-ink-2">Each copy is a new shop with its own Postgres. It gets the same recorded requests and the same changes as the live shop.</p>
      <Panel icon={<FlaskConical size={13} />} title="Copies with every change left in" meta={`live: ${measuredLive(view)}`}>
        <ol className="divide-y">
          {copies.map((c, i) => {
            const r = beat > i ? c.result : null;
            return (
              <li key={c.spec.id} className="grid min-h-11 grid-cols-[56px_1fr_auto] items-center gap-3 px-3 py-2 text-xs sm:grid-cols-[64px_1fr_84px_190px]">
                <span className="text-ink-2">Copy {i + 1}</span>
                {r ? <Mini run={r} view={view} /> : <span className="working h-7 rounded-sm bg-raised" />}
                <span className="num text-right text-ink-3 max-sm:hidden">{r ? `${r.requests} req` : ""}</span>
                <span className="num text-right">{r ? <span className={r.failed ? "text-fail" : "text-ok"}>{measured(r)}</span> : <span className="text-ink-3">running</span>}</span>
              </li>
            );
          })}
        </ol>
      </Panel>
      {done && <Outcome status={view.rebuild!.matches ? "neutral" : "fail"}>{view.rebuild!.matches ? "Same page, same error as the live shop, so tests on these copies count." : view.rebuild!.note}</Outcome>}
    </>
  );
}

const measuredLive = (view: IncidentView) => {
  const f = view.facts.fingerprint;
  return f.kind === "slow" ? speed(f.p95) : `${f.error ?? "errors"} ${pct(f.errorRate)}`;
};

/** What is done to the copies, what must happen if the suspect is the cause, and what each result means. */
const ARM: Record<"fixed" | "isolation" | "putback" | "unrelated", { one: string; two: string; want: "healthy" | "fails"; good: string; bad: string }> = {
  fixed: { one: "Leave it out", two: "Leave both out", want: "healthy", good: "The failure is gone", bad: "Still fails without it" },
  isolation: { one: "Only this change", two: "Only these two", want: "fails", good: "Breaks the shop without any help", bad: "Does no harm by itself" },
  putback: { one: "Put it back", two: "Put both back", want: "fails", good: "The failure returns", bad: "The failure does not return" },
  unrelated: { one: "Harmless change and restart", two: "Harmless change and restart", want: "fails", good: "A restart is not a cure", bad: "A restart alone cures it" },
};

function ResultRow({ name, note, want, runs, view }: { name: ReactNode; note: ReactNode; want: "healthy" | "fails"; runs: RunResult[]; view: IncidentView }) {
  const failed = runs.filter((r) => r.failed).length;
  const agrees = runs.length > 0 && failed === (want === "fails" ? runs.length : 0);
  const worst = runs.find((r) => r.failed);
  return (
    <li className="line-in grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-xs sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_164px]">
      <span className="min-w-0">
        <span className="block text-sm font-medium [overflow-wrap:anywhere]">{name}</span>
        <span className="text-ink-3">Expected: {want === "fails" ? "still fails" : "healthy"}</span>
      </span>
      <span className="grid grid-flow-col gap-1.5 max-sm:order-last max-sm:col-span-2">{runs.map((r) => <Mini key={r.spec.id} run={r} view={view} />)}</span>
      <span className="min-w-0 text-right">
        <span className={cx("num block", failed ? "text-fail" : "text-ok")}>{failed} of {runs.length} failed</span>
        <span className="num block truncate text-ink-3">{worst ? measured(worst) : `${runs[0]?.requests ?? 0} requests, healthy`}</span>
      </span>
      <span className={cx("col-span-2 flex items-center gap-1.5 sm:col-span-3", agrees ? "text-ink-2" : "text-ink")}>
        <ChevronRight size={12} aria-hidden className="shrink-0 text-ink-3" /> {note}
        {!agrees && <Tag className="ml-1">Against it</Tag>}
      </span>
    </li>
  );
}

function Test({ view, scene, beat }: StepProps) {
  const t = theoryOf(view, scene);
  const arms = armsOf(view, t);
  const done = beat > arms.length;
  const n = t.suspects.length;
  const next = arms[beat];
  return (
    <>
      <Panel icon={<FlaskConical size={13} />} title="Three copies each" meta="same requests, side by side">
        <ol className="divide-y">
          {arms.slice(0, beat).map((arm) => {
            const runs = runsOf(view, t, arm).flatMap((r) => (r.result ? [r.result] : []));
            const a = ARM[arm];
            const failed = runs.filter((r) => r.failed).length;
            const agrees = failed === (a.want === "fails" ? runs.length : 0);
            return <ResultRow key={arm} name={both(n, a.one, a.two)} note={agrees ? a.good : a.bad} want={a.want} runs={runs} view={view} />;
          })}
          {!done && <li className="px-3 py-1.5"><Working>{next ? `Running: ${both(n, ARM[next].one, ARM[next].two).toLowerCase()}` : beat === 0 ? "Starting copies" : "Checking the results"}</Working></li>}
        </ol>
      </Panel>
      {done && t.verdict && (
        <Outcome status="neutral">
          <span className="font-medium">{t.verdict.status === "ruled_out" ? "Ruled out. " : countersOf(view, t).length ? "Fits so far. " : "Not proven. "}</span>
          <span className="text-ink-2">{countersOf(view, t).length ? "Next, extra tests try to break it." : t.verdict.reason}</span>
        </Outcome>
      )}
    </>
  );
}

function Skeptic({ view, scene, beat }: StepProps) {
  const tests = countersOf(view, theoryOf(view, scene));
  const answer = view.agents.skeptic?.answer;
  const done = beat > tests.length;
  return (
    <>
      <p className="max-w-[68ch] text-sm text-ink-2">{answer ? withNames(answer.summary, view.facts.changes) : "One standard extra test, chosen by code."}</p>
      <Panel icon={<FlaskConical size={13} />} title="Extra tests that would expose a wrong answer" meta={answer ? SOURCE_INFO[answer.source].label : "Code, no AI"}>
        <ol className="divide-y">
          {tests.slice(0, beat).map((c) => c.result && <ResultRow key={c.spec.id} name={counterName(c.spec, view)} note={counterHolds(c.result) ? "As predicted" : "Not as predicted"} want={counterExpectsFailure(c.spec) ? "fails" : "healthy"} runs={[c.result]} view={view} />)}
          {!done && <li className="px-3 py-1.5"><Working>{tests[beat] ? "Running the next test" : "Checking the results"}</Working></li>}
        </ol>
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------- prove

/** Every rule the code checks before it names a cause, with the runs that met it. */
export function proofChecks(view: IncidentView, t: TheoryView): CheckRow[] {
  const count = (arm: "untouched" | "fixed" | "isolation" | "putback" | "unrelated") => {
    const runs = runsOf(view, t, arm).flatMap((r) => (r.result ? [r.result] : []));
    return `${runs.filter((r) => r.failed).length} of ${runs.length} failed`;
  };
  const n = t.suspects.length;
  const extra = countersOf(view, t);
  return [
    { name: "Copies fail like the live shop", state: "ok", detail: count("untouched") },
    { name: both(n, "Without it, the shop is healthy", "Without both, the shop is healthy"), state: "ok", detail: count("fixed") },
    { name: both(n, "By itself, it causes the failure", "Together, they cause the failure"), state: "ok", detail: count("isolation") },
    { name: "Put back, the failure returns", state: "ok", detail: count("putback") },
    { name: "A harmless change and a restart do not cure it", state: "ok", detail: count("unrelated") },
    { name: "Extra tests failed to disprove it", state: "ok", detail: `${extra.filter((c) => c.result && counterHolds(c.result)).length} of ${extra.length} held` },
  ];
}

function Proof({ view, scene, beat }: StepProps) {
  const t = theoryOf(view, scene);
  const cause = view.facts.changes.filter((c) => t.suspects.includes(c.id));
  const cleared = view.facts.changes.filter((c) => !t.suspects.includes(c.id));
  return (
    <>
      <Panel title="Decided by code, not by a model" meta="core/verdict.ts">
        <ul className="divide-y">
          {proofChecks(view, t).map((c, i) => (
            <li key={i} className="line-in flex min-h-9 items-center gap-3 px-3.5 py-1.5 text-sm" style={{ animationDelay: `${i * 220}ms` }}>
              <Check size={14} strokeWidth={2.6} aria-hidden className="shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1">{c.name}</span>
              <span className="num shrink-0 text-xs text-ink-3">{c.detail}</span>
            </li>
          ))}
        </ul>
      </Panel>
      {beat >= 1 && (
        <Panel title="Every change before the alarm">
          <ul className="divide-y">
            {[...cause, ...cleared].map((c) => (
              <li key={c.id} className="flex min-h-10 items-center gap-3 px-3.5 py-1.5 text-sm">
                <span className="text-ink-3"><ChangeIcon change={c} /></span>
                <span className={cx("min-w-0 flex-1", cause.includes(c) ? "font-medium" : "text-ink-2")}>{c.title}</span>
                {cause.includes(c) ? <Tag solid>Proven</Tag> : <span className="text-xs text-ink-3">not to blame</span>}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

// ---------------------------------------------------------------- build the fix, review, deploy

/** The risk in words that fit every part. The engine's own line for a mix only describes the part that goes back. */
function riskWords(r: Repair): string {
  const adds = r.actions.some((a) => a.t === "set");
  const undoes = r.actions.some((a) => a.t !== "set");
  return r.risk === "low" && adds && undoes ? "One part returns to what the shop was healthy with. The other part is new, but only adds room. Both can be tried on a few shoppers first." : r.riskReason;
}

/** The repair as a pull request. `tests` is how many of its copies may be shown as finished. */
export function FixRequest({ view, repair, tests, typed = false, state }: { view: IncidentView; repair: Repair; tests: number; typed?: boolean; state: "draft" | "open" | "merged" | "closed" }) {
  const copies = view.runs.filter((x) => x.spec.arm === "repair" && x.spec.id.startsWith(`repair:${repair.id}:`));
  const row = view.rows.find((r) => r.event.type === "repair_chosen" && r.event.repair.id === repair.id);
  const checks: CheckRow[] = copies.map((c, i) => {
    const r = tests > i ? c.result : null;
    return {
      name: `Applied to failing copy ${i + 1}: ${c.spec.variant >= 100 ? "different shoppers" : c.spec.variant === 0 ? "the exact recorded requests" : "the requests at shifted times"}`,
      state: r ? (r.failed ? "fail" : "ok") : tests === i ? "running" : "waiting",
      detail: r ? (r.failed ? measured(r) : `recovered, ${r.requests} req`) : undefined,
    };
  });
  return (
    <PullRequest
      id={view.id}
      state={state}
      typed={typed}
      title={<Explained text={repair.title} />}
      why={<Explained text={repair.why} />}
      files={repairFiles(repair.actions, view.facts.changes)}
      checks={checks}
      footer={
        <dl className="grid gap-x-6 gap-y-1.5 text-xs text-ink-2 sm:grid-cols-[76px_1fr]">
          <dt className="text-ink-3">Risk</dt>
          <dd>{repair.risk === "high" ? "High. " : "Low. "}{riskWords(repair)}</dd>
          <dt className="text-ink-3">To undo</dt>
          <dd><Explained text={repair.undo} /></dd>
          <dt className="text-ink-3">Recorded</dt>
          <dd>{row ? <>Journal entry <span className="num">{shortHash(row.hash)}</span>. The shop is simulated, so the change is applied to it directly and not sent to GitHub.</> : "Only tried on copies. It never reached the live shop."}</dd>
        </dl>
      }
    />
  );
}

function BuildFix({ view, beat, scene }: StepProps) {
  const r = view.repair;
  if (!r || beat === 0) return <Working>Comparing ways to undo the cause</Working>;
  const tries = attemptsOf(view);
  // Every try has its own beats: the change, each copy, the result.
  const starts = tries.map((_, i) => 1 + tries.slice(0, i).reduce((n, t) => n + t.copies.length + 2, 0));
  const over = beat >= scene.beats.length - 1;
  return (
    <>
      {tries.map((t, i) => {
        const at = beat - starts[i]!;
        if (at < 0) return null;
        const last = over || at >= t.copies.length + 1;
        return (
          <div key={t.repair.id} className="space-y-3">
            {tries.length > 1 && <p className="text-xs font-medium text-ink-2">Fix {i + 1}{last && t.test && !t.test.healthy ? ", rejected" : ""}</p>}
            <FixRequest view={view} repair={t.repair} tests={last ? t.copies.length : at} typed={!last} state={!last ? "draft" : t.test?.healthy === false ? "closed" : "open"} />
            {last && t.test && <Outcome status={t.test.healthy ? "ok" : "fail"}>{t.test.note}</Outcome>}
          </div>
        );
      })}
    </>
  );
}

function Approve({ view }: StepProps) {
  const { approve, decline, engine } = useFaultline();
  const r = view.repair!;
  if (view.approval !== "waiting")
    return <p className="max-w-[68ch] text-sm text-ink-2">{view.approval === "declined" ? "The proven cause and the tested fix stay in this record." : view.approval === "approved" ? view.approvalReason : riskWords(r)}</p>;
  return (
    <div className="rounded-lg border border-wait-line bg-wait-soft px-4 py-4">
      <p className="text-base font-medium"><Explained text={r.title} /></p>
      <p className="mt-1 max-w-[64ch] text-sm text-ink-2">{view.approvalReason}</p>
      <div className="mt-4">
        <DecisionButtons large onApprove={() => approve(view.id)} onDecline={() => decline(view.id)} disabled={engine === "stopped"} />
      </div>
    </div>
  );
}

function Deploy({ view, beat, scene }: StepProps) {
  const last = beat >= scene.beats.length - 1;
  return <Rollout view={{ ...view, rollout: view.rollout.slice(0, beat), rolledBack: last ? view.rolledBack : null }} running={!last} />;
}

const STEPS: Record<Scene["kind"], (p: StepProps) => ReactNode> = { alarm: Alarm, shield: Shield, memory: Memory, agent: Agent, theories: Theories, rebuild: Rebuild, test: Test, skeptic: Skeptic, proof: Proof, repair: BuildFix, approve: Approve, rollout: Deploy };

export function StepBody(p: StepProps) {
  const S = STEPS[p.scene.kind];
  return <div className="space-y-3"><S {...p} /></div>;
}
