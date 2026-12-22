"use client";

import { Check, Hand, Undo2, X } from "lucide-react";
import { useState } from "react";
import type { Health, IncidentView, Repair, RepairAction } from "@/core/types";
import { actionText, invertDiff, pct, ROUTE_LABEL, speed } from "@/lib/format";
import { CHANGE_AT, RunTrace } from "../charts";
import { Explained } from "../explained";
import { Button, cx, Diff, StatusIcon, StatusText, Tag } from "../ui";
import { traceMax } from "./experiment-grid";
import { SourceTag } from "./investigators";
import { RunDialog, type RunPick } from "./run-dialog";
import { Later } from "./section";

export function actionDiff(a: RepairAction, view: IncidentView): string {
  if (a.t === "set") return `- ${a.key}: ${String(a.from)}\n+ ${a.key}: ${String(a.to)}`;
  const change = view.facts.changes.find((c) => c.id === a.changeId);
  return change ? invertDiff(change.diff) : "";
}

export function RepairSection({ view }: { view: IncidentView }) {
  const [pick, setPick] = useState<RunPick | null>(null);
  const { repair, repairTest } = view;
  const fixer = view.agents.fixer;
  const max = traceMax(view);
  const copies = view.runs.filter((r) => r.spec.arm === "repair" && (!repair || !r.spec.id.startsWith("repair:") || r.spec.id.startsWith(`repair:${repair.id}:`)));
  const failedFirst = view.rows.flatMap((r) => (r.event.type === "repair_tested" && !r.event.healthy ? [r.event] : []));

  if (!repair) {
    if (view.outcome === "needs_person") return <Later>{fixer ? "No repair healed the copy, so nothing was changed in the live shop." : "Nothing was changed in the live shop. A repair needs a proven cause first."}</Later>;
    if (!fixer) return <Later>Starts when a cause is proven. Nothing in the live shop changes before that.</Later>;
    return (
      <p className="flex items-center gap-2 text-ink-2">
        <StatusIcon status="running" /> {copies.length ? "Trying a repair on failing copies." : "Choosing which repair to try first."}
      </p>
    );
  }

  const others = view.repairOptions.filter((o) => o.id !== repair.id);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">
            <Explained text={repair.title} />
          </h3>
          <p className="mt-0.5 max-w-[70ch] text-ink-2">
            <Explained text={repair.why} />
          </p>
        </div>
        <span className="flex flex-wrap gap-1.5">
          <Tag title={repair.riskReason}>{repair.risk === "high" ? "Needs a person" : "Low risk"}</Tag>
          {fixer?.answer && <SourceTag source={fixer.answer.source} />}
        </span>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-2">
          {repair.actions.map((a, i) => (
            <Diff key={i} text={actionDiff(a, view)} label={<Explained text={actionText(a, view.facts.changes)} />} />
          ))}
          <p className="flex items-start gap-2 text-xs text-ink-2">
            <Undo2 size={13} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />
            <span>
              <span className="text-ink">How to undo it:</span> <Explained text={repair.undo} />
            </span>
          </p>
        </div>

        <div className="min-w-0 rounded-md border bg-panel p-3.5">
          <h4 className="text-xs font-semibold">Tested on failing copies first</h4>
          <button
            type="button"
            disabled={copies.length === 0}
            onClick={() => setPick({ arm: "repair", theory: null, ids: copies.map((c) => c.spec.id) })}
            className="mt-2.5 block w-full space-y-2 rounded-sm text-left"
            aria-label="Show the repaired copies in detail"
          >
            {copies.map((c) => (
              <span key={c.spec.id} className={cx("block h-6", !c.result && "working")}>
                {c.result && <RunTrace run={c.result} kind={view.facts.fingerprint.kind} max={max} className="size-full" />}
              </span>
            ))}
            <span className="flex text-2xs text-ink-3">
              <span style={{ width: `${CHANGE_AT}%` }}>Before</span>
              <span>Repaired here</span>
            </span>
          </button>
          {repairTest && (
            <div className="mt-2.5 border-t pt-2.5 text-xs text-ink-2">
              <StatusText status={repairTest.healthy ? "ok" : "fail"}>{repairTest.healthy ? "The repair works on a copy" : "The repair does not work on a copy"}</StatusText>
              <p className="mt-0.5">{repairTest.note}</p>
            </div>
          )}
        </div>
      </div>

      {(failedFirst.length > 0 || others.length > 0) && (
        <details className="group text-xs">
          <summary className="tap inline-flex list-none items-center text-ink-2 hover:text-ink">Other repairs considered ({Math.max(others.length, failedFirst.length)})</summary>
          <ul className="mt-2 space-y-2">
            {others.map((o) => {
              const tried = failedFirst.find((f) => f.repairId === o.id);
              return (
                <li key={o.id} className="flex gap-2">
                  <X size={13} aria-hidden className={cx("mt-0.5 shrink-0", tried ? "text-fail" : "text-ink-3")} />
                  <span className="text-ink-2">
                    <span className="font-medium text-ink">
                      <Explained text={o.title} />.
                    </span>{" "}
                    <Explained text={tried ? tried.note : `${o.why} Not needed.`} />
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <RunDialog pick={pick} view={view} max={max} onClose={() => setPick(null)} />
    </div>
  );
}

// ---------------------------------------------------------------- approval

export function DecisionButtons({ onApprove, onDecline, large = false, disabled = false }: { onApprove: () => void; onDecline: () => void; large?: boolean; disabled?: boolean }) {
  return (
    <div className="flex shrink-0 gap-2">
      <Button size={large ? "lg" : "sm"} onClick={onDecline} disabled={disabled}>
        Decline
      </Button>
      <Button look="primary" size={large ? "lg" : "sm"} onClick={onApprove} disabled={disabled}>
        <Check size={large ? 15 : 13} aria-hidden /> Approve
      </Button>
    </div>
  );
}

export function Approval({ view, repair, stopped, onApprove, onDecline }: { view: IncidentView; repair: Repair; stopped: boolean; onApprove: () => void; onDecline: () => void }) {
  if (view.approval === "waiting")
    return (
      <div className="enter rounded-lg border-2 border-wait bg-wait-soft p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1 basis-72">
            <h3 className="flex items-center gap-2 text-lg">
              <Hand size={18} aria-hidden className="text-wait" /> This repair needs your approval
            </h3>
            <p className="mt-1 text-base">
              <Explained text={repair.title} />
            </p>
            <p className="mt-1 text-ink-2">{view.approvalReason}</p>
            <p className="mt-1 text-ink-2">
              {repair.gradual ? "If you approve, it goes to 10% of traffic first and is undone by itself if it does worse." : "If you approve, it applies to everyone at once and the shop is watched right after."}
            </p>
          </div>
          <DecisionButtons large onApprove={onApprove} onDecline={onDecline} disabled={stopped} />
        </div>
        {stopped && <p className="mt-3 font-medium text-wait">The engine is stopped. Resume it to answer.</p>}
      </div>
    );
  const line = {
    approved: { icon: <Check size={14} aria-hidden />, text: "Approved by a person." },
    not_needed: { icon: <Check size={14} aria-hidden />, text: `No approval needed. ${repair.riskReason}` },
    declined: { icon: <X size={14} aria-hidden />, text: "Declined. The live shop was not changed." },
  }[view.approval ?? "not_needed"];
  if (view.approval === null) return <Later>Waits for a repair that works on a copy.</Later>;
  return (
    <p className="flex items-start gap-2">
      <span className="mt-[3px] text-ink-2">{line.icon}</span>
      {line.text}
    </p>
  );
}

// ---------------------------------------------------------------- rollout

function Side({ name, health, view }: { name: string; health: Health | null; view: IncidentView }) {
  const route = health?.routes.find((r) => r.route === view.facts.fingerprint.route);
  if (!health || !route) return null;
  const slow = view.facts.fingerprint.kind === "slow";
  return (
    <div className="min-w-0">
      <div className="text-2xs text-ink-3">{name}</div>
      <StatusText status={health.failing ? "fail" : "ok"} className="text-xs">
        <span>
          {ROUTE_LABEL[route.route]}: <span className="num">{slow ? speed(route.p95) : pct(route.errorRate)}</span>
          {!slow && " failing"}
        </span>
      </StatusText>
    </div>
  );
}

export function Rollout({ view, running }: { view: IncidentView; running: boolean }) {
  const { repair, rollout } = view;
  const started = view.approval === "approved" || view.approval === "not_needed";
  if (!repair || !started) return <Later>{view.outcome !== "open" ? "Nothing was rolled out." : "The repair goes to 10% of traffic, then 50%, then everyone. If it does worse, it is undone."}</Later>;
  const steps = repair.gradual ? ([10, 50, 100] as const) : ([100] as const);
  const next = view.rolledBack ? null : steps.find((p) => !rollout.some((r) => r.percent === p));
  return (
    <div>
      {!repair.gradual && <p className="mb-3 text-ink-2">Every shopper shares one database, so this repair cannot go to a few of them first.</p>}
      <ol className="divide-y rounded-md border bg-panel">
        {steps.map((p) => {
          const step = rollout.find((r) => r.percent === p);
          const now = !step && p === next && running;
          return (
            <li key={p} className="px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="num w-11 shrink-0 text-base font-medium">{p}%</span>
                <span className="relative h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-press sm:w-32" aria-hidden>
                  <span className={cx("absolute inset-y-0 left-0 rounded-full transition-[width] duration-200", step ? (step.ok ? "bg-ok" : "bg-fail") : now ? "working bg-ink-3" : "")} style={{ width: step || now ? `${p}%` : 0 }} />
                </span>
                {step ? (
                  <span className="enter grid min-w-0 flex-1 basis-64 grid-cols-2 gap-x-5">
                    <Side name={p === 100 ? "Everyone" : "Repaired part"} health={step.canary} view={view} />
                    <Side name="Everyone else" health={step.stable} view={view} />
                  </span>
                ) : (
                  <span className="text-xs text-ink-3">{now ? "Watching live traffic" : view.rolledBack ? "Not reached" : "Waiting"}</span>
                )}
              </div>
              {step && !step.ok && <p className="mt-2 text-xs text-ink-2">{step.note}</p>}
            </li>
          );
        })}
      </ol>
      {view.rolledBack && (
        <div className="enter mt-3 flex items-start gap-2.5 rounded-md border border-fail-line px-3.5 py-3">
          <Undo2 size={15} aria-hidden className="mt-0.5 shrink-0 text-fail" />
          <p>
            <span className="font-medium">The repair was undone automatically.</span> <span className="text-ink-2">{view.rolledBack}</span>
          </p>
        </div>
      )}
    </div>
  );
}
