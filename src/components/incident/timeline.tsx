"use client";

import { ChevronRight } from "lucide-react";
import { MAX_ERROR_RATE, MAX_P95_MS } from "@/core/shop/health";
import type { Change, IncidentView } from "@/core/types";
import { changeKind, NODE_LABEL, provenTheory, sameSet, shopTime } from "@/lib/format";
import { Explained } from "../explained";
import { cx, Diff, Id, StatusIcon, Tag } from "../ui";

export interface Reading {
  at: number;
  errorRate: number;
  p95: number;
}

type Mark = "proven" | "ruled_out" | "not_proven" | null;

function markOf(view: IncidentView, change: Change): Mark {
  const proven = provenTheory(view);
  if (proven?.verdict?.status === "proven" && proven.verdict.cause.includes(change.id)) return "proven";
  const own = view.theories.find((t) => sameSet(t.suspects, [change.id]));
  return own?.verdict && own.verdict.status !== "proven" ? own.verdict.status : null;
}

function gap(ms: number): string {
  const s = Math.abs(ms) / 1000;
  return s < 1 ? "under a second" : `${s < 10 ? Math.round(s * 10) / 10 : Math.round(s)} s`;
}

/** Shop time from left to right: every change as a pin, and the point where the shop starts to fail. */
export function Timeline({ view, live }: { view: IncidentView; live?: Reading[] }) {
  const { changes, tapeEnd, detectedAt, fingerprint } = view.facts;
  const rebuilt = view.runs.find((r) => r.spec.arm === "untouched" && r.result)?.result?.series;
  const readings = (rebuilt ?? live ?? []).filter((r) => r.at <= tapeEnd);
  const slow = fingerprint.kind === "slow";
  const value = (r: Reading) => (slow ? r.p95 : r.errorRate);
  const top = Math.max(slow ? MAX_P95_MS * 1.4 : 0.5, ...readings.map(value));
  const line = slow ? MAX_P95_MS : MAX_ERROR_RATE;
  // The first bad second after which most seconds stay bad.
  const begins = readings.find((r, i) => value(r) >= line && readings.slice(i, i + 4).filter((x) => value(x) >= line).length >= Math.min(3, readings.length - i))?.at ?? null;
  const failsAt = Math.min(begins ?? detectedAt, detectedAt);
  // With no clear start in the readings, the mark is the alarm, and it says so.
  const isAlarm = failsAt === detectedAt;
  const x = (at: number) => Math.min(100, Math.max(0, (at / tapeEnd) * 100));
  const latest = [...changes].reverse().find((c) => c.at <= failsAt) ?? null;
  const d = readings.map((r, i) => `${i ? "L" : "M"}${x(r.at).toFixed(2)} ${(100 - (value(r) / top) * 92).toFixed(2)}`).join("");
  const first = readings[0];
  const last = readings.at(-1);

  const latestMark = latest && markOf(view, latest);
  const cleared = latest && provenTheory(view) && latestMark !== "proven";

  return (
    <div>
      <div className="overflow-hidden rounded-md border bg-canvas">
        <div className="relative h-[152px]" role="img" aria-label={`${isAlarm ? "The alarm rings" : "The shop starts failing"} at ${shopTime(failsAt)}. ${latest ? `The last change before that was ${latest.title}.` : ""}`}>
          <div className="absolute inset-y-0 right-0 bg-fail-soft" style={{ left: `${x(failsAt)}%` }} />
          <div className="absolute inset-x-0 top-16 bottom-0">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="size-full">
              {first && last && (
                <>
                  <path d={`${d}L${x(last.at)} 100L${x(first.at)} 100Z`} className="fill-white/[0.04]" />
                  <path d={d} fill="none" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-ink-2" />
                </>
              )}
            </svg>
          </div>
          <div className="absolute inset-y-0 w-px bg-fail" style={{ left: `${x(failsAt)}%` }} />
          {/* A row of its own above the pins, so it can never cover one. */}
          <span className="absolute top-1.5 text-2xs font-medium whitespace-nowrap text-fail" style={x(failsAt) > 60 ? { right: 8 } : { left: `calc(${x(failsAt)}% + 8px)` }}>
            <span className="max-sm:hidden">{isAlarm ? "Alarm" : "Starts failing"}</span>
            <span className="sm:hidden">{isAlarm ? "Alarm" : "Fails"}</span> at {shopTime(failsAt)}
          </span>
          {changes.map((c, i) => {
            const before = changes[i - 1];
            const near = before !== undefined && x(c.at) - x(before.at) < 7;
            const mark = markOf(view, c);
            return (
              <div key={c.id} className="absolute top-7 bottom-0 w-0 border-l border-dashed border-line-strong" style={{ left: `${x(c.at)}%` }}>
                <span
                  className={cx(
                    "num absolute flex h-5 items-center rounded-sm border px-1.5 text-2xs whitespace-nowrap",
                    x(c.at) > 90 ? "right-0" : "-left-px",
                    near ? "top-6" : "top-0",
                    mark === "proven" ? "border-ink bg-ink text-canvas" : mark === "ruled_out" ? "border-line-strong bg-raised text-ink-3 line-through" : "border-line-strong bg-raised text-ink",
                  )}
                >
                  {c.id}
                </span>
              </div>
            );
          })}
        </div>
        <div className="num flex justify-between border-t px-2 py-1 text-2xs text-ink-3">
          <span>0:00</span>
          <span className="font-sans tracking-normal">{slow ? "Line: speed of the slowest 5%, all pages" : "Line: share of requests failing, all pages"}</span>
          <span>{shopTime(tapeEnd)}</span>
        </div>
      </div>

      <ol className="mt-1">
        {changes.map((c) => {
          const mark = markOf(view, c);
          const before = failsAt - c.at;
          return (
            <li key={c.id} className="border-b last:border-b-0">
              <details className="group">
                <summary className="tap flex list-none flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                  <ChevronRight size={13} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-(--fast) group-open:rotate-90" />
                  <Id className="w-6 text-ink">{c.id}</Id>
                  <span className={cx("min-w-0 flex-1 basis-40 font-medium", mark === "ruled_out" && "text-ink-2")}>
                    <Explained text={c.title} />
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 max-sm:w-full max-sm:pl-[25px]">
                    <span className="text-xs text-ink-3">
                      {changeKind(c.op)}
                      {c.op.t !== "traffic" && c.op.t !== "bank" && `, ${NODE_LABEL[c.service]}`}
                    </span>
                    <span className={cx("text-xs", c === latest && !cleared && !mark ? "font-medium text-wait" : "text-ink-2")}>
                      {before >= 0 ? `${gap(before)} before` : `${gap(before)} after`}
                      {c === latest && !cleared && !mark && ". Looks guilty"}
                    </span>
                    {mark === "proven" && <Tag solid>Proven cause</Tag>}
                    {mark === "ruled_out" && <Tag>Ruled out</Tag>}
                    {mark === "not_proven" && <Tag>Not proven</Tag>}
                  </span>
                </summary>
                <div className="pb-3 pl-[25px]">
                  <Diff text={c.diff} label={c.origin === "outside" ? "Measured from outside. Nobody on the team made this change." : "What changed"} />
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      {cleared && (
        <p className="enter mt-3 flex items-start gap-2 rounded-md border bg-panel px-3 py-2.5">
          <StatusIcon status="ok" className="mt-[3px]" />
          <span>
            <span className="font-medium">&ldquo;
              <Explained text={latest.title} />
              &rdquo; looked guilty and was not.</span> <span className="text-ink-2">It happened {gap(failsAt - latest.at)} before the failure, but it is not part of the proven cause.</span>
          </span>
        </p>
      )}
    </div>
  );
}
