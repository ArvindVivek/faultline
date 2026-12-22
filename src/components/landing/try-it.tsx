"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "../classes";
import { setPlay } from "./stage-store";

export type Suspect = "banner" | "coupon";
/** One recorded copy: the share of all requests that failed in each second. */
export interface Recording {
  failed: boolean;
  series: number[];
}
export interface TryFacts {
  untouched: Recording;
  without: Record<Suspect, Recording>;
  /** Seconds between the change going live and the alarm. */
  before: Record<Suspect, string>;
}

const NAME: Record<Suspect, string> = { banner: "Holiday banner", coupon: "Coupon check" };
/** How long a replay takes on screen. The recording itself covers 24 seconds of shop time. */
const REPLAY_MS = 3600;
const W = 240;
const H = 44;

function Trace({ run, until }: { run: Recording; until: number }) {
  const n = run.series.length;
  const shown = Math.max(1, Math.round(until * n));
  const y = (v: number) => H - 5 - v * (H - 10) * 2.4;
  const points = run.series.slice(0, shown).map((v, i) => [((i + 0.5) / n) * W, y(v)] as const);
  const first = run.series.findIndex((v) => v > 0);
  const path = (p: readonly (readonly [number, number])[]) => p.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("");
  const good = first < 0 ? points : points.slice(0, first);
  const bad = first < 0 ? [] : points.slice(Math.max(0, first - 1));
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-14 w-full overflow-visible" aria-hidden>
      <path d={`M0 ${y(0)}H${W}`} className="stroke-line-strong" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      <path d={path(good)} fill="none" className="stroke-ok" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={path(bad)} fill="none" className="stroke-fail" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {last && until < 1 && <path d={`M${last[0]} 0V${H}`} className="stroke-ink-3" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Leave one change out of a copy and watch what happens. Every result here is a recorded run. */
export function TryIt({ facts }: { facts: TryFacts }) {
  const [pick, setPick] = useState<Suspect | null>(null);
  const [until, setUntil] = useState(1);
  const [tried, setTried] = useState<Suspect[]>([]);
  const raf = useRef(0);

  const run = pick ? facts.without[pick] : facts.untouched;
  const done = until >= 1;
  const failingNow = (r: Recording, share: number) => r.series.slice(0, Math.round(share * r.series.length)).some((v) => v > 0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const show = (gone: Suspect | null, broken: boolean) => setPlay({ gone, broken });
  const start = (s: Suspect) => {
    cancelAnimationFrame(raf.current);
    const rec = facts.without[s];
    const finish = () => {
      setUntil(1);
      setTried((t) => (t.includes(s) ? t : [...t, s]));
      show(s, rec.failed);
    };
    setPick(s);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    // A fresh copy starts healthy, exactly like the recording, and then either breaks or does not.
    setUntil(0);
    show(s, false);
    let from = 0;
    const tick = (t: number) => {
      // The change needs a moment to lift off before the clock starts.
      from ||= t + 700;
      const share = Math.min(1, Math.max(0, (t - from) / REPLAY_MS));
      if (share >= 1) return finish();
      setUntil(share);
      show(s, failingNow(rec, share));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const reset = () => {
    cancelAnimationFrame(raf.current);
    setPick(null);
    setUntil(1);
    show(null, facts.untouched.failed);
  };

  const headline = !pick ? ["The last change gets blamed.", "Test it."] : !done ? [`A fresh copy, without the ${pick === "banner" ? "banner" : "coupon check"}.`, "Watch it."] : run.failed ? ["Still broken.", "The banner is innocent."] : ["Healthy.", "It was the coupon check."];
  const state = done ? (run.failed ? "fail" : "ok") : failingNow(run, until) ? "fail" : "wait";

  return (
    <section id="try" aria-labelledby="try-title" className="lp-try">
      <h2 id="try-title" aria-live="polite" className="lp-heading font-display">
        <span key={headline.join()} className="lp-swap">
          {headline[0]} <span className="block">{headline[1]}</span>
        </span>
      </h2>

      {(["banner", "coupon"] as const).map((s) => (
        <button key={s} type="button" aria-pressed={pick === s} onClick={() => start(s)} className={cx("lp-choice", s === "banner" ? "lp-choice-left" : "lp-choice-right", done && pick !== null && pick !== s && !tried.includes(s) && "lp-choice-next")}>
          <span className="font-display text-[17px] leading-6 font-semibold sm:text-xl">{NAME[s]}</span>
          <span className="text-sm text-ink-2">Live {facts.before[s]} seconds before the alarm</span>
          <span className="lp-choice-act">{pick === s ? (done ? "Left out" : "Leaving it out") : "Leave it out"}</span>
        </button>
      ))}

      <div className="lp-trace">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-ink-2">Failing requests, recorded run</span>
          <span className={cx("font-medium", state === "fail" ? "text-fail" : state === "ok" ? "text-ok" : "text-ink")}>{state === "fail" ? "Failing" : state === "ok" ? "Healthy" : "Healthy so far"}</span>
        </div>
        <Trace run={run} until={until} />
        <button type="button" onClick={reset} disabled={!pick} className="lp-reset">
          <RotateCcw size={15} aria-hidden /> Put both back
        </button>
      </div>
    </section>
  );
}
