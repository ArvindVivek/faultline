"use client";

import { X } from "lucide-react";
import { useState } from "react";
import type { LiveRequest, LiveTick } from "@/core/types";
import { ERROR_LABEL, NODE_LABEL, ROUTE_LABEL, shopTime } from "@/lib/format";
import { TraceView } from "../evidence/evidence";
import { Button, cx, Skeleton } from "../ui";

const TABS = [
  { id: "trace", label: "Trace" },
  { id: "logs", label: "Logs" },
  { id: "database", label: "Database" },
] as const;

/** The same three sources the investigators query, live: one request, the logs and Postgres. */
export function Telemetry({ tick, picked, onClear }: { tick: LiveTick | null; picked: LiveRequest | null; onClear: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("trace");
  const now = picked ? "trace" : tab;
  return (
    <section aria-label="Telemetry" className="border-t">
      <div role="tablist" aria-label="Telemetry" className="flex h-10 items-stretch gap-1 border-b px-2 sm:px-4">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={now === t.id} onClick={() => { onClear(); setTab(t.id); }} className={cx("-mb-px flex items-center gap-1.5 border-b-2 px-2 text-sm", now === t.id ? "border-ink font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
            {t.label}
            {t.id === "logs" && tick && tick.logs.length > 0 && <span className="num text-2xs text-fail">{tick.logs.length}</span>}
          </button>
        ))}
        {picked && (
          <Button look="quiet" onClick={onClear} className="ml-auto self-center">
            <X size={13} aria-hidden /> Back to live
          </Button>
        )}
      </div>
      <div className="min-h-[268px] px-4 py-4 sm:px-6">
        {!tick ? <Skeleton className="h-40 w-full" /> : now === "trace" ? <LiveTrace request={picked ?? tick.sample} pinned={picked !== null} /> : now === "logs" ? <Logs tick={tick} /> : <Database tick={tick} />}
      </div>
    </section>
  );
}

function LiveTrace({ request: r, pinned }: { request: LiveRequest | null; pinned: boolean }) {
  if (!r) return <p className="text-ink-2">Waiting for the first request.</p>;
  return (
    <>
      <p className="mb-2.5 text-xs text-ink-2">
        <span className="font-medium text-ink">{ROUTE_LABEL[r.route]}</span>, {r.ok ? "answered" : r.error ? ERROR_LABEL[r.error].toLowerCase() : "failed"}. {pinned ? "You picked this request." : "A recent request, step by step. Failed ones come first."}
      </p>
      <TraceView key={r.id} trace={{ id: String(r.id), ms: r.ms, ok: r.ok, error: r.error ?? null, at: r.failedAt ?? null, spans: r.spans.map((s) => ({ ...s, error: s.error ?? null })), more: r.moreSpans ? `and ${r.moreSpans} more steps like these` : null }} />
    </>
  );
}

function Logs({ tick }: { tick: LiveTick }) {
  if (tick.logs.length === 0) return <p className="text-ink-2">No warnings or errors in the last 40 seconds.</p>;
  return (
    <ol className="num text-xs leading-5">
      {[...tick.logs].reverse().map((l) => (
        <li key={l.id} className="flex gap-3">
          <span className="w-9 shrink-0 text-ink-3">{shopTime(l.at)}</span>
          <span className={cx("w-10 shrink-0", l.level === "error" ? "text-fail" : l.level === "warn" ? "text-wait" : "text-ink-3")}>{l.level}</span>
          <span className="w-[74px] shrink-0 text-ink-2">{l.service}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{l.text}</span>
        </li>
      ))}
    </ol>
  );
}

function Database({ tick }: { tick: LiveTick }) {
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <h3 className="mb-2.5 text-xs font-medium text-ink-2">Connections in use</h3>
        <dl className="space-y-3 text-xs">
          {(["cart", "inventory", "payments"] as const).map((s) => {
            const used = tick.gauge.pools[s];
            const size = tick.poolSizes[s];
            const full = used >= size;
            return (
              <div key={s} className="grid grid-cols-[72px_1fr_48px] items-center gap-3">
                <dt>{NODE_LABEL[s]}</dt>
                <dd aria-hidden className="h-1.5 overflow-hidden rounded-full bg-press">
                  <span className={cx("block h-full rounded-full transition-[width] duration-300", full ? "bg-fail" : "bg-accent")} style={{ width: `${Math.min(100, (used / Math.max(1, size)) * 100)}%` }} />
                </dd>
                <dd className={cx("num text-right", full ? "text-fail" : "text-ink-2")}>{used} / {size}</dd>
              </div>
            );
          })}
        </dl>
      </div>
      <div className="min-w-0">
        <h3 className="mb-1 text-xs font-medium text-ink-2">Queries, with the plan Postgres chose</h3>
        <ul className="divide-y text-xs">
          {tick.queries.map((q) => {
            const heavy = q.pages > q.baselinePages * 3;
            return (
              <li key={q.name} className="grid grid-cols-[1fr_auto] gap-x-4 py-1.5">
                <span className="num min-w-0 truncate">{q.name}</span>
                <span className={cx("num text-right", heavy ? "text-fail" : "text-ink-2")}>{q.pages} pages{heavy && `, normal ${q.baselinePages}`}</span>
                <span className="col-span-2 min-w-0 truncate text-ink-3">{q.plan}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
