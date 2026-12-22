"use client";

import { useState } from "react";
import type { ArmKind, IncidentView, RunSpec, TheoryView } from "@/core/types";
import { ARM_INFO, changeTime, changeTitle, duration, ERROR_LABEL, pct, speed, symptom } from "@/lib/format";
import { LineChart } from "../charts";
import { Explained } from "../explained";
import { cx, Dialog, DialogHead, Id, StatusIcon, StatusText } from "../ui";

export interface RunPick {
  arm: ArmKind;
  /** Null for copies that every theory shares. */
  theory: TheoryView | null;
  ids: string[];
}

export function counterName(spec: RunSpec, view: IncidentView): string {
  // Incidents saved by older builds kept the suspect in this test.
  if (spec.id.endsWith(":shoppers")) return spec.omit.length ? "Different shoppers, without the suspect" : "Different shoppers, suspect still there";
  if (spec.omit.length) return `Keep the suspect, remove "${spec.omit.map((o) => changeTitle(view.facts.changes, o)).join('" and "')}"`;
  if (spec.secondPass?.restart?.length) return `Keep the suspect, only restart ${spec.secondPass.restart.join(", ")}`;
  return ARM_INFO[spec.arm].what;
}

export function RunDialog({ pick, view, max, onClose }: { pick: RunPick | null; view: IncidentView; max: number; onClose: () => void }) {
  return (
    <Dialog open={pick !== null} onClose={onClose} label="Copy details" side>
      {pick && <Body pick={pick} view={view} max={max} onClose={onClose} />}
    </Dialog>
  );
}

function Body({ pick, view, max, onClose }: { pick: RunPick; view: IncidentView; max: number; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const runs = view.runs.filter((r) => pick.ids.includes(r.spec.id));
  const run = runs[at] ?? runs[0];
  if (!run) return null;
  const arm = ARM_INFO[pick.arm];
  const result = run.result;
  const slow = view.facts.fingerprint.kind === "slow";
  const changed = result ? changeTime(result) : undefined;
  const length = result ? (result.series.at(-1)?.at ?? 0) - (result.series[0]?.at ?? 0) : 0;
  const worstSpeed = result ? Math.max(400, ...result.series.map((s) => s.p95)) : 0;
  const { changes } = view.facts;

  return (
    <div className="flex h-full flex-col">
      <DialogHead title={pick.arm === "counter" ? "Extra test" : arm.name} onClose={onClose}>
        {pick.arm === "counter" ? counterName(run.spec, view) : arm.what}
      </DialogHead>
      <div className="scroll-quiet flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {runs.length > 1 && (
          <div role="tablist" aria-label="Runs" className="grid grid-cols-3 gap-px overflow-hidden rounded-md border bg-line-strong/50">
            {runs.map((r, i) => (
              <button
                key={r.spec.id}
                type="button"
                role="tab"
                aria-selected={i === at}
                onClick={() => setAt(i)}
                className={cx("tap flex h-9 items-center justify-center gap-1.5 text-xs font-medium focus-visible:-outline-offset-2", i === at ? "bg-press text-ink" : "bg-panel text-ink-2 hover:bg-hover")}
              >
                <StatusIcon status={!r.result ? "running" : r.result.failed ? "fail" : "ok"} size={12} />
                Run {i + 1}
              </button>
            ))}
          </div>
        )}
        {result ? (
          <>
            <div>
              <StatusText status={result.failed ? "fail" : "ok"} className="text-base">
                {result.failed ? "This copy failed" : "This copy stayed healthy"}
              </StatusText>
              <p className="mt-1 text-ink-2">
                {result.fingerprint ? `${symptom(result.fingerprint)}${result.fingerprint.error ? `. ${ERROR_LABEL[result.fingerprint.error]}.` : "."}` : "No page crossed the alarm line."}
              </p>
            </div>
            <LineChart
              title="Requests failing, all pages"
              points={result.series.map((s) => ({ at: s.at, v: s.errorRate }))}
              max={slow ? 1 : max}
              format={pct}
              tone={!result.failed ? "ok" : slow ? "plain" : "fail"}
              split={changed}
              splitLabel={pick.arm === "putback" ? "Put back here" : pick.arm === "repair" ? "Repaired here" : "Changed here"}
            />
            <LineChart title="Speed of the slowest 5%, all pages" points={result.series.map((s) => ({ at: s.at, v: s.p95 }))} max={worstSpeed} format={speed} tone={!result.failed ? "ok" : slow ? "fail" : "plain"} split={changed} splitLabel="" />
          </>
        ) : (
          <p className="flex items-center gap-2 text-ink-2">
            <StatusIcon status="running" /> This copy has not finished.
          </p>
        )}
        <dl className="divide-y border-y">
          <Row name="Left out">
            {run.spec.omit.length === 0
              ? "Nothing"
              : run.spec.omit.map((o) => (
                  <span key={o} className="block">
                    <Id>{o}</Id> <Explained text={changeTitle(changes, o)} />
                  </span>
                ))}
          </Row>
          <Row name="Traffic">{run.spec.variant === 0 ? "The exact recorded requests" : run.spec.variant >= 100 ? "Different shoppers, just as busy" : "The recorded requests, arriving at slightly different moments"}</Row>
          {result && <Row name="Requests replayed">{result.requests.toLocaleString("en-US")}</Row>}
          {result && length > 0 && <Row name="Shop time">{duration(length)}{result.failed ? ". A copy stops once it fails." : ""}</Row>}
          {result && <Row name="Took">{duration(result.wallMs)}</Row>}
          <Row name="Id">
            <Id className="break-all">{run.spec.id}</Id>
          </Row>
        </dl>
      </div>
    </div>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-2.5">
      <dt className="w-32 shrink-0 text-ink-3">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
