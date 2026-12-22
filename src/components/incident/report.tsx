"use client";

import { Check, Play, UserX } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { IncidentView } from "@/core/types";
import { readDiff } from "@/lib/evidence";
import { changeKind, clock, day, NODE_LABEL, pct, plural, provenTheory, ROUTE_LABEL, sameSet, speed, symptom, withNames } from "@/lib/format";
import { attemptsOf, toScenes } from "@/lib/story";
import { storyStore } from "@/lib/story-store";
import { brokeAt, RunTrace } from "../charts";
import { CodeDiff, Panel } from "../evidence/evidence";
import { Explained } from "../explained";
import { SampleTag } from "../sample-tag";
import { Button, cx, Tag } from "../ui";
import { Recheck } from "./check";
import { ExperimentGrid, traceMax } from "./experiment-grid";
import { Journal } from "./journal";
import { Properties } from "./properties";
import { Rollout } from "./repair";
import { Skeptic } from "./skeptic";
import { StepList } from "./step-list";
import { ChangeIcon, FixRequest, measured, proofChecks } from "./steps";
import { Timeline } from "./timeline";

type Tab = "overview" | "steps" | "fix" | "tests" | "record";

/** What a person needs after an outage: what broke, why, what fixed it, and the proof one tab away. */
export function Report({ view }: { view: IncidentView }) {
  const [tab, setTab] = useState<Tab>("overview");
  const { facts } = view;
  const scenes = toScenes(view);
  const fixed = view.outcome === "resolved";
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "steps", label: "Investigation", count: scenes.length },
    ...(view.repair ? [{ id: "fix" as const, label: "Pull request" }] : []),
    { id: "tests", label: "Experiments", count: view.runs.filter((r) => r.result).length },
    { id: "record", label: "Journal", count: view.rows.length },
  ];
  return (
    <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
      <article className="min-w-0 lg:border-r">
        <header className="px-4 pt-6 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-2">
            <span className="num">{view.id}</span>
            <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-medium", fixed ? "bg-ok-soft text-ok" : "bg-wait-soft text-wait")}>
              {fixed ? <Check size={13} strokeWidth={2.6} aria-hidden /> : <UserX size={13} aria-hidden />}
              {fixed ? "Resolved" : "Needs a person"}
            </span>
            <span>{day(facts.openedAtWall)}, {clock(facts.openedAtWall).slice(0, 5)}</span>
            <SampleTag id={view.id} />
            <Button className="ml-auto" onClick={() => storyStore.start(view.id, false)}>
              <Play size={13} aria-hidden /> Replay
            </Button>
          </div>
          <h1 className="mt-3 text-2xl tracking-[-0.02em]">{facts.title}</h1>
          <p className="mt-1 text-base text-ink-2">{symptom(facts.fingerprint)}</p>
        </header>
        <div role="tablist" aria-label="Incident" className="sticky top-12 z-10 mt-5 flex flex-wrap border-b sm:gap-x-1 bg-canvas px-2 sm:px-4">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="incident-tab" onClick={() => setTab(t.id)} className={cx("-mb-px flex h-10 items-center gap-1.5 border-b-2 px-1.5 text-xs sm:px-2 sm:text-sm transition-colors duration-(--fast)", tab === t.id ? "border-ink font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
              {t.label}
              {t.count !== undefined && <span className="num text-2xs text-ink-3 max-sm:hidden">{t.count}</span>}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="incident-tab" aria-labelledby={`tab-${tab}`} className={cx("mx-auto px-4 pt-6 pb-20 sm:px-6", tab !== "tests" && "max-w-[900px]")}>
          {tab === "overview" && <Overview view={view} />}
          {tab === "steps" && <StepList view={view} scenes={scenes} at={null} beat={0} />}
          {tab === "fix" && view.repair && <Fix view={view} />}
          {tab === "tests" && <Tests view={view} />}
          {tab === "record" && (
            <div className="overflow-hidden rounded-lg border border-line-strong bg-panel"><Journal view={view} /></div>
          )}
        </div>
      </article>
      <Properties view={view} />
    </div>
  );
}

function Block({ title, label = title, children }: { title: string; label?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="mb-9">
      <h2 className="mb-3 text-base">{title}</h2>
      {children}
    </section>
  );
}

function Overview({ view }: { view: IncidentView }) {
  const { facts } = view;
  const f = facts.fingerprint;
  const proven = provenTheory(view);
  const cause = proven ? facts.changes.filter((c) => proven.suspects.includes(c.id)) : [];
  const cleared = facts.changes.filter((c) => !cause.includes(c));
  const fixed = view.outcome === "resolved";
  const healed = view.runs.find((r) => r.spec.arm === "repair" && r.spec.id.startsWith(`repair:${view.repair?.id}:`))?.result;
  const chart = healed ?? view.runs.find((r) => r.spec.arm === "untouched")?.result;
  const broke = chart ? brokeAt(chart, f.kind, traceMax(view)) : null;
  const after = view.rollout.at(-1)?.canary?.routes.find((r) => r.route === f.route);
  const slow = f.kind === "slow";
  return (
    <>
      <Block label="Cause" title={cause.length === 0 ? "No cause was proven" : cause.length === 1 ? "Root cause" : "Root cause: two changes together"}>
        {proven ? <Measured view={view} suspects={proven.suspects} /> : <p className="mb-4 max-w-[70ch] text-base text-ink-2"><Explained text={view.summary ?? ""} /></p>}
        <div className="space-y-3">
          {cause.map((c) => (
            <div key={c.id}>
              <div className="mb-2 flex items-center gap-2.5 text-sm">
                <span className="text-ink-3"><ChangeIcon change={c} /></span>
                <span className="min-w-0 flex-1"><span className="font-medium"><Explained text={c.title} /></span> <span className="text-ink-3">{NODE_LABEL[c.service]}, {changeKind(c.op).toLowerCase()}</span></span>
                <Tag solid>Proven</Tag>
              </div>
              {c.origin === "ours" ? <CodeDiff change={readDiff(c.diff)} /> : <p className="rounded-lg border border-line-strong bg-panel px-3.5 py-2.5 text-sm text-ink-2">{c.diff}</p>}
            </div>
          ))}
        </div>
        {proven && <p className="mt-3 max-w-[76ch] text-sm text-ink-2"><span className="text-ink-3">Theory before testing:</span> {withNames(proven.claim, facts.changes)}</p>}
      </Block>

      {proven && (
        <Block title="Why it is proven">
          <Panel title="Checked by code, not by a model" meta="core/verdict.ts">
            <ul className="divide-y">
              {proofChecks(view, proven).map((c, i) => (
                <li key={i} className="flex min-h-9 items-center gap-3 px-3.5 py-1.5 text-sm">
                  <Check size={14} strokeWidth={2.6} aria-hidden className="shrink-0 text-ink-2" />
                  <span className="min-w-0 flex-1">{c.name}</span>
                  <span className="num shrink-0 text-xs text-ink-3">{c.detail}</span>
                </li>
              ))}
            </ul>
          </Panel>
          {cleared.length > 0 && <p className="mt-3 text-sm text-ink-2">Not to blame: {cleared.map((c) => c.title).join("; ")}.</p>}
        </Block>
      )}

      <Block title={fixed ? "Resolution" : "Current state"}>
        <p className="mb-4 max-w-[70ch] text-base text-ink-2">
          {view.repair && <><span className="text-ink"><Explained text={view.repair.title} />.</span> </>}
          {view.approval === "declined" ? "A person declined it, so the live shop was not changed." : view.rolledBack ? "It did not help the live shop, so it was undone." : !view.repair ? "Nothing was changed in the live shop." : view.repair.gradual ? "It went to 10% of traffic, then 50%, then everyone." : "A person approved it, and it went to everyone at once."}
          {fixed && after && ` ${ROUTE_LABEL[f.route]} now: ${slow ? speed(after.p95) : `${pct(after.errorRate)} failing`}.`}
        </p>
        {chart && (
          <Panel title={slow ? "Slowest 5% of requests" : "Failing requests"} meta={healed ? "measured on a repaired copy" : "measured on a copy"}>
            <div className="px-3.5 pt-4 pb-2">
              <div className="h-24"><RunTrace run={chart} kind={f.kind} max={traceMax(view)} className="size-full" /></div>
              <span className="relative mt-1.5 block h-5 text-xs">
                {broke !== null && <span className={cx("absolute text-fail", broke > 18 && "-translate-x-full")} style={{ left: `${broke}%` }}>Broke</span>}
                {healed && <span className="absolute left-[40%] text-ok">{fixed ? "Fix applied" : "Fix tested"}</span>}
              </span>
            </div>
          </Panel>
        )}
      </Block>

      <Block title="What happened when">
        <Timeline view={view} />
      </Block>
    </>
  );
}

/** What the copies did with none, one or all of the suspects in them. Only measurements, no guess. */
function Measured({ view, suspects }: { view: IncidentView; suspects: string[] }) {
  const did = (arm: "fixed" | "isolation", ids: string[]) => view.runs.flatMap((r) => (r.result && r.spec.arm === arm && sameSet(r.spec.suspects, ids) ? [r.result] : []));
  const title = (id: string) => view.facts.changes.find((c) => c.id === id)?.title ?? id;
  const rows = [
    { name: suspects.length > 1 ? "Without both changes" : "Without this change", runs: did("fixed", suspects) },
    ...(suspects.length > 1 ? suspects.map((id) => ({ name: `Only: ${title(id)}`, runs: did("isolation", [id]) })) : []),
    { name: suspects.length > 1 ? "Only these two" : "Only this change", runs: did("isolation", suspects) },
  ].filter((r) => r.runs.length > 0);
  return (
    <Panel title="What the copies did" meta="worst of three copies" className="mb-4">
      <ul className="divide-y">
        {rows.map((r) => {
          const bad = r.runs.filter((x) => x.failed).sort((a, b) => (b.fingerprint?.errorRate ?? 0) - (a.fingerprint?.errorRate ?? 0) || (b.fingerprint?.p95 ?? 0) - (a.fingerprint?.p95 ?? 0));
          return (
            <li key={r.name} className="flex min-h-9 items-center gap-3 px-3.5 py-1.5 text-sm">
              <span className="min-w-0 flex-1"><Explained text={r.name} /></span>
              <span className={cx("num shrink-0 text-xs", bad[0] ? "text-fail" : "text-ok")}>{bad[0] ? measured(bad[0]) : "healthy"}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Fix({ view }: { view: IncidentView }) {
  const state = view.outcome === "resolved" ? "merged" : view.approval === "declined" || view.rolledBack ? "closed" : "open";
  const rejected = attemptsOf(view).filter((t) => t.repair.id !== view.repair!.id);
  return (
    <div className="space-y-8">
      <FixRequest view={view} repair={view.repair!} tests={99} state={state} />
      {rejected.map((t) => (
        <section key={t.repair.id} aria-label="Rejected fix">
          <h2 className="mb-1 text-base">Tried first and rejected</h2>
          <p className="mb-3 text-sm text-ink-2">{t.test?.note}</p>
          <FixRequest view={view} repair={t.repair} tests={99} state="closed" />
        </section>
      ))}
      <section aria-label="Rollout">
        <h2 className="mb-3 text-base">Rollout to the live shop</h2>
        <Rollout view={view} running={false} />
      </section>
    </div>
  );
}

function Tests({ view }: { view: IncidentView }) {
  if (view.theories.length === 0) return <p className="text-sm text-ink-2">No experiments were run.</p>;
  return (
    <div className="space-y-9">
      <p className="max-w-[68ch] text-sm text-ink-2">{plural(view.runs.filter((r) => r.result).length, "copy", "copies")} of the shop, each with its own Postgres, got the same recorded requests. Open any cell for the full run.</p>
      <ExperimentGrid view={view} />
      <section aria-label="Extra tests">
        <h2 className="mb-3 text-base">Extra tests by the Skeptic</h2>
        <Skeptic view={view} />
      </section>
      {view.theories.some((t) => t.verdict) && (
        <section aria-label="Check it yourself">
          <h2 className="mb-3 text-base">Check it yourself</h2>
          <Recheck view={view} />
        </section>
      )}
    </div>
  );
}
