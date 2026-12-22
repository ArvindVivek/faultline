"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import type { IncidentView } from "@/core/types";
import { counterExpectsFailure, counterHolds } from "@/core/verdict";
import { RunTrace } from "../charts";
import { Explained } from "../explained";
import { cx, StatusText } from "../ui";
import { traceMax } from "./experiment-grid";
import { SourceTag } from "./investigators";
import { counterName, RunDialog, type RunPick } from "./run-dialog";
import { Later } from "./section";

export function Skeptic({ view }: { view: IncidentView }) {
  const [pick, setPick] = useState<RunPick | null>(null);
  const agent = view.agents.skeptic;
  const answer = agent?.answer;
  const tests = view.runs.filter((r) => r.spec.arm === "counter");
  const max = traceMax(view);
  if (!agent && tests.length === 0) {
    if (view.outcome === "needs_person") return <Later>No theory got this far, so there was nothing to challenge.</Later>;
    return <Later>Starts when a theory has passed the experiments.</Later>;
  }
  const done = tests.filter((t) => t.result);
  const broken = done.some((t) => t.result && !counterHolds(t.result));
  const held = done.length === tests.length && tests.length > 0 && !broken;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <p className="max-w-[70ch] min-w-0">{answer ? <Explained text={answer.summary} /> : agent ? "Choosing extra tests." : "This cause was proven before, so one standard extra test is enough."}</p>
        {answer && <SourceTag source={answer.source} />}
      </div>
      {tests.length > 0 && (
        <ul className="divide-y rounded-md border bg-panel">
          {tests.map((t) => {
            const r = t.result;
            return (
              <li key={t.spec.id}>
                <button
                  type="button"
                  onClick={() => setPick({ arm: "counter", theory: null, ids: [t.spec.id] })}
                  className="flex min-h-12 w-full items-center gap-4 px-3.5 py-2 text-left transition-colors duration-(--fast) hover:bg-hover focus-visible:-outline-offset-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{counterName(t.spec, view)}</span>
                    <span className="block text-xs text-ink-3">{counterExpectsFailure(t.spec) ? "should still fail" : "should be healthy"}</span>
                  </span>
                  <span className={cx("hidden h-5 w-28 shrink-0 sm:block", !r && "working")}>{r && <RunTrace run={r} kind={view.facts.fingerprint.kind} max={max} className="size-full" />}</span>
                  <span className="w-24 shrink-0 text-xs">{r ? <StatusText status={r.failed ? "fail" : "ok"}>{r.failed ? "Still fails" : "Healthy"}</StatusText> : <StatusText status="running">Running</StatusText>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {held && (
        <p className="enter flex items-start gap-2 text-ink-2">
          <Check size={14} aria-hidden className="mt-[3px] shrink-0 text-ink" />
          Every extra test came out the way the theory predicted, so the proof holds.
        </p>
      )}
      {broken && <p className="enter font-medium">An extra test came out against the theory. That breaks the proof.</p>}
      <RunDialog pick={pick} view={view} max={max} onClose={() => setPick(null)} />
    </div>
  );
}
