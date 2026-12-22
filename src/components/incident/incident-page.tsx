"use client";

import Link from "next/link";
import { useCallback, useEffect } from "react";
import { useFaultline, useStory } from "@/lib/faultline-context";
import { storyStore } from "@/lib/story-store";
import { buttonClass, Empty, Skeleton } from "../ui";
import { Report } from "./report";
import { RunView } from "./run-view";

/** While an outage is being worked on this is the running list of steps. Afterwards it is the report. */
export function IncidentPage({ id }: { id: string }) {
  const { status } = useFaultline();
  const { story, full } = useStory();
  const view = full.find((i) => i.id === id);
  const telling = story.id === id;
  const open = view?.outcome === "open";

  // An outage that is still open always has a story, also after the tab was closed halfway.
  useEffect(() => {
    if (open && !telling) storyStore.start(id, true);
  }, [open, telling, id]);
  const end = useCallback(() => {
    storyStore.end();
    window.scrollTo({ top: 0 });
  }, []);

  if (view && telling) return <RunView view={view} story={story} onEnd={end} />;
  if (view && !open) return <Report key={id} view={view} />;
  if (status === "booting" || open) return <Waiting />;
  return (
    <Empty title={`There is no ${id} in this browser`} action={<Link href="/app/incidents" className={buttonClass()}>See all incidents</Link>}>
      Incidents are kept only in the browser that ran them.
    </Empty>
  );
}

function Waiting() {
  return (
    <div role="status" aria-label="Loading the incident" className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4 px-4 py-6 sm:px-6 lg:border-r">
        <Skeleton className="h-7 w-80 max-w-full" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
      <div className="space-y-3 p-4 max-lg:hidden">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}
