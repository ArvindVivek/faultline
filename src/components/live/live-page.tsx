"use client";

import { Info, X, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Change, LiveRequest, LiveTick } from "@/core/types";
import { useFaultline, useStory } from "@/lib/faultline-context";
import { brokenNode, changeKind, ERROR_LABEL, NODE_LABEL, ROUTE_LABEL, shopSentence, shopTime, speed } from "@/lib/format";
import { Explained } from "../explained";
import { BootNote } from "../shell";
import { useShell } from "../shell-context";
import { Button, buttonClass, cx, Id, Kbd, Skeleton, StatusIcon, Tag } from "../ui";
import { RouteRows } from "./route-rows";
import { Alarm } from "./alarm";
import { ServiceMap } from "./service-map";
import { Telemetry } from "./telemetry";

/** News from the engine that is not an incident. It leaves when closed, or when the next outage starts. */
function Notice({ text }: { text: string }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div role="status" className="enter flex items-center gap-3 border-b bg-panel px-4 py-2 sm:px-6">
      <Info size={15} aria-hidden className="shrink-0 text-ink-2" />
      <p className="min-w-0 flex-1">{text}</p>
      <Button look="quiet" aria-label="Close this notice" onClick={() => setOpen(false)} className="w-7 shrink-0 px-0!">
        <X size={15} aria-hidden />
      </Button>
    </div>
  );
}

export function LivePage() {
  const { tick, breaking, status, statusNote, active } = useFaultline();
  const { openBreak } = useShell();
  const { story, full } = useStory();
  const [picked, setPicked] = useState<LiveRequest | null>(null);
  // The alarm is news until its investigation has been opened.
  const fresh = active && story.id !== active.id ? (full.find((v) => v.id === active.id) ?? null) : null;
  return (
    <>
      {fresh ? <Alarm key={fresh.id} view={fresh} /> :
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b px-4 py-4 sm:px-6">
        <div className="min-h-[50px] min-w-0">
          {tick ? (
            <>
              <h1 className="flex items-center gap-2 text-xl">
                <StatusIcon status={tick.health.failing ? "fail" : "ok"} size={18} />
                {shopSentence(tick.health)}
              </h1>
              <p className="mt-0.5 text-ink-2" role="status">
                {breaking
                  ? "The outage is starting. Watch the map. The alarm rings when enough requests fail."
                  : tick.canaryPercent > 0 && tick.canaryPercent < 100
                    ? `A repair is running on ${tick.canaryPercent}% of traffic.`
                    : tick.health.failing
                      ? "Real requests are failing in this tab right now."
                      : "A small online shop is running in this tab, with real requests and a real database."}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl">Starting the shop</h1>
              <div className="mt-0.5">
                <BootNote />
              </div>
            </>
          )}
        </div>
        {active ? (
          <Link href={`/app/incidents/${active.id}`} className={buttonClass("primary", "lg")}>
            Continue the investigation
          </Link>
        ) : (
          <Button look="primary" size="lg" onClick={openBreak} disabled={status !== "ready" || breaking}>
            {breaking ? <StatusIcon status="running" className="text-canvas" /> : <Zap size={15} aria-hidden />}
            {breaking ? "Breaking" : "Break the shop"}
            {!breaking && <Kbd className="ml-1 border-black/25 bg-transparent! text-canvas! max-md:hidden">B</Kbd>}
          </Button>
        )}
      </header>}
      {status === "ready" && statusNote && <Notice key={statusNote} text={statusNote} />}

      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 xl:border-r">
          <section aria-label="Service map" className="border-b">
            <ServiceMap nodes={tick?.nodes ?? []} gauge={tick?.gauge ?? null} alarm={active && full[0] ? brokenNode(full[0]) : null} />
            <p className="px-4 pb-3 text-xs text-ink-3 sm:px-6">Times show how long the slowest 5% of requests take. Dots are requests on the move.</p>
          </section>
          <section aria-label="What shoppers can do">
            <RouteRows health={tick?.health ?? null} />
          </section>
          <Telemetry tick={tick} picked={picked} onClear={() => setPicked(null)} />
        </div>
        <div className="grid min-w-0 content-start border-t md:max-xl:grid-cols-2 xl:border-t-0">
          <Changes changes={tick?.changes ?? null} />
          <Requests tick={tick} picked={picked?.id ?? null} onPick={setPicked} />
        </div>
      </div>
    </>
  );
}

function SideHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex h-10 items-center justify-between gap-3 border-b px-4 sm:px-6 xl:px-4">
      <h2 className="text-sm">{title}</h2>
      {note && <span className="text-xs text-ink-3">{note}</span>}
    </div>
  );
}

function Changes({ changes }: { changes: Change[] | null }) {
  return (
    <section className="min-h-[168px] border-b md:max-xl:border-r md:max-xl:border-b-0">
      <SideHead title="Recent changes" note="Newest first" />
      {!changes && (
        <div className="space-y-3 p-4">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      )}
      {changes?.length === 0 && <p className="px-4 py-4 text-ink-2 sm:px-6 xl:px-4">Nothing has changed since the shop started.</p>}
      <ol>
        {[...(changes ?? [])].reverse().map((c) => (
          <li key={c.id} className="enter flex items-start gap-3 border-b px-4 py-2.5 last:border-b-0 sm:px-6 xl:px-4">
            <Id className="w-9 shrink-0 pt-px">{shopTime(c.at)}</Id>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                <Explained text={c.title} />
              </span>
              <span className="text-xs text-ink-2">{NODE_LABEL[c.service]}</span>
            </span>
            <Tag>{changeKind(c.op)}</Tag>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Requests({ tick, picked, onPick }: { tick: LiveTick | null; picked: number | null; onPick: (r: LiveRequest) => void }) {
  return (
    <section>
      <SideHead title="Recent requests" note={tick ? "Live" : undefined} />
      <ol className="py-1.5">
        {!tick &&
          Array.from({ length: 10 }, (_, i) => (
            <li key={i} className="flex h-7 items-center px-4">
              <Skeleton className="h-3 w-full" />
            </li>
          ))}
        {tick?.recent.slice(-12).reverse().map((r) => (
          <li key={r.id}>
            <button type="button" aria-pressed={picked === r.id} title="Show this request step by step" onClick={() => onPick(r)} className={cx("tap flex h-7 w-full items-center gap-2.5 px-4 text-left text-xs hover:bg-hover sm:px-6 xl:px-4", picked === r.id && "bg-hover")}>
            <StatusIcon status={r.ok ? "ok" : "fail"} size={12} />
            <span className="w-[74px] shrink-0">{ROUTE_LABEL[r.route]}</span>
            <span className={cx("min-w-0 flex-1 truncate", r.ok ? "text-ink-3" : "text-fail")}>{r.error ? ERROR_LABEL[r.error] : r.ok ? "Done" : "Failed"}</span>
            <span className="num shrink-0 text-ink-2">{speed(r.ms)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
