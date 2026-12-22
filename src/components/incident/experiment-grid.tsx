"use client";

import { Check, CircleHelp, RefreshCw, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ArmKind, IncidentView, RunResult, TheoryView, Verdict } from "@/core/types";
import { ARM_INFO, armOutcome, changeTitle, GRID_ARMS, runsFor, suspectTitle, type ArmOutcome, type RunSlot } from "@/lib/format";
import { RunTrace } from "../charts";
import { Explained } from "../explained";
import { cx, Id, StatusIcon, Tag, type Status } from "../ui";
import { SourceTag } from "./investigators";
import { RunDialog, type RunPick } from "./run-dialog";

type Arm = (typeof GRID_ARMS)[number];
const SHARED: Record<Arm, boolean> = { untouched: true, fixed: false, putback: false, unrelated: true, isolation: false };

const WORDS: Record<ArmOutcome, { text: string; status: Status; color: string }> = {
  empty: { text: "Waiting", status: "idle", color: "text-ink-3" },
  running: { text: "Running", status: "running", color: "text-ink-2" },
  fail: { text: "Fails", status: "fail", color: "text-fail" },
  healthy: { text: "Healthy", status: "ok", color: "text-ok" },
  mixed: { text: "Mixed", status: "wait", color: "text-wait" },
};

const expectText = (arm: Arm) => `Expect: ${ARM_INFO[arm].expect === "fail" ? "fails" : "healthy"}`;

/** The top of every small chart in one incident, so heights can be compared between cells. */
export function traceMax(view: IncidentView, kind = view.facts.fingerprint.kind): number {
  const slow = kind === "slow";
  const values = view.runs.flatMap((r) => (r.result ? r.result.series.map((s) => (slow ? s.p95 : s.errorRate)) : []));
  return Math.max(slow ? 1300 : 0.35, ...values);
}

/** One copy as a line. A copy that failed another way than the live shop is drawn by what failed in it. */
export function CopyTrace({ run, view, className }: { run: RunResult; view: IncidentView; className?: string }) {
  const kind = run.fingerprint?.kind ?? view.facts.fingerprint.kind;
  return <RunTrace run={run} kind={kind} max={traceMax(view, kind)} className={className} />;
}

/** Did the shop do what the theory said it would? Null while that is not known. */
export function asPredicted(arm: ArmKind, runs: RunSlot[]): boolean | null {
  const outcome = armOutcome(runs);
  if (outcome === "empty" || outcome === "running") return null;
  if (outcome === "mixed") return false;
  // "Fails again" means nothing if the copy was never healthy in between.
  if (arm === "putback" && runs.some((r) => r.result?.midFailed)) return false;
  return ARM_INFO[arm].expect === (outcome === "fail" ? "fail" : "healthy");
}

export function VerdictStamp({ verdict }: { verdict: Verdict }) {
  const look = {
    proven: { text: "Proven", icon: Check, className: "border-ink bg-ink text-canvas" },
    ruled_out: { text: "Ruled out", icon: X, className: "border-line-strong text-ink-2" },
    not_proven: { text: "Not proven", icon: CircleHelp, className: "border-dashed border-ink-3 text-ink-2" },
  }[verdict.status];
  return (
    <span className={cx("stamp inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-xs font-semibold", look.className)}>
      <look.icon size={13} strokeWidth={2.6} aria-hidden />
      {look.text}
    </span>
  );
}

function Traces({ runs, view }: { runs: RunSlot[]; view: IncidentView }) {
  const slots: (RunSlot | null)[] = runs.length ? runs : [null, null, null];
  return (
    <span className="mt-2 block space-y-1.5">
      {slots.map((r, i) => (
        <span key={r?.spec.id ?? i} className={cx("block h-[17px]", r && !r.result && "working")}>
          {r?.result ? <CopyTrace run={r.result} view={view} className="enter h-full w-full" /> : <span className="block h-full border-b border-dashed border-line-strong" />}
        </span>
      ))}
    </span>
  );
}

interface CellProps {
  arm: Arm;
  theory: TheoryView;
  view: IncidentView;
  paused: boolean;
  onPick: (p: RunPick) => void;
  row?: string;
  col?: number;
  className?: string;
}

function skippedCell(arm: Arm, theory: TheoryView, runs: RunSlot[], view: IncidentView): boolean {
  if (runs.length > 0) return false;
  return SHARED[arm] ? view.theories.every((t) => t.verdict) : theory.verdict !== null;
}

function Match({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="flex items-center gap-1 text-2xs text-ink-3">
      <Check size={11} strokeWidth={2.6} aria-hidden /> expected
    </span>
  ) : (
    <span className="flex items-center gap-1 text-2xs font-semibold text-ink">
      <X size={11} strokeWidth={3} aria-hidden /> unexpected
    </span>
  );
}

function Cell({ arm, theory, view, paused, onPick, row, col, className }: CellProps) {
  const runs = runsFor(view, theory, arm);
  const outcome = armOutcome(runs);
  const skipped = skippedCell(arm, theory, runs, view);
  const match = asPredicted(arm, runs);
  const word = WORDS[outcome];
  const neverHealthy = arm === "putback" && outcome === "fail" && match === false;
  const style = { gridRow: row, gridColumn: col };
  if (skipped)
    return (
      <div style={style} className={cx("border-b border-l p-2.5 text-xs text-ink-3", className)} title="An earlier copy already settled this theory.">
        Not needed
      </div>
    );
  const text = outcome === "running" && paused ? "Paused" : neverHealthy ? "No change" : word.text;
  return (
    <button
      type="button"
      style={style}
      disabled={runs.length === 0}
      onClick={() => onPick({ arm, theory: SHARED[arm] ? null : theory, ids: runs.map((r) => r.spec.id) })}
      aria-label={`${ARM_INFO[arm].name}${SHARED[arm] ? "" : `, ${theory.id}`}: ${text}. Show details`}
      className={cx("flex flex-col items-stretch border-b border-l px-2 py-2.5 text-left lg:px-2.5 xl:px-2 2xl:px-2.5 transition-colors duration-(--fast) enabled:hover:bg-hover focus-visible:-outline-offset-2", !SHARED[arm] && theory.verdict?.status === "proven" && "bg-raised", className)}
    >
      <span className={cx("flex items-center gap-1 text-xs font-semibold whitespace-nowrap", word.color)}>
        <StatusIcon status={outcome === "running" && paused ? "idle" : word.status} size={12} />
        {text}
      </span>
      <Traces runs={runs} view={view} />
      <span className="mt-2 block h-4">{match !== null && <Match ok={match} />}</span>
      {SHARED[arm] && <span className="mt-1.5 block text-2xs text-ink-3">Same for every theory</span>}
    </button>
  );
}

const FROM: Partial<Record<TheoryView["from"], string>> = { memory: "From memory", combination: "Found by code", lead_revised: "Second look" };

function TheoryHead({ theory, view }: { theory: TheoryView; view: IncidentView }) {
  const out = theory.verdict?.status === "ruled_out";
  return (
    <>
      <p className={cx("font-medium break-words", out && "text-ink-2")}>
        {suspectTitle(view.facts.changes, theory.suspects)}
      </p>
      <p className="mt-1.5 text-xs text-ink-2"><span className="text-ink-3">Theory before testing:</span> <Explained text={theory.claim} /></p>
      <ul className="mt-1.5 space-y-0.5">
        {theory.suspects.map((s) => (
          <li key={s} className="flex gap-1.5 text-xs text-ink-3">
            <Id className="text-ink-2">{s}</Id>
            <span className="min-w-0 break-words">
              <Explained text={changeTitle(view.facts.changes, s)} />
            </span>
          </li>
        ))}
      </ul>
      {theory.from === "rules" && <p className="mt-2 text-2xs text-ink-3">No AI available, newest change first</p>}
      {FROM[theory.from] && <Tag className="mt-2">{FROM[theory.from]}</Tag>}
    </>
  );
}

function VerdictCell({ theory, paused, started }: { theory: TheoryView; paused: boolean; started: boolean }) {
  if (theory.verdict)
    return (
      <>
        <VerdictStamp verdict={theory.verdict} />
        <p className="mt-2 text-xs break-words text-ink-2">
          <Explained text={theory.verdict.reason} />
        </p>
      </>
    );
  return <p className="text-xs text-ink-3">{!started ? "Waiting" : paused ? "Paused" : "Testing"}</p>;
}

/** The moment the first answer failed and the Lead learned from it. */
function SecondLook({ view }: { view: IncidentView }) {
  const agent = view.agents.lead_revised;
  const answer = agent?.answer;
  const title = answer?.source === "rules" ? "No first theory held, so code takes over" : answer || !agent ? "The Lead saw these results and thought again" : "The Lead is reading these results and thinking again";
  return (
    <div data-second-look className="enter flex items-start gap-3 bg-raised px-3 py-3.5 max-md:px-3.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
        {answer || !agent ? <RefreshCw size={14} strokeWidth={2.2} aria-hidden /> : <StatusIcon status="running" size={14} />}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="mt-0.5 max-w-[78ch] text-ink-2">{answer ? <Explained text={answer.summary} /> : "None of the first theories held, so it gets one more try."}</p>
        </div>
        {answer && <SourceTag source={answer.source} />}
      </div>
    </div>
  );
}

export function ExperimentGrid({ view, paused = false }: { view: IncidentView; paused?: boolean }) {
  const [pick, setPick] = useState<RunPick | null>(null);
  const max = traceMax(view);
  const n = view.theories.length;
  const first = view.theories[0];
  if (!first) return null;
  // Later rounds sit under a line of their own, which says why there was another round.
  const again = view.agents.lead_revised !== undefined || view.theories.some((t) => t.from === "lead_revised");
  const later = view.theories.findIndex((t) => t.round >= 2);
  const cut = again && later > 0 ? later : n;
  const gridRow = (i: number) => i + 2 + (i >= cut ? 1 : 0);
  const started = (t: TheoryView) => GRID_ARMS.some((a) => !SHARED[a] && runsFor(view, t, a).length > 0);

  return (
    <>
      <Legend />
      {/* Wide screens: one row per theory, one column per copy. */}
      <div className="mt-3 hidden overflow-hidden rounded-md border bg-panel md:block">
        <div className="-mb-px grid grid-cols-[minmax(128px,1.35fr)_repeat(5,minmax(78px,1fr))_minmax(120px,1.2fr)]">
          <div className="border-b px-3 py-2.5 text-xs font-medium text-ink-2" style={{ gridRow: 1, gridColumn: 1 }}>
            Theory
          </div>
          {GRID_ARMS.map((arm, i) => (
            <div key={arm} className="border-b border-l px-2 py-2.5 whitespace-nowrap lg:px-2.5 xl:px-2 2xl:px-2.5" style={{ gridRow: 1, gridColumn: i + 2 }} title={ARM_INFO[arm].what}>
              <div className="text-xs font-semibold">{arm === "unrelated" ? "Unrelated" : ARM_INFO[arm].name}</div>
              <div className="text-2xs text-ink-2">{ARM_INFO[arm].short}</div>
              <div className="mt-1.5 text-2xs text-ink-3">{expectText(arm)}</div>
            </div>
          ))}
          <div className="border-b border-l px-3 py-2.5 text-xs font-medium text-ink-2" style={{ gridRow: 1, gridColumn: 7 }}>
            Verdict
          </div>
          {view.theories.map((t, r) => (
            <div key={t.id} className="contents">
              <div className={cx("border-b p-3", t.verdict?.status === "proven" && "bg-raised")} style={{ gridRow: gridRow(r), gridColumn: 1 }}>
                <TheoryHead theory={t} view={view} />
              </div>
              {GRID_ARMS.map((arm, i) =>
                SHARED[arm] ? null : <Cell key={arm} arm={arm} theory={t} view={view} paused={paused} onPick={setPick} row={String(gridRow(r))} col={i + 2} />,
              )}
              <div data-verdict={t.id} className={cx("border-b border-l p-3", t.verdict?.status === "proven" && "bg-raised")} style={{ gridRow: gridRow(r), gridColumn: 7 }}>
                <VerdictCell theory={t} paused={paused} started={started(t)} />
              </div>
            </div>
          ))}
          {GRID_ARMS.map((arm, i) => (SHARED[arm] ? <Cell key={arm} arm={arm} theory={first} view={view} paused={paused} onPick={setPick} row={`2 / span ${cut}`} col={i + 2} className="justify-center bg-canvas" /> : null))}
          {again && (
            <div className="border-b" style={{ gridRow: cut + 2, gridColumn: "1 / -1" }}>
              <SecondLook view={view} />
            </div>
          )}
          {cut < n &&
            GRID_ARMS.map((arm, i) =>
              SHARED[arm] ? (
                <div key={arm} className="border-b border-l bg-canvas px-2 py-2.5 text-xs text-ink-3 lg:px-2.5 xl:px-2 2xl:px-2.5" style={{ gridRow: `${cut + 3} / span ${n - cut}`, gridColumn: i + 2 }}>
                  Same copies as above
                </div>
              ) : null,
            )}
        </div>
      </div>

      {/* Phones: one block per theory, one line per copy. */}
      <ol className="mt-3 space-y-3 md:hidden">
        {view.theories.map((t, i) => (
          <PhoneRow key={t.id} before={again && i === cut && <SecondLook view={view} />}>
            <div className="p-3.5">
              <TheoryHead theory={t} view={view} />
            </div>
            {GRID_ARMS.map((arm) => (
              <PhoneLine key={arm} arm={arm} theory={t} view={view} paused={paused} onPick={setPick} />
            ))}
            <div data-verdict={t.id} className="border-t p-3.5">
              <VerdictCell theory={t} paused={paused} started={started(t)} />
            </div>
          </PhoneRow>
        ))}
        {again && cut === n && (
          <li className="overflow-hidden rounded-md border border-line-strong">
            <SecondLook view={view} />
          </li>
        )}
      </ol>
      <OtherTests view={view} />
      <RunDialog pick={pick} view={view} max={max} onClose={() => setPick(null)} />
    </>
  );
}

function PhoneRow({ before, children }: { before: ReactNode; children: ReactNode }) {
  return (
    <>
      {before && <li className="overflow-hidden rounded-md border border-line-strong">{before}</li>}
      <li className="overflow-hidden rounded-md border bg-panel">{children}</li>
    </>
  );
}

function PhoneLine({ arm, theory, view, paused, onPick }: CellProps) {
  const runs = runsFor(view, theory, arm);
  const outcome = armOutcome(runs);
  const match = asPredicted(arm, runs);
  const word = WORDS[outcome];
  const skipped = skippedCell(arm, theory, runs, view);
  return (
    <button
      type="button"
      disabled={runs.length === 0}
      onClick={() => onPick({ arm, theory: SHARED[arm] ? null : theory, ids: runs.map((r) => r.spec.id) })}
      className="flex min-h-14 w-full items-center gap-3 border-t px-3.5 py-2 text-left focus-visible:-outline-offset-2"
    >
      <span className="w-[104px] shrink-0">
        <span className="block text-xs font-semibold">{ARM_INFO[arm].name}</span>
        <span className="block text-2xs text-ink-3">{expectText(arm)}</span>
      </span>
      <span className="flex h-6 min-w-0 flex-1 gap-1.5">
        {runs.map((r) => (
          <span key={r.spec.id} className={cx("block h-full min-w-0 flex-1", !r.result && "working")}>
            {r.result && <CopyTrace run={r.result} view={view} className="size-full" />}
          </span>
        ))}
      </span>
      <span className="w-[88px] shrink-0">
        {skipped ? (
          <span className="text-xs text-ink-3">Not needed</span>
        ) : (
          <>
            <span className={cx("flex items-center gap-1 text-xs font-semibold", word.color)}>
              <StatusIcon status={word.status} size={12} />
              {outcome === "running" && paused ? "Paused" : arm === "putback" && outcome === "fail" && match === false ? "No change" : word.text}
            </span>
            {match !== null && <Match ok={match} />}
          </>
        )}
      </span>
    </button>
  );
}

export function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-2">
      <span>Each line is one throwaway copy of the shop.</span>
      <span className="flex items-center gap-2">
        <svg width="34" height="12" viewBox="0 0 34 12" aria-hidden className="text-ok">
          <path d="M1 10H33" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        Flat: healthy
      </span>
      <span className="flex items-center gap-2">
        <svg width="34" height="12" viewBox="0 0 34 12" fill="none" aria-hidden className="text-fail">
          <path d="M1 10H13L18 2.5H33" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        Steps up: failing
      </span>
    </p>
  );
}

/** When no theory held, code also tries every change by itself. Those copies belong to no row above. */
function OtherTests({ view }: { view: IncidentView }) {
  const spare = view.runs.filter(
    (r) => (r.spec.arm === "fixed" || r.spec.arm === "isolation") && !view.theories.some((t) => t.suspects.length === r.spec.suspects.length && t.suspects.every((s) => r.spec.suspects.includes(s))),
  );
  if (spare.length === 0) return null;
  const changes = new Set(spare.flatMap((r) => r.spec.suspects));
  return (
    <p className="mt-2.5 text-xs text-ink-2">
      Code also ran {spare.length} more {spare.length === 1 ? "copy" : "copies"} to check {[...changes].join(", ")} one by one. The journal lists each result.
    </p>
  );
}
