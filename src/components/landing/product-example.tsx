"use client";

import type { IncidentView } from "@/core/types";
import { ExperimentGrid } from "../incident/experiment-grid";
import { Timeline } from "../incident/timeline";
import { Mark } from "../logo";
import { Id, StatusText, Tag } from "../ui";

/** The real incident screen parts, fed with one real incident that was recorded earlier. */
export function ProductExample({ view }: { view: IncidentView }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-canvas shadow-[0_30px_80px_rgb(0_0_0/0.45)]">
      <div className="flex h-11 items-center gap-2.5 border-b bg-panel px-4">
        <Mark size={15} className="text-ink-2" />
        <span className="hidden text-ink-3 sm:inline">Incidents /</span>
        <Id className="text-ink max-sm:hidden">{view.id}</Id>
        <span className="truncate font-medium">{view.facts.title}</span>
        <Tag className="ml-auto shrink-0">A real run, recorded</Tag>
        {view.outcome === "resolved" && (
          <StatusText status="ok" className="text-xs max-sm:hidden">
            Resolved
          </StatusText>
        )}
      </div>
      <div className="px-4 py-5 sm:px-6">
        <h3 className="text-base">What changed before it broke</h3>
        <div className="mt-3">
          <Timeline view={view} />
        </div>
      </div>
      <div className="border-t px-4 py-5 sm:px-6">
        <h3 className="text-base">Theories, tested by experiment</h3>
        <div className="mt-2">
          <ExperimentGrid view={view} />
        </div>
      </div>
    </div>
  );
}
