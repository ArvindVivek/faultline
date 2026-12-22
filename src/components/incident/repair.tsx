"use client";

import { Check, Undo2 } from "lucide-react";
import type { Health, IncidentView } from "@/core/types";
import { pct, ROUTE_LABEL, speed } from "@/lib/format";
import { Button, cx, StatusText } from "../ui";
import { Later } from "./section";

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
