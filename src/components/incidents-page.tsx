"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { IncidentView } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { causeTitle, day, NODE_LABEL, phaseNow, symptom } from "@/lib/format";
import { RunTrace } from "./charts";
import { traceMax } from "./incident/experiment-grid";
import { incidentStatus } from "./incident/check";
import { brokenNode } from "./live/alarm";
import { NODE_ICON } from "./live/service-map";
import { PAGE, PageTop } from "./page-top";
import { SampleTag } from "./sample-tag";
import { RowsSkeleton } from "./shell";
import { cx, Empty, StatusText } from "./ui";

export function IncidentsPage() {
  const { incidents, status } = useFaultline();
  const booting = status === "booting" && incidents.length === 0;
  return (
    <div className={PAGE}>
      <PageTop
        title="Incidents"
        line="Every outage, what caused it, and the proof."
      />
      {booting ? (
        <RowsSkeleton rows={6} />
      ) : incidents.length === 0 ? (
        <Empty title="Nothing has broken yet">Break the shop and its story starts here.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {incidents.map((v, i) => (
            <li key={v.id} className="arrive" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Row view={v} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ view }: { view: IncidentView }) {
  const node = brokenNode(view) ?? "gateway";
  const Icon = NODE_ICON[node];
  const cause = causeTitle(view);
  const run = view.runs.find((r) => r.spec.arm === "untouched")?.result;
  const open = view.outcome === "open";
  return (
    <Link href={`/app/incidents/${view.id}`} className={cx("group flex items-center gap-4 rounded-2xl border bg-panel p-4 transition-colors duration-200 hover:border-line-strong hover:bg-raised sm:gap-5 sm:p-5", open && "border-fail-line")}>
      <span title={`The trouble showed at ${NODE_LABEL[node]}`} className={cx("flex size-12 shrink-0 items-center justify-center rounded-xl", open ? "bg-fail-soft text-fail" : "bg-raised text-ink-2 group-hover:bg-press")}>
        <Icon size={22} strokeWidth={1.7} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-lg font-medium">{view.facts.title}</span>
          <SampleTag id={view.id} />
        </span>
        <span className="mt-0.5 line-clamp-2 text-ink-2">{cause ?? symptom(view.facts.fingerprint)}</span>
        <span className="mt-2 flex items-center gap-3 text-ink-3 sm:hidden">
          <StatusText status={incidentStatus(view)}>{phaseNow(view)}</StatusText> {day(view.facts.openedAtWall)}
        </span>
      </span>
      <span aria-hidden className="h-9 w-28 shrink-0 max-lg:hidden">{run && <RunTrace run={run} kind={view.facts.fingerprint.kind} max={traceMax(view)} className="size-full" />}</span>
      <span className="w-32 shrink-0 max-sm:hidden">
        <StatusText status={incidentStatus(view)}>{phaseNow(view)}</StatusText>
        <span className="block text-ink-3">{day(view.facts.openedAtWall)}</span>
      </span>
      <ChevronRight size={17} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}
