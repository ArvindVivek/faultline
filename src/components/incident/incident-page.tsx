"use client";

import Link from "next/link";
import { useCallback, useEffect } from "react";
import { useFaultline, useStory } from "@/lib/faultline-context";
import { storyStore } from "@/lib/story-store";
import { StoryView } from "../story/story-view";
import { buttonClass, Empty, Skeleton } from "../ui";
import { Report } from "./report";

/** While an outage is being told this is the story. Afterwards it is the report. */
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

  if (view && telling) return <StoryView view={view} story={story} onEnd={end} />;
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
    <div role="status" aria-label="Loading the incident" className="mx-auto w-full max-w-[1040px] space-y-5 px-4 py-14 sm:px-8">
      <Skeleton className="mx-auto h-10 w-80 max-w-full" />
      <Skeleton className="mx-auto h-5 w-56" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
