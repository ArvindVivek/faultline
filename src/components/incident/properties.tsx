"use client";

import { Check, CircleStop, Minus, Play, RotateCcw, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AnswerSource, IncidentView, Phase } from "@/core/types";
import type { RecheckResult } from "@/lib/client-types";
import { useFaultline } from "@/lib/faultline-context";
import { causeTitle, duration, PHASES, phaseNow, shopSentence, SOURCE_INFO, symptom, timeToCause } from "@/lib/format";
import { Explained } from "../explained";
import { RouteRows } from "../live/route-rows";
import { Button, cx, StatusIcon, StatusText, type Status } from "../ui";
import { RecordCheck } from "./journal";

export function incidentStatus(view: IncidentView, stopped = false): Status {
  if (view.outcome === "resolved") return "ok";
  if (view.outcome === "needs_person" || view.approval === "waiting" || stopped) return "wait";
  return "running";
}

type StepState = "done" | "now" | "wait" | "later" | "skipped" | "failed";

function stepState(id: Phase, view: IncidentView, stopped: boolean): StepState {
  const done = (() => {
    switch (id) {
      case "investigate":
        return (["traces", "data", "changes"] as const).every((a) => view.agents[a]?.status === "done");
      case "theorize":
        return view.theories.length > 0;
      case "experiment":
        return view.theories.length > 0 && view.theories.every((t) => t.verdict);
      case "challenge": {
        const extra = view.runs.filter((r) => r.spec.arm === "counter");
        return extra.length > 0 && extra.every((r) => r.result);
      }
      case "repair":
        return view.repairTest?.healthy === true;
      case "approve":
        return view.approval === "approved" || view.approval === "not_needed";
      case "rollout":
        return view.rollout.some((r) => r.percent === 100 && r.ok);
      case "closed":
        return view.outcome !== "open";
    }
  })();
  // The Lead can come back for a second look, so these two steps can be current again.
  if ((id === "theorize" || id === "experiment") && view.outcome === "open" && view.phase === id) return stopped ? "wait" : "now";
  if (id === "rollout" && view.rolledBack) return "failed";
  if (id === "approve" && view.approval === "declined") return "failed";
  if (id === "approve" && view.approval === "waiting") return "wait";
  if (done) return "done";
  // A cause remembered from before is tested first, so the reading steps may never be needed.
  if ((id === "investigate" || id === "theorize") && view.theories.length > 0 && !view.agents.traces) return "skipped";
  if (view.outcome === "resolved") return "skipped";
  if (view.outcome === "needs_person") return "later";
  if (view.phase === id) return stopped ? "wait" : "now";
  return "later";
}

function StepMark({ state }: { state: StepState }) {
  if (state === "now") return <StatusIcon status="running" size={14} />;
  if (state === "wait") return <StatusIcon status="wait" size={14} />;
  const look = {
    done: { className: "border-ink-2 text-ink", icon: <Check size={9} strokeWidth={3.5} /> },
    failed: { className: "border-fail text-fail", icon: <X size={9} strokeWidth={3.5} /> },
    skipped: { className: "border-line-strong text-ink-3", icon: <Minus size={9} strokeWidth={3} /> },
    later: { className: "border-line-strong", icon: null },
  }[state];
  return (
    <span aria-hidden className={cx("flex size-3.5 shrink-0 items-center justify-center rounded-full border", look.className)}>
      {look.icon}
    </span>
  );
}

const STATE_WORD: Record<StepState, string> = { done: "done", now: "now", wait: "waiting", later: "not reached", skipped: "not needed", failed: "stopped here" };

export function Stepper({ view, stopped, across = false }: { view: IncidentView; stopped: boolean; across?: boolean }) {
  return (
    <ol aria-label="Progress" className={across ? "scroll-quiet relative flex gap-1 overflow-x-auto" : "relative space-y-0.5"}>
      {PHASES.map((p) => {
        const state = stepState(p.id, view, stopped);
        const strong = state === "now" || state === "wait";
        return (
          <li key={p.id} aria-current={strong ? "step" : undefined} className={cx("flex items-center gap-2 whitespace-nowrap", across ? "min-w-fit flex-1 border-t-2 pt-2 pr-3 text-xs" : "h-6", across && (strong ? "border-ink" : state === "done" ? "border-ink-3" : "border-line-strong"))}>
            <StepMark state={state} />
            <span className={cx(strong ? "font-medium text-ink" : state === "done" ? "text-ink" : "text-ink-3")}>{p.label}</span>
            {!across && (state === "skipped" || state === "failed") && <span className="ml-auto text-2xs text-ink-3">{STATE_WORD[state]}</span>}
            <span className="sr-only">{STATE_WORD[state]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Group({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx("border-b px-4 py-4 last:border-b-0 sm:px-6 xl:px-4", className)}>
      <h2 className="mb-1.5 text-xs font-medium text-ink-3">{title}</h2>
      {children}
    </div>
  );
}

function Recheck({ view }: { view: IncidentView }) {
  const { recheck } = useFaultline();
  const [state, setState] = useState<"idle" | "running" | "failed" | RecheckResult>("idle");
  const run = () => {
    setState("running");
    recheck(view.id)
      .then(setState)
      .catch((e: unknown) => {
        console.error("recheck:", e);
        setState("failed");
      });
  };
  return (
    <div>
      <Button onClick={run} disabled={state === "running"}>
        {state === "running" ? <StatusIcon status="running" size={13} /> : <RotateCcw size={13} aria-hidden />}
        {state === "running" ? "Running the proof again" : "Run the proof again without AI"}
      </Button>
      <div aria-live="polite">
        {typeof state === "object" && (
          <div className="enter mt-2 text-xs text-ink-2">
            <StatusText status={state.same ? "ok" : "fail"}>{state.same ? "Same answer" : "Not the same answer"}</StatusText>
            <p className="mt-0.5">
              {state.matchingRuns} of {state.runs} copies gave the same result, in {duration(state.wallMs)}. No model was used.
            </p>
          </div>
        )}
        {state === "failed" && <p className="mt-2 text-xs text-ink-2">That did not work. Try once more when the engine is idle.</p>}
      </div>
    </div>
  );
}

export function Properties({ view }: { view: IncidentView }) {
  const { engine, stopEngine, resumeEngine, tick, incidents } = useFaultline();
  const isOpen = view.outcome === "open";
  const stopped = isOpen && engine === "stopped";
  const cause = causeTitle(view);
  const took = timeToCause(view);
  const sources = new Map<AnswerSource, number>();
  for (const a of Object.values(view.agents)) if (a.answer) sources.set(a.answer.source, (sources.get(a.answer.source) ?? 0) + 1);
  // The live shop only belongs to the newest incident. Older ones were watched by a shop that is gone.
  const current = incidents[0]?.id === view.id && tick?.scenarioId === view.facts.scenarioId;
  const canRecheck = view.theories.some((t) => t.verdict);

  return (
    <div className="grid md:max-xl:grid-cols-2">
      {/* Smaller screens show this under the title. */}
      <Group title="Status" className="max-xl:hidden">
        <StatusText status={incidentStatus(view, stopped)}>{stopped ? "Engine stopped" : phaseNow(view)}</StatusText>
        {isOpen && (
          <div className="mt-2.5">
            {stopped ? (
              <Button look="primary" onClick={resumeEngine}>
                <Play size={13} aria-hidden /> Resume
              </Button>
            ) : (
              engine === "running" && (
                <Button onClick={stopEngine} title="Really shuts the engine down. Finished steps are kept.">
                  <CircleStop size={13} aria-hidden /> Stop engine
                </Button>
              )
            )}
          </div>
        )}
        {view.resumed > 0 && <p className="mt-2 text-xs text-ink-2">Resumed {view.resumed === 1 ? "once" : `${view.resumed} times`}. Finished steps were not repeated.</p>}
      </Group>
      <Group title="Progress" className="max-xl:hidden">
        <Stepper view={view} stopped={stopped} />
      </Group>
      <Group title="Symptom">
        <p className="font-medium">{symptom(view.facts.fingerprint)}</p>
      </Group>
      {current && tick && (
        <Group title="Shop right now">
          <StatusText status={tick.health.failing ? "fail" : "ok"}>{shopSentence(tick.health)}</StatusText>
          <div className="mt-1">
            <RouteRows health={tick.health} compact />
          </div>
        </Group>
      )}
      <Group title="Proven cause">
        {cause ? <p className="font-medium"><Explained text={cause} /></p> : <p className="text-ink-3">{isOpen ? "Not known yet" : "None"}</p>}
        {took !== null && <p className="mt-0.5 text-xs text-ink-2">Proven {duration(took)} after the alarm</p>}
      </Group>
      <Group title="Repair">
        {view.repair ? <p className="font-medium"><Explained text={view.repair.title} /></p> : <p className="text-ink-3">{isOpen ? "Not chosen yet" : "None"}</p>}
      </Group>
      <Group title="Where the answers came from">
        {sources.size === 0 && <p className="text-ink-3">{isOpen ? "No answers yet" : "No agent was needed"}</p>}
        <ul className="space-y-0.5">
          {[...sources].map(([s, n]) => (
            <li key={s} className="flex justify-between gap-3" title={SOURCE_INFO[s].plain}>
              {SOURCE_INFO[s].label}
              <span className="num text-xs text-ink-2">{n}</span>
            </li>
          ))}
        </ul>
      </Group>
      <Group title="Check it yourself">
        <div className="space-y-2.5">
          <RecordCheck id={view.id} />
          {canRecheck && !isOpen && <Recheck view={view} />}
        </div>
      </Group>
    </div>
  );
}
