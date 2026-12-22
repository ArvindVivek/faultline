"use client";

import { useState, type PointerEvent } from "react";
import type { Fingerprint, RunResult } from "@/core/types";
import { shopTime } from "@/lib/format";
import { cx } from "./ui";

export interface Point {
  at: number;
  v: number;
}

/** Maps points into a 100 by 100 box. The box is stretched to fit, so strokes must not scale. */
function path(points: Point[], from: number, to: number, max: number): string {
  const span = Math.max(1, to - from);
  return points
    .map((p, i) => `${i ? "L" : "M"}${(((p.at - from) / span) * 100).toFixed(2)} ${(97 - Math.min(1, p.v / max) * 94).toFixed(2)}`)
    .join("");
}

/** A line with no axes, for one glance. The number beside it carries the reading. */
export function Sparkline({ points, max, tone, className }: { points: Point[]; max: number; tone: "ok" | "fail" | "slow"; className?: string }) {
  const first = points[0];
  const last = points.at(-1);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className={cx("block overflow-visible", className)}>
      <path d="M0 97H100" className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {first && last && points.length > 1 && (
        <path
          d={path(points, first.at, last.at, max)}
          fill="none"
          strokeWidth="1.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className={tone === "ok" ? "stroke-ok" : tone === "fail" ? "stroke-fail" : "stroke-wait"}
        />
      )}
    </svg>
  );
}

/** What went wrong decides what the small charts draw: failed requests, or slowness. */
export function runPoints(run: RunResult, kind: Fingerprint["kind"]): Point[] {
  return run.series.map((s) => ({ at: s.at, v: kind === "slow" ? s.p95 : s.errorRate }));
}

/**
 * One copy of the shop as one small line. Flat and green is healthy; stepped up and red is
 * failing. When a copy has two halves, each half takes its own color.
 */
export function RunTrace({ run, kind, max, className }: { run: RunResult; kind: Fingerprint["kind"]; max: number; className?: string }) {
  const points = runPoints(run, kind);
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const cut = run.midFailed === undefined ? points.length : Math.floor(points.length / 2);
  const parts: { points: Point[]; failed: boolean }[] =
    run.midFailed === undefined
      ? [{ points, failed: run.failed }]
      : [
          { points: points.slice(0, cut + 1), failed: run.midFailed },
          { points: points.slice(cut), failed: run.failed },
        ];
  const middle = points[cut];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className={cx("block overflow-visible", className)}>
      <path d="M0 98H100" className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {parts.length > 1 && middle && (
        <path d="M50 0V100" className="stroke-line-strong" strokeWidth="1" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
      )}
      {parts.map((p, i) => {
        const d = path(p.points, first.at, last.at, max);
        const a = p.points[0];
        const b = p.points.at(-1);
        if (!a || !b) return null;
        const x = (at: number) => (((at - first.at) / Math.max(1, last.at - first.at)) * 100).toFixed(2);
        return (
          <g key={i}>
            <path d={`${d}L${x(b.at)} 98L${x(a.at)} 98Z`} className={p.failed ? "fill-fail-soft" : "fill-ok-soft"} />
            <path d={d} fill="none" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className={p.failed ? "stroke-fail" : "stroke-ok"} />
          </g>
        );
      })}
    </svg>
  );
}

/** A full chart with a scale, a time axis and a reading under the pointer. */
export function LineChart({
  title,
  points,
  max,
  format,
  tone,
  split,
  splitLabel,
}: {
  title: string;
  points: Point[];
  max: number;
  format: (v: number) => string;
  tone: "ok" | "fail";
  /** Marks where the second half begins. */
  split?: number;
  splitLabel?: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const span = Math.max(1, last.at - first.at);
  const picked = at === null ? null : (points[at] ?? null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setAt(Math.round(share * (points.length - 1)));
  };
  return (
    <figure>
      <figcaption className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium">{title}</span>
        <span className="num text-xs text-ink-2">{picked ? `${format(picked.v)} at ${shopTime(picked.at)}` : `up to ${format(Math.max(...points.map((p) => p.v)))}`}</span>
      </figcaption>
      <div className="relative h-24 touch-pan-y rounded-sm border bg-canvas" onPointerMove={move} onPointerLeave={() => setAt(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${title}, highest ${format(Math.max(...points.map((p) => p.v)))}`} className="absolute inset-0 size-full">
          <path d="M0 50H100" className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={path(points, first.at, last.at, max)} fill="none" strokeWidth="1.7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className={tone === "fail" ? "stroke-fail" : "stroke-ok"} />
        </svg>
        {split !== undefined && (
          <div className="absolute inset-y-0 border-l border-dashed border-line-strong" style={{ left: `${((split - first.at) / span) * 100}%` }}>
            <span className="absolute top-1 left-1.5 text-2xs whitespace-nowrap text-ink-2">{splitLabel}</span>
          </div>
        )}
        {picked && <div className="absolute inset-y-0 w-px bg-ink-3" style={{ left: `${((picked.at - first.at) / span) * 100}%` }} />}
      </div>
      <div className="num mt-1 flex justify-between text-2xs text-ink-3">
        <span>{shopTime(first.at)}</span>
        <span>{shopTime(last.at)}</span>
      </div>
    </figure>
  );
}
