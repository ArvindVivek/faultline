"use client";

import { Check, ChevronRight, FlaskConical, Play, Timer, UserCheck, UserX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { IncidentView } from "@/core/types";
import { clock, day, duration, NODE_LABEL, pct, plural, provenTheory, ROUTE_LABEL, speed, symptom, timeToCause, withNames } from "@/lib/format";
import { STORY_STEPS, toScenes } from "@/lib/story";
import { storyStore } from "@/lib/story-store";
import { Explained } from "../explained";
import { SampleTag } from "../sample-tag";
import { brokeAt, RunTrace } from "../charts";
import { ChangeIcon, Crowd, Stamp } from "../story/parts";
import { sceneTitle } from "../story/scenes";
import { Button, cx, Diff } from "../ui";
import { Recheck } from "./check";
import { ExperimentGrid, traceMax } from "./experiment-grid";
import { BlockedRows, Investigators } from "./investigators";
import { Journal } from "./journal";
import { RepairSection, Rollout } from "./repair";
import { Skeptic } from "./skeptic";
import { Timeline } from "./timeline";

/** What a person needs after an outage: what broke, why, what fixed it, and proof one click away. */
export function Report({ view }: { view: IncidentView }) {
  const { facts } = view;
  const proven = provenTheory(view);
  const cause = proven ? facts.changes.filter((c) => proven.suspects.includes(c.id)) : [];
  const cleared = facts.changes.filter((c) => !cause.includes(c));
  const fixed = view.outcome === "resolved";
  const healed = view.runs.find((r) => r.spec.arm === "repair" && r.spec.id.startsWith(`repair:${view.repair?.id}:`))?.result;
  const failing = view.runs.find((r) => r.spec.arm === "untouched")?.result;
  const chart = healed ?? failing;
  const broke = chart ? brokeAt(chart, facts.fingerprint.kind, traceMax(view)) : null;
  const took = timeToCause(view);
  const replay = (scene = 0) => {
    storyStore.start(view.id, false);
    if (scene > 0) storyStore.goTo(view, scene);
  };
  const last = view.rollout.at(-1);
  const after = last?.canary?.routes.find((r) => r.route === facts.fingerprint.route);

  return (
    <article className="mx-auto w-full max-w-[1080px] px-4 pb-20 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 pt-8">
        <p className="flex flex-wrap items-center gap-2.5 text-ink-2">
          <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-medium", fixed ? "bg-ok-soft text-ok" : "bg-wait-soft text-wait")}>
            {fixed ? <Check size={14} strokeWidth={2.8} aria-hidden /> : <UserX size={14} aria-hidden />}
            {fixed ? "Resolved" : "Needs a person"}
          </span>
          {day(facts.openedAtWall)}, {clock(facts.openedAtWall).slice(0, 5)}
          <SampleTag id={view.id} />
        </p>
        <span className="flex gap-2">
          <Button size="lg" onClick={() => replay()}>
            <Play size={14} aria-hidden /> Replay
          </Button>
        </span>
      </header>

      <h1 className="arrive mt-6 max-w-[20ch] font-display text-[36px] leading-[1.04] font-semibold tracking-[-0.03em] sm:text-[56px]">{facts.title}</h1>
      <p className="arrive mt-3 text-lg text-ink-2" style={{ animationDelay: "120ms" }}>
        {symptom(facts.fingerprint)}.
      </p>

      {chart && (
        <figure className="arrive mt-8 rounded-2xl border bg-panel p-5 sm:p-7" style={{ animationDelay: "240ms" }}>
          <div className="reveal h-32 sm:h-44">
            <RunTrace run={chart} kind={facts.fingerprint.kind} max={traceMax(view)} className="size-full" />
          </div>
          <figcaption className="mt-3">
            <span className="relative block h-6">
              {broke !== null && (
                <span className={cx("absolute text-fail", broke > 18 && "-translate-x-full")} style={{ left: `${broke}%` }}>
                  Broke
                </span>
              )}
              {healed && <span className="absolute left-[40%] text-ok">{fixed ? "Repaired" : "Repair tested"}</span>}
            </span>
            <span className="text-ink-3">{healed ? "Measured on a copy of the shop" : "A copy of the shop, still failing"}</span>
          </figcaption>
        </figure>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Fact icon={Timer} name="Time to proof" value={took === null ? "Not proven" : duration(took)} />
        <Fact icon={FlaskConical} name="Experiments run" value={String(view.runs.filter((r) => r.result).length)} />
        <Fact icon={UserCheck} name="Innocent changes cleared" value={proven ? `${cleared.length} of ${facts.changes.length}` : "0"} />
        <Fact icon={Check} name={after ? `${ROUTE_LABEL[facts.fingerprint.route]} now` : "Live shop"} value={after ? (facts.fingerprint.kind === "slow" ? speed(after.p95) : `${pct(after.errorRate)} failing`) : "Not changed"} />
      </dl>

      <Block label="Cause" title={cause.length === 0 ? "No cause was proven" : cause.length === 1 ? "The cause" : "Two causes, together"}>
        {cause.length === 0 && <p className="max-w-[60ch] text-lg text-ink-2"><Explained text={view.summary ?? ""} /></p>}
        {proven && <p className="mb-5 max-w-[60ch] text-lg text-ink-2">{withNames(proven.claim, facts.changes)}</p>}
        <div className={cx("grid gap-3", cause.length > 1 && "lg:grid-cols-2")}>
          {cause.map((c) => (
            <div key={c.id} className="min-w-0 rounded-2xl border border-ember/40 bg-panel p-5">
              <div className="mb-4 flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-ember/15 text-ember">
                  <ChangeIcon change={c} size={21} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-medium"><Explained text={c.title} /></span>
                  <span className="text-ink-2">{NODE_LABEL[c.service]}</span>
                </span>
                <Stamp tone="ember">Proven</Stamp>
              </div>
              {c.diff && <Diff text={c.diff} />}
            </div>
          ))}
        </div>
        {proven && cleared.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {cleared.map((c) => (
              <li key={c.id} className="flex min-h-9 items-center gap-2 rounded-full border bg-panel px-3.5 py-1.5 text-ink-2">
                <ChangeIcon change={c} size={14} /> {c.title} <span className="text-ink-3">not to blame</span>
              </li>
            ))}
          </ul>
        )}
      </Block>

      {view.repair && (
        <Block title={fixed ? "The fix" : "The repair on offer"}>
          <div className="grid items-center gap-6 rounded-2xl border bg-panel p-5 sm:p-7 lg:grid-cols-2 lg:gap-10">
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight font-semibold tracking-tight"><Explained text={view.repair.title} /></p>
              <p className="mt-2 text-base text-ink-2">
                {view.approval === "declined" ? "A person declined it, so the live shop was not changed." : view.rolledBack ? "It did not help the live shop, so it was undone." : view.repair.gradual ? "It went to 10% of shoppers, then half, then everyone." : "A person approved it, and it went to everyone at once."}
              </p>
            </div>
            <Crowd percent={fixed ? 100 : 0} />
          </div>
        </Block>
      )}

      <Block title="Step by step">
        <Steps view={view} onPick={replay} />
      </Block>

      <Block title="All the evidence">
        <div className="overflow-hidden rounded-2xl border bg-panel">
          <Drawer title="When things changed"><Timeline view={view} /></Drawer>
          <Drawer title="What the agents said"><Investigators view={view} /><BlockedRows view={view} /></Drawer>
          <Drawer title="Every experiment">{view.theories.length > 0 && <ExperimentGrid view={view} />}</Drawer>
          <Drawer title="The Skeptic's tests"><Skeptic view={view} /></Drawer>
          <Drawer title="Repair and rollout"><RepairSection view={view} /><div className="mt-5"><Rollout view={view} running={false} /></div></Drawer>
          <Drawer title={`The journal, ${plural(view.rows.length, "step")}`}>
            <div className="-mx-4 sm:-mx-6"><Journal view={view} /></div>
          </Drawer>
          {view.theories.some((t) => t.verdict) && (
            <Drawer title="Check it yourself"><Recheck view={view} /></Drawer>
          )}
        </div>
      </Block>
      <p className="mt-10 flex justify-center">
        <Link href="/app/incidents" className="tap inline-flex items-center gap-1 text-ink-2 hover:text-ink">
          All incidents <ChevronRight size={14} aria-hidden />
        </Link>
      </p>
    </article>
  );
}

function Fact({ icon: Icon, name, value }: { icon: LucideIcon; name: string; value: string }) {
  return (
    <div className="flex flex-col-reverse justify-end rounded-2xl border bg-panel p-4 sm:p-5">
      <dd className="mt-3 font-display text-2xl font-semibold tracking-tight">{value}</dd>
      <dt className="flex items-center gap-2 text-ink-2">
        <Icon size={15} aria-hidden className="text-ink-3" /> {name}
      </dt>
    </div>
  );
}

function Block({ title, label = title, children }: { title: string; label?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="mt-14">
      <h2 className="mb-4 font-display text-2xl tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Steps({ view, onPick }: { view: IncidentView; onPick: (scene: number) => void }) {
  const scenes = toScenes(view);
  return (
    <ol>
      {scenes.map((s, i) => (
        <li key={s.id} className="relative">
          {i < scenes.length - 1 && <span aria-hidden className="absolute top-6 bottom-[-24px] left-[7px] w-px bg-line-strong" />}
          <button type="button" onClick={() => onPick(i)} className="group flex min-h-12 w-full items-center gap-5 rounded-lg text-left">
            <span aria-hidden className={cx("relative size-[15px] shrink-0 rounded-full border-[3px] border-canvas", s.kind === "proof" ? "bg-ember" : s.kind === "alarm" ? "bg-fail" : s.kind === "rollout" && view.outcome === "resolved" ? "bg-ok" : "bg-ink-3")} />
            <span className={cx("min-w-0 flex-1 py-2 text-base", s.kind === "proof" ? "font-medium" : "text-ink-2 group-hover:text-ink")}>{sceneTitle(view, s)}</span>
            <span className="text-ink-3 max-sm:hidden">{STORY_STEPS.find((x) => x.id === s.step)!.label}</span>
            <Play size={14} aria-hidden className="shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
          </button>
        </li>
      ))}
    </ol>
  );
}

function Drawer({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/drawer border-b last:border-b-0">
      <summary className="flex min-h-14 list-none items-center justify-between px-5 text-base font-medium hover:bg-raised">
        {title}
        <ChevronRight size={16} aria-hidden className="text-ink-3 transition-transform duration-200 group-open/drawer:rotate-90" />
      </summary>
      <div className="px-4 pt-1 pb-6 sm:px-5">{children}</div>
    </details>
  );
}
