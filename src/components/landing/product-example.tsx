"use client";

import { EXAMPLE } from "../example/frozen";
import { ExperimentGrid } from "../incident/experiment-grid";
import { Timeline } from "../incident/timeline";
import { Mark } from "../logo";
import { Id, StatusText, Tag } from "../ui";

/** The real incident screen parts, fed with one written-by-hand example. */
export function ProductExample() {
  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-canvas shadow-[0_30px_80px_rgb(0_0_0/0.45)]">
      <div className="flex h-11 items-center gap-2.5 border-b bg-panel px-4">
        <Mark size={15} className="text-ink-2" />
        <span className="hidden text-ink-3 sm:inline">Incidents /</span>
        <Id className="text-ink">{EXAMPLE.id}</Id>
        <span className="truncate font-medium">{EXAMPLE.facts.title}</span>
        <Tag className="ml-auto">Example</Tag>
        <StatusText status="ok" className="text-xs max-sm:hidden">
          Resolved
        </StatusText>
      </div>
      <div className="px-4 py-5 sm:px-6">
        <h3 className="text-base">What changed before it broke</h3>
        <div className="mt-3">
          <Timeline view={EXAMPLE} />
        </div>
      </div>
      <div className="border-t px-4 py-5 sm:px-6">
        <h3 className="text-base">Theories, tested by experiment</h3>
        <div className="mt-2">
          <ExperimentGrid view={EXAMPLE} />
        </div>
      </div>
    </div>
  );
}
