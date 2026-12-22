"use client";

import { Brain, Check, Copy, Database, FileSearch, Gavel, GitCompareArrows, HandHelping, Lightbulb, LineChart, Network, Search, ShieldCheck, ShieldX, Swords, UserRound, Wrench, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AgentId, IncidentView, NodeId, Repair as RepairOption, RunResult, TheoryView } from "@/core/types";
import { actionText, AGENT_INFO, brokenNode, ERROR_LABEL, NODE_LABEL, nodeState, pct, plural, ROUTE_LABEL, SOURCE_INFO, speed, suspectTitle, withNames } from "@/lib/format";
import { armsOf, countersOf, runsOf, type Scene, type TEST_ARMS } from "@/lib/story";
import { useFaultline } from "@/lib/faultline-context";
import { Explained } from "../explained";
import { traceMax } from "../incident/experiment-grid";
import { actionDiff, DecisionButtons } from "../incident/repair";
import { counterName } from "../incident/run-dialog";
import { cx, Diff } from "../ui";
import { ShopMap } from "./shop-map";
import { Copies, Crowd, Orb, Result, Stamp, Suspect, wait, Words } from "./parts";

export interface SceneProps {
  view: IncidentView;
  scene: Scene;
  beat: number;
}

/** Every scene has the same shape, so the eye always knows where to look. */
function Stage({ title, line, children, top }: { title: ReactNode; line?: ReactNode; children: ReactNode; top?: ReactNode }) {
  return (
    <div className="flex w-full flex-col items-center text-center">
      {top}
      <h2 className="max-w-[22ch] font-display text-[30px] leading-[1.08] font-semibold tracking-[-0.025em] sm:text-[42px]">{title}</h2>
      {line && <p className="mt-3 min-h-[25px] max-w-[52ch] text-lg text-ink-2">{line}</p>}
      <div className="mt-8 w-full sm:mt-10">{children}</div>
    </div>
  );
}

const results = (runs: { result: RunResult | null }[]) => runs.map((r) => r.result);
const theoryOf = (view: IncidentView, scene: Scene): TheoryView => view.theories.find((t) => t.id === scene.theoryId)!;
const changesOf = (view: IncidentView, ids: string[]) => view.facts.changes.filter((c) => ids.includes(c.id));
const both = (n: number, one: string, two: string) => (n === 1 ? one : two);

// ---------------------------------------------------------------- 1. alarm

function Alarm({ view, beat }: SceneProps) {
  const f = view.facts.fingerprint;
  const slow = f.kind === "slow";
  const { changes, detectedAt } = view.facts;
  const thing = { browse: "Browsing", add_to_cart: "Adding to cart", checkout: "Checkout" }[f.route];
  return (
    <Stage title={`${thing} is ${slow ? "far too slow" : "failing"}`} line={beat === 0 ? "The alarm just went off." : "All of this changed just before. Which one did it?"}>
      <div className="mx-auto grid max-w-[860px] items-center gap-8 sm:grid-cols-[240px_1fr] sm:gap-12">
        <div className="relative mx-auto flex size-44 items-center justify-center sm:size-56">
          <span aria-hidden className="ring absolute inset-6 rounded-full border-2 border-fail" />
          <span aria-hidden className="ring absolute inset-6 rounded-full border-2 border-fail [animation-delay:1.1s]" />
          <span aria-hidden className="absolute inset-0 rounded-full bg-fail/12 blur-2xl" />
          <span className="relative flex size-[78%] flex-col items-center justify-center rounded-full border border-fail-line bg-panel">
            <span className="font-display text-4xl font-bold tracking-[-0.03em] text-fail sm:text-5xl">{slow ? speed(f.p95) : pct(f.errorRate)}</span>
            <span className="mt-0.5 text-ink-2">{slow ? "to load" : "failing"}</span>
          </span>
        </div>
        <ul className="min-h-[232px] space-y-2.5">
          {changes.slice(0, Math.max(0, beat)).map((c) => (
            <li key={c.id} className="arrive">
              <Suspect change={c} note={`${Math.max(1, Math.round((detectedAt - c.at) / 1000))} s before the alarm`} />
            </li>
          ))}
        </ul>
      </div>
    </Stage>
  );
}

// ---------------------------------------------------------------- 2. investigate

function Shield({ view, beat }: SceneProps) {
  const note = view.blocked.map((b) => /"([\s\S]+)"/.exec(b.what)?.[1]).find(Boolean) ?? "";
  return (
    <Stage title="A customer tries to give orders" line={beat >= 1 ? "Blocked. No agent ever sees what a customer typed." : "This was hidden in an order note."}>
      <div className="mx-auto flex max-w-[760px] flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-10">
        <div className="arrive max-w-[380px] rounded-2xl rounded-br-sm border border-fail-line bg-fail-soft px-5 py-4 text-left text-base [overflow-wrap:anywhere]">
          <UserRound size={18} aria-hidden className="mb-2 text-fail" />
          {note}
        </div>
        <span className={cx("transition-opacity duration-500", beat >= 1 ? "opacity-100" : "opacity-20")}>
          <Orb icon={beat >= 1 ? ShieldX : ShieldCheck} busy={false} size={148} tone={beat >= 1 ? "fail" : "ink"} />
        </span>
      </div>
    </Stage>
  );
}

function Memory({ view, beat }: SceneProps) {
  const id = view.memoryMatch!.incidentId;
  const theory = view.theories.find((t) => t.round === 0);
  return (
    <Stage top={<span className="mb-5"><Orb icon={Brain} busy={beat === 0} /></span>} title={beat === 0 ? "Have we seen this before?" : "It looks familiar"} line={beat >= 1 && <>Same failure as <Link href={`/app/incidents/${id}`} className="font-medium text-accent hover:underline">{id}</Link>. So test that cause before anything else.</>}>
      <div className="mx-auto grid max-w-[620px] gap-3">
        {beat >= 1 && theory && changesOf(view, theory.suspects).map((c) => <Suspect key={c.id} change={c} big note="Remembered, not trusted" className="arrive" />)}
      </div>
    </Stage>
  );
}

const AGENT_ICON: Record<AgentId, LucideIcon> = { traces: Network, data: Database, changes: GitCompareArrows, lead: Lightbulb, lead_revised: Lightbulb, skeptic: Swords, fixer: Wrench };
const AGENT_TITLE: Partial<Record<AgentId, string>> = { traces: "Following the broken requests", data: "Checking the database", changes: "Reading what changed" };
const LOOKUP: Record<string, { icon: LucideIcon; text: string }> = {
  failing_request: { icon: Search, text: "Followed one request" },
  over_time: { icon: LineChart, text: "Read errors by the second" },
  logs: { icon: FileSearch, text: "Read the logs" },
  query_plan: { icon: Database, text: "Checked a slow query" },
  connections: { icon: Network, text: "Counted connections" },
  memory: { icon: LineChart, text: "Checked memory" },
  read_change: { icon: FileSearch, text: "Read a change" },
  around_change: { icon: GitCompareArrows, text: "Compared before and after" },
};

/** Where each investigator looks, for the small map. */
function lookingAt(view: IncidentView, who: AgentId): NodeId[] {
  if (who === "data") return ["postgres", "cart", "inventory", "payments"];
  if (who === "changes") return [...new Set(view.facts.changes.map((c) => c.service))];
  const broken = brokenNode(view);
  return broken === "postgres" ? ["gateway", "inventory", "postgres"] : broken === "bank" ? ["gateway", "payments", "bank"] : ["gateway", broken];
}

/** What came out of it, in a few plain words made from the measurements. The agent's own answer is below it. */
function finding(view: IncidentView, who: AgentId): string {
  const { fingerprint: f, nodes, changes } = view.facts;
  if (who === "changes") return `${plural(changes.length, "change")}, right before it broke`;
  const db = nodes.find((n) => n.node === "postgres");
  if (who === "data") {
    if (f.error === "POOL_TIMEOUT") return "Requests wait for a database connection";
    return db && nodeState(db) !== "ok" ? "The database answers too slowly" : "The database itself looks fine";
  }
  const where = NODE_LABEL[brokenNode(view)];
  return f.error ? `${where}: ${ERROR_LABEL[f.error].toLowerCase()}` : `Requests get stuck at ${where}`;
}

function Agent({ view, scene, beat }: SceneProps) {
  const who = scene.agent!;
  const answer = view.agents[who]?.answer;
  const tools = answer?.tools ?? [];
  const done = answer !== null && answer !== undefined && beat > tools.length;
  return (
    <Stage
      top={
        <span className="mb-5 flex flex-col items-center gap-2">
          <Orb icon={AGENT_ICON[who]} busy={!done} size={84} />
          <span className="text-ink-2">{AGENT_INFO[who].name}</span>
        </span>
      }
      title={done ? finding(view, who) : AGENT_TITLE[who]}
    >
      <div className="mb-7">
        <ShopMap look={lookingAt(view, who)} broken={done && who === "traces" ? brokenNode(view) : null} busy={!done} />
      </div>
      <ul className="mx-auto flex min-h-9 max-w-[760px] flex-wrap justify-center gap-2">
        {tools.slice(0, beat).map((t, i) => {
          const l = LOOKUP[t.tool] ?? { icon: Search, text: t.tool.replaceAll("_", " ") };
          // Two looks of the same kind differ in where they looked.
          const where = (NODE_LABEL as Record<string, string>)[String(t.args.target)];
          return (
            <li key={i} className="arrive flex h-9 items-center gap-2 rounded-full border border-line-strong bg-panel px-3.5 text-sm">
              <l.icon size={14} aria-hidden className="text-accent" /> {l.text}{where && `: ${where}`}
            </li>
          );
        })}
      </ul>
      <div className="mx-auto mt-5 min-h-[132px] max-w-[660px]">
        {done && (
          <figure className="arrive rounded-2xl border border-line-strong bg-panel px-6 py-5 text-left">
            <blockquote className="text-base leading-6 text-ink-2">
              <Words text={withNames(answer.summary, view.facts.changes)} after={0.4} each={0.09} />
            </blockquote>
            <figcaption className="mt-3 text-xs text-ink-3">{SOURCE_INFO[answer.source].label}</figcaption>
          </figure>
        )}
      </div>
    </Stage>
  );
}

// ---------------------------------------------------------------- 3. suspects

function Theories({ view, scene, beat }: SceneProps) {
  const all = view.theories.filter((t) => t.round === scene.round && !/a+$/.test(t.id));
  const again = scene.round! > 1;
  const code = scene.round === 3;
  const summary = scene.agent && view.agents[scene.agent]?.answer?.summary;
  const none = beat >= 1 && all.length === 0;
  return (
    <Stage
      top={
        <span className="mb-5 flex flex-col items-center gap-2">
          <Orb icon={code ? Search : Lightbulb} busy={beat === 0} tone={again ? "ember" : "accent"} />
          <span className="text-ink-2">{code ? "Code, no AI" : "The Lead"}</span>
        </span>
      }
      title={code ? "Trying every combination" : again ? "That was not the whole answer" : beat === 0 ? "Putting it together" : `${both(all.length, "One suspect", `${all.length} suspects`)}. No proof yet.`}
      line={again && !code ? "The Lead looks at what the copies did, and thinks again." : beat >= 1 && !again ? "Each one gets its own experiment." : undefined}
    >
      <ol className={cx("mx-auto grid gap-3 text-left", all.length > 1 ? "max-w-[1000px] md:grid-cols-[repeat(var(--n),minmax(0,1fr))]" : "max-w-[560px]")} style={{ "--n": all.length } as React.CSSProperties}>
        {all.slice(0, beat).map((t) => (
          <li key={t.id} className="arrive flex flex-col gap-2.5 rounded-2xl border border-line-strong bg-raised/50 p-3">
            {changesOf(view, t.suspects).map((c) => (
              <Suspect key={c.id} change={c} />
            ))}
            <p className="px-1.5 pb-1 text-ink-2">
              <Words text={withNames(t.claim, view.facts.changes)} after={0.5} each={0.07} />
            </p>
          </li>
        ))}
      </ol>
      {none && summary && <p className="arrive mx-auto max-w-[60ch] text-lg">{withNames(summary, view.facts.changes)}</p>}
    </Stage>
  );
}

// ---------------------------------------------------------------- 4. experiments

function Rebuild({ view, beat }: SceneProps) {
  const copies = view.runs.filter((r) => r.spec.arm === "untouched");
  const shown = copies.map((c, i) => (beat > i ? c.result : null));
  const done = beat > copies.length && view.rebuild !== null;
  return (
    <Stage title={done ? (view.rebuild!.matches ? "Same failure. Safe to experiment." : "The copies do not match") : "Rebuild the outage"} line={done ? (view.rebuild!.matches ? "The real shop stays untouched. All tests run on copies." : view.rebuild!.note) : "Three copies of the shop get the same recorded requests."}>
      <div className="mx-auto grid max-w-[820px] gap-4 sm:grid-cols-3">
        {copies.map((c, i) => (
          <div key={c.spec.id} className="arrive rounded-2xl border border-line-strong bg-panel p-4" style={wait(0.4 + i * 0.35)}>
            <span className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium">
                <Copy size={15} aria-hidden className="text-ink-3" /> Copy {i + 1}
              </span>
              <span className="min-h-6">{shown[i] && <Result runs={[shown[i]]} after={1.2} />}</span>
            </span>
            <Single run={shown[i] ?? null} view={view} />
          </div>
        ))}
      </div>
    </Stage>
  );
}

function Single({ run, view, tall = true }: { run: RunResult | null; view: IncidentView; tall?: boolean }) {
  return (
    <span className="[&>span]:grid-cols-1 block">
      <Copies runs={[run]} kind={view.facts.fingerprint.kind} max={traceMax(view)} tall={tall} />
    </span>
  );
}

/** What was done to the copies, and what it says about the suspect when they stay healthy or fail. */
const ARM_LINE: Record<(typeof TEST_ARMS)[number], { one: string; two: string; healthy: string; fails: string }> = {
  fixed: { one: "Leave it out", two: "Leave them out", healthy: "Recovered: looks guilty", fails: "Still broken without it" },
  isolation: { one: "Only this one", two: "Only these two", healthy: "Harmless by itself", fails: "Enough to break the shop" },
  putback: { one: "Put it back", two: "Put them back", healthy: "Did not break again", fails: "Broke again: looks guilty" },
  unrelated: { one: "Change something else", two: "Change something else", healthy: "A restart alone helps", fails: "A restart is no cure" },
};

function Test({ view, scene, beat }: SceneProps) {
  const t = theoryOf(view, scene);
  const arms = armsOf(view, t);
  const suspects = changesOf(view, t.suspects);
  const done = beat > arms.length;
  const standing = countersOf(view, t).length > 0 || t.verdict?.status === "proven";
  const out = t.verdict?.status === "ruled_out";
  return (
    <Stage title={!done ? both(suspects.length, "Is it this one?", "Is it these two together?") : standing ? "This fits. Now try to break it." : out ? "Not this one" : "Not the whole answer"} line={!done ? both(suspects.length, "If the shop is fine without it, it looks guilty.", "If the shop is fine without them, they look guilty.") : standing ? "Every test points the same way." : t.verdict ? <Explained text={t.verdict.reason} /> : undefined}>
      <div className="mx-auto max-w-[820px]">
        <div className={cx("relative mx-auto grid gap-2.5", suspects.length > 1 ? "lg:grid-cols-2" : "max-w-[620px]")}>
          {suspects.map((c) => (
            <Suspect key={c.id} change={c} state={done && !standing ? "cleared" : "open"} className="transition-opacity duration-700 sm:px-5 sm:py-4" />
          ))}
          {done && !standing && (
            <span className="absolute top-full right-4 -translate-y-1/2 rounded-lg bg-canvas sm:top-1/2">
              <Stamp tone="ink">{out ? "Ruled out" : "Not enough"}</Stamp>
            </span>
          )}
        </div>
        <ol className="mt-6 space-y-2 sm:space-y-2.5">
          {arms.slice(0, beat).map((arm) => {
            const runs = results(runsOf(view, t, arm));
            const l = ARM_LINE[arm];
            const failed = runs.some((r) => r?.failed);
            return (
              <li key={arm} className="arrive grid grid-cols-[1fr_64px_78px] items-center gap-x-3 rounded-xl border bg-panel px-3.5 py-2.5 text-left sm:grid-cols-[216px_1fr_112px] sm:gap-x-4 sm:px-4 sm:py-3">
                <span>
                  <span className="block text-base leading-5 font-medium">{both(suspects.length, l.one, l.two)}</span>
                  <span className="late mt-0.5 block text-ink-2" style={wait(2.2)}>
                    {failed ? l.fails : l.healthy}
                  </span>
                </span>
                {/* A phone has room for one of the three copies. They nearly always agree, and the result counts all of them. */}
                <span className="sm:hidden">
                  <Single run={runs[0] ?? null} view={view} tall={false} />
                </span>
                <span className="max-sm:hidden">
                  <Copies runs={runs} kind={view.facts.fingerprint.kind} max={traceMax(view)} />
                </span>
                <span className="justify-self-end sm:justify-self-start">
                  <Result runs={runs} />
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </Stage>
  );
}

// ---------------------------------------------------------------- 5. challenge

function Skeptic({ view, scene, beat }: SceneProps) {
  const t = theoryOf(view, scene);
  const tests = countersOf(view, t);
  const done = beat > tests.length;
  const held = t.verdict?.status === "proven";
  return (
    <Stage
      top={
        <span className="mb-5 flex flex-col items-center gap-2">
          <Orb icon={Swords} busy={!done} tone="ember" />
          <span className="text-ink-2">The Skeptic</span>
        </span>
      }
      title={!done ? "Trying to prove us wrong" : held ? "It could not" : "It found a hole"}
      line={!done ? "It picks extra tests that would expose a wrong answer." : held ? "Every extra test agreed." : "One extra test disagreed, so nothing is claimed."}
    >
      <ol className="mx-auto max-w-[760px] space-y-2.5">
        {tests.slice(0, beat).map((c) => (
          <li key={c.spec.id} className="arrive grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-xl border bg-panel px-4 py-3 text-left sm:grid-cols-[1fr_200px_112px]">
            <span className="text-base leading-6 font-medium [overflow-wrap:anywhere]">{counterName(c.spec, view)}</span>
            <span className="max-sm:order-last max-sm:col-span-2">
              <Single run={c.result} view={view} />
            </span>
            <span className="justify-self-end sm:justify-self-start">
              <Result runs={[c.result]} />
            </span>
          </li>
        ))}
      </ol>
    </Stage>
  );
}

function Proof({ view, scene, beat }: SceneProps) {
  const t = theoryOf(view, scene);
  const suspects = changesOf(view, t.suspects);
  return (
    <Stage top={<span className="mb-5"><Orb icon={Gavel} busy={false} tone="ember" size={96} /></span>} title={both(suspects.length, "This is the cause", "These two caused it together")} line={beat >= 1 ? "Decided by code, not by an AI." : undefined}>
      <div className="relative mx-auto grid max-w-[640px] gap-3">
        {suspects.map((c, i) => (
          <Suspect key={c.id} change={c} big state="guilty" className="arrive" style={wait(i * 0.25)} />
        ))}
        <span className="mt-3 flex justify-center">
          <Stamp tone="ember" big after={0.9}>
            Proven
          </Stamp>
        </span>
      </div>
      {beat >= 1 && (
        <div className="arrive mx-auto mt-8 grid max-w-[640px] grid-cols-2 gap-3 text-left">
          {(["fixed", "isolation"] as const).map((arm) => (
            <div key={arm}>
              <p className="mb-1.5 text-ink-2">{arm === "fixed" ? both(suspects.length, "Without it", "Without them") : both(suspects.length, "With it", "With them")}</p>
              <Single run={runsOf(view, t, arm)[0]?.result ?? null} view={view} />
            </div>
          ))}
        </div>
      )}
    </Stage>
  );
}

// ---------------------------------------------------------------- 6. repair

/** A repair in a few words. The full title says exactly what changes. */
function repairName(r: RepairOption): string {
  if (r.actions.some((a) => a.t === "undo_migration")) return "Undo the database change";
  if (r.actions.some((a) => a.t === "rollback")) return r.actions.length > 1 ? "Undo the changes" : "Undo the change";
  return r.actions.some((a) => a.t === "restore_setting") ? "Put the setting back" : "Give the shop more room";
}

function Repair({ view, beat }: SceneProps) {
  const r = view.repair;
  const copies = r ? view.runs.filter((x) => x.spec.arm === "repair" && x.spec.id.startsWith(`repair:${r.id}:`)) : [];
  const shown = copies.map((c, i) => (beat > i + 1 ? c.result : null));
  const done = beat > copies.length + 1;
  return (
    <Stage
      top={
        <span className="mb-5 flex flex-col items-center gap-2">
          <Orb icon={Wrench} busy={!done} />
          <span className="text-ink-2">The Fixer</span>
        </span>
      }
      title={beat === 0 || !r ? "Choosing a repair" : done ? "The repair works on a copy" : repairName(r)}
      line={r && beat >= 1 ? <Explained text={r.title} /> : undefined}
    >
      {r && beat >= 1 && (
        <div className="mx-auto grid max-w-[900px] items-start gap-4 text-left lg:grid-cols-2">
          <div className="arrive min-w-0 space-y-2">
            {r.actions.slice(0, 2).map((a, i) => (
              <Diff key={i} text={actionDiff(a, view)} label={actionText(a, view.facts.changes)} />
            ))}
          </div>
          <div className="space-y-2.5">
            {copies.map(
              (c, i) =>
                beat >= i + 2 && (
                  <div key={c.spec.id} className="arrive grid grid-cols-[1fr_96px] items-center gap-4 rounded-xl border bg-panel p-3">
                    <Single run={shown[i] ?? null} view={view} tall={false} />
                    <Result runs={[shown[i] ?? null]} after={1.2} />
                  </div>
                ),
            )}
          </div>
        </div>
      )}
    </Stage>
  );
}

function Approve({ view }: SceneProps) {
  const { approve, decline, engine } = useFaultline();
  const r = view.repair!;
  if (view.approval === "waiting")
    return (
      <Stage top={<span className="mb-5"><Orb icon={HandHelping} busy size={128} tone="ember" /></span>} title="Your call" line={<Explained text={r.title} />}>
        <p className="mx-auto mb-7 max-w-[52ch] text-base text-ink-2">{view.approvalReason}</p>
        <div className="flex justify-center">
          <DecisionButtons large onApprove={() => approve(view.id)} onDecline={() => decline(view.id)} disabled={engine === "stopped"} />
        </div>
      </Stage>
    );
  const no = view.approval === "declined";
  return (
    <Stage top={<span className="mb-5"><Orb icon={no ? X : ShieldCheck} busy={false} size={128} tone={no ? "ink" : "ok"} /></span>} title={no ? "Declined" : view.approval === "approved" ? "Approved" : "Safe to go by itself"} line={no ? "The live shop was not changed." : r.gradual ? "A few shoppers get it before anyone else." : "It goes to everyone at once, and the shop is watched."}>
      {!no && (
        <ul className="mx-auto flex max-w-[640px] flex-wrap justify-center gap-2.5">
          {["Cause proven", "Works on a copy", r.gradual ? "Easy to undo" : "You approved it"].map((x, i) => (
            <li key={x} className="arrive flex h-10 items-center gap-2 rounded-full border border-line-strong bg-panel px-4 text-base" style={wait(0.5 + i * 0.6)}>
              <Check size={15} strokeWidth={2.6} aria-hidden className="text-ok" /> {x}
            </li>
          ))}
        </ul>
      )}
    </Stage>
  );
}

// ---------------------------------------------------------------- 7. rollout

function Rollout({ view, scene, beat }: SceneProps) {
  const steps = view.rollout.slice(0, beat);
  const now = steps.at(-1);
  const all = scene.beats.length - 2;
  const route = view.facts.fingerprint.route;
  const slow = view.facts.fingerprint.kind === "slow";
  const read = (h: (typeof view.rollout)[number]["canary"]) => {
    const r = h?.routes.find((x) => x.route === route);
    return r ? (slow ? speed(r.p95) : `${pct(r.errorRate)} failing`) : null;
  };
  const healed = now?.percent === 100 && now.ok;
  const next = !now ? (all === 1 ? 100 : 10) : now.percent === 10 ? 50 : 100;
  return (
    <Stage title={healed ? "The shop is healthy" : now && !now.ok ? "It did not help, so it was undone" : now ? `${now.percent}% of shoppers, all good` : "Fixing the live shop"} line={healed ? `${ROUTE_LABEL[route]}: ${read(now.canary)}.` : now && !now.ok ? now.note : `Now watching ${next}% of shoppers.`}>
      <div className="mx-auto max-w-[620px]">
        <Crowd percent={now?.percent ?? 0} ok={now?.ok ?? true} />
        <dl className="mt-7 grid min-h-[58px] grid-cols-2 gap-3 text-left">
          {now && !healed && (
            <>
              <Reading name="With the repair" value={read(now.canary)} ok={!now.canary?.failing} />
              <Reading name="Everyone else" value={read(now.stable)} ok={!now.stable?.failing} />
            </>
          )}
        </dl>
      </div>
    </Stage>
  );
}

function Reading({ name, value, ok }: { name: string; value: string | null; ok: boolean }) {
  if (!value) return null;
  return (
    <div key={value} className="arrive rounded-xl border bg-panel px-4 py-3">
      <dt className="text-ink-2">{name}</dt>
      <dd className={cx("text-lg font-medium", ok ? "text-ok" : "text-fail")}>{value}</dd>
    </div>
  );
}

const SCENES: Record<Scene["kind"], (p: SceneProps) => ReactNode> = { alarm: Alarm, shield: Shield, memory: Memory, agent: Agent, theories: Theories, rebuild: Rebuild, test: Test, skeptic: Skeptic, proof: Proof, repair: Repair, approve: Approve, rollout: Rollout };

export function SceneView(p: SceneProps) {
  const S = SCENES[p.scene.kind];
  return <S {...p} />;
}

/** One line for the report and for screen readers. */
export function sceneTitle(view: IncidentView, scene: Scene): string {
  const t = view.theories.find((x) => x.id === scene.theoryId);
  const names = t ? suspectTitle(view.facts.changes, t.suspects) : "";
  switch (scene.kind) {
    case "alarm":
      return "The alarm went off";
    case "shield":
      return "A customer's orders were blocked";
    case "memory":
      return `Remembered ${view.memoryMatch?.incidentId}`;
    case "agent":
      return AGENT_INFO[scene.agent!].name;
    case "theories":
      return scene.round === 1 ? "The Lead named suspects" : scene.round === 2 ? "The Lead thought again" : "Code tried every combination";
    case "rebuild":
      return "The outage was rebuilt in copies";
    case "test":
      return `Tested: ${names}`;
    case "skeptic":
      return "The Skeptic tried to break it";
    case "proof":
      return `Proven: ${names}`;
    case "repair":
      return "A repair was tried on copies";
    case "approve":
      return view.approval === "declined" ? "The repair was declined" : view.approval === "approved" ? "A person approved it" : "Safe enough to go by itself";
    case "rollout":
      return "The repair went live";
  }
}
