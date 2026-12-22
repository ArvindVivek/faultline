"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "../classes";

export interface ProofCell {
  /** Its place in the staircase. The last cell of a row is that fault alone. */
  row: number;
  col: number;
  title: string;
  /** Was the full cause proven, before and after the fix? */
  before: boolean;
  after: boolean;
}
export interface ProofFacts {
  faults: string[];
  cells: ProofCell[];
  before: number;
  after: number;
}
type When = "before" | "after";

/** A few different breaks, so the broken tiles do not look stamped. In a 100 by 100 box. */
const CRACKS = ["M44 0L52 26L41 48L57 71L49 100", "M58 0L46 22L55 45L40 66L52 100", "M50 0L40 30L58 52L47 74L54 100", "M39 0L53 20L45 50L60 78L50 100"];

/** Counts up one at a time while the tiles close. */
function useCount(target: number) {
  const [n, setN] = useState(target);
  useEffect(() => {
    if (n === target) return;
    const t = setTimeout(() => setN((v) => v + Math.sign(target - v)), target > n ? 110 : 30);
    return () => clearTimeout(t);
  }, [n, target]);
  return n;
}

export function Proof({ facts }: { facts: ProofFacts }) {
  const [when, setWhen] = useState<When>("before");
  const [picked, setPicked] = useState<ProofCell | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const count = useCount(facts[when]);
  const total = facts.cells.length;

  // The first time the grid is on screen it plays once by itself.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        seen.disconnect();
        t = setTimeout(() => !touched.current && setWhen("after"), 1700);
      },
      { threshold: 0.45 },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      clearTimeout(t);
    };
  }, []);

  const broken = facts.cells.filter((c) => !c.before);
  return (
    <section id="proof" aria-labelledby="proof-title" className="lp-proof">
      <div className="lp-proof-inner">
        <div>
          <h2 id="proof-title" className="lp-heading font-display">
            Every outage you can build.
          </h2>
          <p className="mt-3 text-lg text-ink-2">Each fault in the demo shop, alone and in every pair.</p>
        </div>
        <div className="relative mt-8 lg:mt-10">
        <div className="lp-proof-score">
          <p className="lp-count font-display">
            <span className="tabular-nums">{count}</span>
            <span className="lp-count-of"> of {total} fully proven</span>
          </p>
          <div role="group" aria-label="Which run to show" className="lp-when">
            {(["before", "after"] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={when === w}
                onClick={() => {
                  touched.current = true;
                  setWhen(w);
                }}
              >
                {w === "before" ? "First run" : "After our fix"}
              </button>
            ))}
          </div>
        </div>

        <div ref={grid} role="img" aria-label={`${facts.before} of ${total} outages were fully proven in the first run, and ${facts.after} of ${total} after a fix.`} className="lp-stairs" onPointerLeave={() => setPicked(null)}>
          {facts.cells.map((c) => {
            const order = broken.indexOf(c);
            const whole = c[when];
            return (
              <span
                key={c.title}
                className="lp-tile"
                data-whole={whole}
                data-picked={picked === c}
                style={{ gridRow: c.row + 1, gridColumn: c.col + 1, "--wait": `${when === "after" && order >= 0 ? order * 110 : 0}ms`, "--in": `${(c.row + c.col) * 38}ms` } as CSSProperties}
                onPointerEnter={() => setPicked(c)}
                onPointerDown={() => setPicked(c)}
              >
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  <path d={CRACKS[(c.row * 3 + c.col) % CRACKS.length]} pathLength={1} vectorEffect="non-scaling-stroke" />
                </svg>
              </span>
            );
          })}
          {facts.faults.map((f, i) => (
            <span key={f} aria-hidden className={cx("lp-stair-name", i === facts.faults.length - 1 && "lp-stair-last")} style={{ gridRow: i + 1, gridColumn: i + 2 }}>
              {f}
            </span>
          ))}
        </div>
        </div>
        <p className="lp-proof-note" aria-live="off">
          {picked ? (
            <>
              <span className="text-ink">{picked.title}:</span> {picked[when] ? "cause fully proven" : "not fully proven"}
            </>
          ) : (
            "We found and fixed a flaw with this same set, so it shows coverage, not a score on new problems."
          )}
        </p>
      </div>
    </section>
  );
}
