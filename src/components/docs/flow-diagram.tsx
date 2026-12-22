import { Fragment } from "react";
import { cx } from "../classes";

type Lane = "ai" | "code" | "person";
const LANES: { id: Lane; name: string }[] = [
  { id: "ai", name: "AI" },
  { id: "code", name: "Code" },
  { id: "person", name: "Person" },
];
const STEPS: { lane: Lane; lines: [string, string]; full: string }[] = [
  { lane: "ai", lines: ["Read the", "evidence"], full: "Three investigators read the evidence" },
  { lane: "ai", lines: ["Suggest up", "to 3 causes"], full: "The Lead suggests up to three causes" },
  { lane: "code", lines: ["Rebuild and", "experiment"], full: "The outage is rebuilt and every cause is tested" },
  { lane: "ai", lines: ["Pick extra", "tests"], full: "The Skeptic picks extra tests" },
  { lane: "code", lines: ["Decide", "the cause"], full: "Fixed rules decide the cause" },
  { lane: "code", lines: ["Test repair", "on a copy"], full: "The repair is tested on failing copies" },
  { lane: "person", lines: ["Approve", "if risky"], full: "A person approves risky repairs" },
  { lane: "code", lines: ["Roll out or", "undo"], full: "The repair goes to 10%, 50%, 100%, or is undone" },
];

const LEFT = 50;
const STEP = 94;
const W = 72;
const H = 40;
const ROW = 66;
const x = (i: number) => LEFT + i * STEP;
const y = (lane: Lane) => 13 + LANES.findIndex((l) => l.id === lane) * ROW;

/** Who does what, from alarm to recovery. The lane is the point: only the code lane decides. */
export function FlowDiagram() {
  const width = LEFT + STEPS.length * STEP - (STEP - W) + 1;
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${ROW * 3}`} role="img" aria-label={STEPS.map((s) => s.full).join(". ")} className="hidden w-full md:block">
        <defs>
          <marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M1 1L7 4L1 7" fill="none" className="stroke-ink-3" strokeWidth="1.4" />
          </marker>
        </defs>
        {LANES.map((l, i) => (
          <g key={l.id}>
            {i > 0 && <line x1="0" x2={width} y1={i * ROW} y2={i * ROW} className="stroke-line" />}
            <text x="0" y={i * ROW + ROW / 2 + 4} className="fill-ink-3 text-[11px] font-medium">
              {l.name}
            </text>
          </g>
        ))}
        {STEPS.map((s, i) => {
          const next = STEPS[i + 1];
          if (!next) return null;
          const x1 = x(i) + W;
          const x2 = x(i + 1);
          const y1 = y(s.lane) + H / 2;
          const y2 = y(next.lane) + H / 2;
          const m = (x1 + x2) / 2;
          return <path key={i} d={y1 === y2 ? `M${x1} ${y1}H${x2 - 1}` : `M${x1} ${y1}H${m}V${y2}H${x2 - 1}`} fill="none" markerEnd="url(#tip)" className="stroke-ink-3" strokeWidth="1.2" />;
        })}
        {STEPS.map((s, i) => {
          const decides = i === 4;
          return (
            <g key={s.full}>
              <rect x={x(i)} y={y(s.lane)} width={W} height={H} rx="5" className={decides ? "fill-ink" : "fill-raised stroke-line-strong"} />
              {s.lines.map((line, n) => (
                <text key={line} x={x(i) + W / 2} y={y(s.lane) + 17 + n * 13.5} textAnchor="middle" className={cx("text-[11px] font-medium", decides ? "fill-canvas" : "fill-ink")}>
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
      <ol className="divide-y border-y md:hidden">
        {STEPS.map((s, i) => (
          <Fragment key={s.full}>
            <li className="flex gap-3 py-2.5">
              <span className="num w-4 shrink-0 text-xs text-ink-3">{i + 1}</span>
              <span className="min-w-0 flex-1">{s.full}</span>
              <span className="shrink-0 text-xs text-ink-3">{LANES.find((l) => l.id === s.lane)?.name}</span>
            </li>
          </Fragment>
        ))}
      </ol>
      <figcaption className="mt-2 text-xs text-ink-3">AI suggests and picks. Only code decides what the cause is.</figcaption>
    </figure>
  );
}
