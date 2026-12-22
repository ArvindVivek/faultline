import type { CSSProperties } from "react";
import { noise } from "../example/script";

const DEPLOY = 59;
const BREAK = 63;
const POINTS = 220;

/** A level line with a little life in it, then the break. In a 100 by 100 box. */
const LINE = Array.from({ length: POINTS + 1 }, (_, i) => {
  const x = (i / POINTS) * 100;
  const into = Math.max(0, Math.min(1, (x - BREAK) / 2.6));
  const y = 72 - into * 46 - (noise(i * 1.7) - 0.5) * (2.4 + into * 13);
  return { x, y };
});
const path = (points: { x: number; y: number }[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("");
const BEFORE = path(LINE.filter((p) => p.x <= BREAK));
const AFTER = path(LINE.filter((p) => p.x >= BREAK - 0.4));

/** The whole argument in one picture: a deploy, then a break. It is a drawing, not a measurement. */
export function HeroTrace() {
  return (
    <figure className="relative h-[210px] w-full overflow-hidden border-y bg-panel sm:h-[264px]" aria-label="A drawing of failed requests over time. The line is flat, a banner goes live, and seconds later the line jumps up.">
      <div className="absolute inset-y-0 right-0 bg-fail-soft" style={{ left: `${BREAK}%` }} aria-hidden />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
        <path d={BEFORE} pathLength={1} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-ink-2" />
        <path d={AFTER} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="draw-label stroke-fail" style={{ "--delay": "0.5s" } as CSSProperties} />
      </svg>
      <div className="absolute inset-y-0 border-l border-dashed border-ink-3" style={{ left: `${DEPLOY}%` }} aria-hidden>
        <div className="absolute top-5 right-3 w-max text-right sm:top-7">
          <div className="text-sm font-semibold sm:text-base">New banner goes live</div>
          <div className="text-xs text-ink-2 sm:text-sm">Looks guilty</div>
        </div>
      </div>
      <div className="draw-label absolute bottom-5 pl-4 sm:bottom-7" style={{ left: `${BREAK}%`, "--delay": "0.7s" } as CSSProperties} aria-hidden>
        <div className="text-sm font-semibold text-fail sm:text-base">Add to cart fails</div>
        <div className="text-xs text-ink-2 sm:text-sm">Seconds later</div>
      </div>
      <div className="absolute bottom-5 left-4 text-xs text-ink-3 sm:bottom-7 sm:left-[max(24px,calc((100vw-1120px)/2))]" aria-hidden>
        Failed requests, drawn as a sketch
      </div>
    </figure>
  );
}
