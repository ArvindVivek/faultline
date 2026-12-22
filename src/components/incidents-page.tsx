"use client";

import { Zap } from "lucide-react";
import Link from "next/link";
import { useFaultline } from "@/lib/faultline-context";
import { causeTitle, clock, day, duration, phaseNow, symptom, timeToCause } from "@/lib/format";
import { incidentStatus } from "./incident/properties";
import { RowsSkeleton } from "./shell";
import { useShell } from "./shell-context";
import { Button, cx, Empty, Id, PageHead, StatusIcon } from "./ui";

const COLUMNS = "md:grid-cols-[16px_44px_minmax(0,1.2fr)_minmax(0,1.2fr)_96px_104px]";

export function IncidentsPage() {
  const { incidents, status, engine } = useFaultline();
  const { openBreak } = useShell();
  return (
    <>
      <PageHead title="Incidents">Every outage from this browser, newest first. They are kept only here.</PageHead>
      {status === "booting" && incidents.length === 0 ? (
        <RowsSkeleton />
      ) : incidents.length === 0 ? (
        <Empty
          title="Nothing has broken yet"
          action={
            <Button look="primary" onClick={openBreak} disabled={status !== "ready"}>
              <Zap size={13} aria-hidden /> Break the shop
            </Button>
          }
        >
          Break the shop and the first incident opens by itself.
        </Empty>
      ) : (
        <>
          <div aria-hidden className={cx("hidden h-9 items-center gap-4 border-b px-6 text-xs text-ink-3 md:grid", COLUMNS)}>
            <span />
            <span>Id</span>
            <span>What happened</span>
            <span>Proven cause</span>
            <span>Time to cause</span>
            <span className="text-right">Opened</span>
          </div>
          <ul>
            {incidents.map((v) => {
              const cause = causeTitle(v);
              const took = timeToCause(v);
              const stopped = v.outcome === "open" && engine === "stopped";
              return (
                <li key={v.id} className="border-b">
                  <Link
                    href={`/app/incidents/${v.id}`}
                    className={cx("grid grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-4 py-3 transition-colors duration-(--fast) hover:bg-raised focus-visible:-outline-offset-2 sm:px-6 md:items-center md:gap-4 md:py-2.5", COLUMNS)}
                  >
                    <StatusIcon status={incidentStatus(v, stopped)} className="mt-[3px] md:mt-0" />
                    <Id className="max-md:order-3 max-md:text-right">{v.id}</Id>
                    <span className="min-w-0 max-md:order-2">
                      <span className="block truncate font-medium">{v.facts.title}</span>
                      <span className="block truncate text-xs text-ink-2">{symptom(v.facts.fingerprint)}</span>
                    </span>
                    <span className={cx("line-clamp-2 min-w-0 max-md:order-4 max-md:col-start-2 max-md:text-xs", cause ? "text-ink" : "text-ink-3")}>
                      {cause ?? (stopped ? "Engine stopped" : phaseNow(v))}
                    </span>
                    <span className="num text-xs text-ink-2 max-md:hidden">{took === null ? <span className="font-sans tracking-normal text-ink-3">Not proven</span> : duration(took)}</span>
                    <span className="num text-xs whitespace-nowrap text-ink-3 max-md:order-5 max-md:text-right md:text-right" title={clock(v.facts.openedAtWall)}>
                      {day(v.facts.openedAtWall)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
