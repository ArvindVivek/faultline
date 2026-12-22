"use client";

import Link from "next/link";
import { useState } from "react";
import type { IncidentView } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { brokenNode, causeTitle, changeTitle, day, duration, NODE_LABEL, phaseNow, provenTheory, symptom, timeToCause } from "@/lib/format";
import { incidentStatus } from "./incident/check";
import { NODE_ICON } from "./live/service-map";
import { Facts, PAGE, PageTop } from "./page-top";
import { SampleTag } from "./sample-tag";
import { cx, Empty, Id, Skeleton, StatusIcon } from "./ui";

type Filter = "all" | IncidentView["outcome"];
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "resolved", label: "Resolved" },
  { id: "needs_person", label: "Needs a person" },
];

/** Wide screens show one line of columns. Phones use the same cells, placed on two lines by `PLACE`. */
const COLUMNS =
  "md:grid-cols-[16px_36px_minmax(0,1.5fr)_minmax(0,1.1fr)_48px_92px_46px] lg:grid-cols-[16px_36px_minmax(0,1.4fr)_minmax(0,1.2fr)_84px_48px_34px_92px_46px] xl:grid-cols-[16px_36px_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.6fr)_84px_48px_34px_92px_46px]";
const PLACE = {
  icon: "max-md:col-start-1 max-md:row-start-1",
  id: "max-md:col-start-2 max-md:row-start-1",
  title: "max-md:col-span-2 max-md:col-start-3 max-md:row-start-1",
  cause: "max-md:col-start-3 max-md:row-start-2",
  proof: "max-md:col-start-2 max-md:row-start-2",
  state: "max-md:col-start-4 max-md:row-start-2",
};

const monthOf = (v: IncidentView) => new Date(v.facts.openedAtWall).toLocaleDateString("en-US", { month: "long", year: "numeric" });

/** Open ones first, then closed ones by month, in the order the list already has. */
function groups(list: IncidentView[]): { name: string; items: IncidentView[] }[] {
  const out = new Map<string, IncidentView[]>();
  const add = (name: string, v: IncidentView) => out.set(name, [...(out.get(name) ?? []), v]);
  for (const v of list) if (v.outcome === "open") add("Open now", v);
  for (const v of list) if (v.outcome !== "open") add(`Closed, ${monthOf(v)}`, v);
  return [...out].map(([name, items]) => ({ name, items }));
}

function median(values: number[]): number | null {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  if (s.length === 0) return null;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const finished = (v: IncidentView) => v.runs.filter((r) => r.result).length;

export function IncidentsPage() {
  const { incidents, status } = useFaultline();
  const [filter, setFilter] = useState<Filter>("all");
  const booting = status === "booting" && incidents.length === 0;
  const count = (f: Filter) => (f === "all" ? incidents.length : incidents.filter((v) => v.outcome === f).length);
  const shown = filter === "all" ? incidents : incidents.filter((v) => v.outcome === filter);
  const typical = median(incidents.flatMap((v) => timeToCause(v) ?? []));
  const sum = (f: (v: IncidentView) => number) => incidents.reduce((n, v) => n + f(v), 0).toLocaleString("en-US");
  const wait = <Skeleton className="my-1 h-3.5 w-12" />;
  return (
    <div className={PAGE}>
      <PageTop title="Incidents" line="Every outage, its proven cause and the experiments behind it." />
      <Facts
        items={[
          { name: "Cause proven", value: booting ? wait : `${incidents.filter((v) => causeTitle(v)).length} of ${incidents.length}` },
          { name: "Typical time to proof", value: booting ? wait : typical === null ? "None yet" : duration(typical) },
          { name: "Experiments run", value: booting ? wait : sum(finished) },
          { name: "Requests replayed", value: booting ? wait : sum((v) => v.runs.reduce((n, r) => n + (r.result?.requests ?? 0), 0)) },
          { name: "Journal rows", value: booting ? wait : sum((v) => v.rows.length) },
        ]}
      />
      <div role="group" aria-label="Filter incidents" className="flex flex-wrap gap-1 border-b px-3 py-1.5 sm:px-5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cx("tap inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors duration-(--fast) max-sm:px-2", filter === f.id ? "bg-press text-ink" : "text-ink-2 hover:bg-hover hover:text-ink")}
          >
            {f.label} <span className="num text-ink-3">{booting ? "" : count(f.id)}</span>
          </button>
        ))}
      </div>
      {incidents.length === 0 && !booting ? (
        <Empty title="Nothing has broken yet">Break the shop and its incident is listed here.</Empty>
      ) : (
        <>
          <div aria-hidden className={cx("hidden h-8 items-center gap-x-3 border-b px-6 text-xs text-ink-3 md:grid", COLUMNS)}>
            <span />
            <span>ID</span>
            <span>Title</span>
            <span className="max-xl:hidden">Symptom</span>
            <span>Proven cause</span>
            <span className="max-lg:hidden">Failed at</span>
            <span className="text-right" title="From the alarm to the first proven cause">Proof in</span>
            <span className="text-right max-lg:hidden" title="Experiments finished">Runs</span>
            <span>Status</span>
            <span className="text-right">Date</span>
          </div>
          {booting ? (
            <Loading />
          ) : shown.length === 0 ? (
            <p className="px-4 py-10 text-ink-2 sm:px-6">No incidents here.</p>
          ) : (
            groups(shown).map((g) => (
              <section key={g.name} aria-label={g.name}>
                <h2 className="flex h-8 items-center gap-2 border-b bg-panel px-4 text-xs font-medium text-ink-2 sm:px-6">
                  {g.name} <span className="num font-normal text-ink-3">{g.items.length}</span>
                </h2>
                <ul>
                  {g.items.map((v) => (
                    <li key={v.id} className="border-b">
                      <Row view={v} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}

function Row({ view }: { view: IncidentView }) {
  const node = brokenNode(view);
  const Icon = NODE_ICON[node];
  const cause = causeTitle(view);
  const verdict = provenTheory(view)?.verdict;
  const causes = verdict?.status === "proven" ? verdict.cause : [];
  const proof = timeToCause(view);
  return (
    <Link
      href={`/app/incidents/${view.id}`}
      className={cx(
        "grid grid-cols-[16px_36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 transition-colors duration-(--fast) hover:bg-raised focus-visible:-outline-offset-2 sm:px-6 md:h-[42px] md:gap-x-3 md:py-0",
        COLUMNS,
      )}
    >
      <StatusIcon status={incidentStatus(view)} className={PLACE.icon} />
      <Id className={PLACE.id}>{view.id}</Id>
      <span className={cx("flex min-w-0 items-center gap-2 max-md:justify-between", PLACE.title)}>
        <span className="truncate font-medium" title={view.facts.title}>
          {view.facts.title}
        </span>
        <SampleTag id={view.id} />
      </span>
      <span className="truncate text-ink-2 max-xl:hidden" title={symptom(view.facts.fingerprint)}>
        {symptom(view.facts.fingerprint)}
      </span>
      <span className={cx("flex min-w-0 items-center gap-1.5", cause ? "text-ink-2 md:text-ink" : "text-ink-3", PLACE.cause)} title={cause ?? undefined}>
        <span className="truncate">{causes[0] ? changeTitle(view.facts.changes, causes[0]) : view.outcome === "open" ? "Not proven yet" : "No cause proven"}</span>
        {causes.length > 1 && <span className="num shrink-0 text-xs text-ink-2">+{causes.length - 1}</span>}
      </span>
      <span className="flex items-center gap-1.5 text-ink-2 max-lg:hidden">
        <Icon size={13} aria-hidden className="shrink-0 text-ink-3" /> {NODE_LABEL[node]}
      </span>
      <span className={cx("num text-xs whitespace-nowrap text-ink-2 md:text-right", PLACE.proof)}>
        {proof === null ? <span className="text-ink-3">-</span> : <><span className="sr-only">Proven in </span>{duration(proof)}</>}
      </span>
      <span className="num text-right text-xs text-ink-2 max-lg:hidden">
        {finished(view)}
        <span className="sr-only"> experiments</span>
      </span>
      <span className={cx("truncate text-xs max-md:text-right", view.outcome === "resolved" ? "text-ink-2" : view.outcome === "open" ? "text-ink" : "text-wait", PLACE.state)}>{phaseNow(view)}</span>
      <span className="num text-right text-xs whitespace-nowrap text-ink-3 max-md:hidden">{day(view.facts.openedAtWall)}</span>
    </Link>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading incidents">
      <div className="h-8 border-b bg-panel" />
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex h-[65px] items-center gap-4 border-b px-4 sm:px-6 md:h-[43px]">
          <Skeleton className="size-3.5 rounded-full" />
          <Skeleton className="h-3 w-9" />
          <Skeleton className="h-3 max-w-64 flex-1" />
          <Skeleton className="ml-auto h-3 w-24 max-md:hidden" />
        </div>
      ))}
    </div>
  );
}
