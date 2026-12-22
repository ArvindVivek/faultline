import type { CSSProperties } from "react";
import { cx } from "../classes";
import styles from "./diagram.module.css";

/**
 * The parts of Faultline and what moves between them. Every name on it is a real worker, table,
 * message or function. Wide screens get one drawing and narrow ones another, so the text is never
 * shrunk. No "use client": the packets move with CSS alone.
 */

interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  /** The file or address, in the small mono line. */
  at: string;
  lines: string[];
}
interface Wire {
  from: [number, number];
  to: [number, number];
  label?: string;
  /** Where the label sits. Without it: above the middle of the wire. */
  labelAt?: [number, number];
  anchor?: "start" | "middle" | "end";
  /** Packets run both ways when something comes back. */
  back?: boolean;
}
interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
}
interface Drawing {
  w: number;
  h: number;
  frames: Frame[];
  parts: Part[];
  wires: Wire[];
}

const APP = { name: "App", at: "main thread, React", lines: ["Draws every screen from", "the journal rows"] };
const SHOP = { name: "Shop simulator", at: "shop.worker.js", lines: ["4 services, endless shoppers", "PGlite Postgres", "Alarm, traces, logs, pools"] };
const LAB = { name: "Experiment workers", at: "lab.worker.js, 1 to 4", lines: ["Fresh PGlite for every copy", "Replays the real requests"] };
const STORE = { name: "IndexedDB", at: "database faultline", lines: ["rows: hash-chained journal", "captures: evidence", "memory: proven causes"] };
const ROUTE = { name: "/api/agent", at: "Next.js route on Vercel", lines: ["Same origin, 14,200 characters", "Exact input shape per step", "Saved answer, else budget check"] };
const SPEND = { name: "Supabase Postgres", at: "schema faultline", lines: ["ai_answers: saved answers", "ai_spend: money used"] };
const MODEL = { name: "Claude", at: "Anthropic API", lines: ["Haiku 5.5: read, pick, order", "Opus 5.6: name suspects"] };

const WIDE: Drawing = {
  w: 1100,
  h: 460,
  frames: [
    { x: 0, y: 0, w: 780, h: 460, name: "Your browser" },
    { x: 846, y: 0, w: 254, h: 460, name: "Server" },
  ],
  parts: [
    { x: 16, y: 184, w: 160, h: 92, ...APP },
    { x: 262, y: 40, w: 196, h: 112, ...SHOP },
    { x: 262, y: 184, w: 196, h: 92, ...LAB },
    { x: 262, y: 316, w: 196, h: 112, ...STORE },
    { x: 556, y: 40, w: 208, h: 388, name: "Engine", at: "engine.worker.js", lines: [] },
    { x: 862, y: 40, w: 222, h: 112, ...ROUTE },
    { x: 862, y: 204, w: 222, h: 92, ...MODEL },
    { x: 862, y: 336, w: 222, h: 92, ...SPEND },
  ],
  wires: [
    { from: [262, 96], to: [96, 184], label: "health, 1/s", labelAt: [160, 118], anchor: "middle" },
    { from: [262, 372], to: [96, 276], label: "evidence, rows", labelAt: [146, 352], anchor: "middle", back: true },
    { from: [556, 96], to: [458, 96], label: "canary, undo", back: true },
    { from: [556, 230], to: [458, 230], label: "RunSpec", back: true },
    { from: [556, 372], to: [458, 372], label: "append row", back: true },
    { from: [764, 96], to: [862, 96], label: "step, input", labelAt: [813, 88], back: true },
    { from: [973, 152], to: [973, 204], label: "messages", labelAt: [983, 182], anchor: "start", back: true },
  ],
};

/** What the engine does, in order, and who does it. Shown inside its box on wide screens. */
const STEPS: { name: string; by: "AI" | "Code" }[] = [
  { name: "Hide customer text", by: "Code" },
  { name: "Rebuild the outage", by: "Code" },
  { name: "Recall from memory", by: "Code" },
  { name: "Investigate", by: "AI" },
  { name: "Name suspects", by: "AI" },
  { name: "Gate every answer", by: "Code" },
  { name: "Run experiments", by: "Code" },
  { name: "Pick extra tests", by: "AI" },
  { name: "decideCause()", by: "Code" },
  { name: "Order the repairs", by: "AI" },
  { name: "Test the repair", by: "Code" },
  { name: "Roll out 10, 50, 100%", by: "Code" },
];

const TALL: Drawing = {
  w: 358,
  h: 846,
  frames: [
    { x: 0, y: 0, w: 358, h: 560, name: "Your browser" },
    { x: 0, y: 596, w: 358, h: 250, name: "Server" },
  ],
  parts: [
    { x: 10, y: 34, w: 132, h: 112, ...APP, lines: ["Draws screens", "from the rows"] },
    { x: 176, y: 34, w: 172, h: 112, ...SHOP, lines: ["4 services, shoppers", "PGlite Postgres", "Traces, logs, pools"] },
    { x: 10, y: 194, w: 338, h: 188, name: "Engine", at: "engine.worker.js", lines: [] },
    { x: 10, y: 430, w: 156, h: 112, ...LAB, name: "Experiments", at: "lab.worker.js x 1-4", lines: ["Fresh PGlite", "Same requests"] },
    { x: 192, y: 430, w: 156, h: 112, ...STORE, lines: ["rows: journal", "captures: evidence", "memory: causes"] },
    { x: 10, y: 630, w: 338, h: 92, ...ROUTE, lines: ["Checks origin, size and exact shape", "Saved answer, else budget check"] },
    { x: 10, y: 764, w: 156, h: 72, ...MODEL, lines: ["Haiku 5.5, Opus 5.6"] },
    { x: 192, y: 764, w: 156, h: 72, ...SPEND, name: "Supabase", lines: ["answers, spend"] },
  ],
  wires: [
    { from: [176, 90], to: [142, 90] },
    { from: [262, 194], to: [262, 146], label: "canary, undo", labelAt: [254, 174], anchor: "end", back: true },
    { from: [88, 382], to: [88, 430], label: "RunSpec", labelAt: [80, 411], anchor: "end", back: true },
    { from: [270, 382], to: [270, 430], label: "append row", labelAt: [278, 411], anchor: "start", back: true },
    { from: [179, 382], to: [179, 630], label: "step, input", labelAt: [187, 584], anchor: "start", back: true },
    { from: [88, 722], to: [88, 764], label: "messages", labelAt: [96, 747], anchor: "start", back: true },
    { from: [270, 722], to: [270, 764], label: "reserve", labelAt: [278, 747], anchor: "start", back: true },
  ],
};

const SUMMARY =
  "In your browser: the shop simulator sends its health and the evidence to the app, which keeps the evidence in IndexedDB. The engine reads it there, sends experiments to the experiment workers, writes journal rows to IndexedDB, and applies repairs to the shop. For AI steps the engine calls the server route, which checks the request, looks for a saved answer in Supabase, checks the budget, and calls Claude.";

export function SystemDiagram() {
  return (
    <>
      <Draw d={WIDE} className="hidden max-w-[1240px] xl:block" />
      <Draw d={TALL} className="mx-auto max-w-[440px] xl:hidden" tall />
    </>
  );
}

const MONO = "fill-ink-3 font-mono text-[10.5px]";

function Draw({ d, className, tall = false }: { d: Drawing; className?: string; tall?: boolean }) {
  return (
    <svg viewBox={`0 0 ${d.w} ${d.h}`} role="img" aria-label={SUMMARY} className={cx("h-auto w-full", className)}>
      {d.frames.map((f) => (
        <g key={f.name}>
          <rect x={f.x + 0.5} y={f.y + 0.5} width={f.w - 1} height={f.h - 1} rx="8" className="fill-panel stroke-line-strong" strokeDasharray="3 4" />
          <text x={f.x + 14} y={f.y + 24} className="fill-ink-2 text-[12px] font-medium">
            {f.name}
          </text>
        </g>
      ))}
      {d.wires.map((w, i) => (
        <Line key={i} w={w} i={i} />
      ))}
      {!tall && <SpendWire />}
      {d.parts.map((p) => (
        <Box key={p.name} p={p} tall={tall} />
      ))}
      {/* Drawn last, with a dark edge, so a label stays readable where a line passes near it. */}
      {d.wires.map((w, i) => w.label && <Label key={i} w={w} />)}
    </svg>
  );
}

function Label({ w }: { w: Wire }) {
  const [x, y] = w.labelAt ?? [(w.from[0] + w.to[0]) / 2, w.from[1] - 8];
  return (
    <text x={x} y={y} textAnchor={w.anchor ?? "middle"} className="fill-ink-2 stroke-panel font-mono text-[10.5px] [paint-order:stroke]" strokeWidth="4">
      {w.label}
    </text>
  );
}

function Line({ w, i }: { w: Wire; i: number }) {
  return (
    <g>
      <line x1={w.from[0]} y1={w.from[1]} x2={w.to[0]} y2={w.to[1]} className="stroke-ink-3/60" strokeWidth="1.2" />
      <Packet from={w.from} to={w.to} wait={(i * 0.7) % 4} />
      {w.back && <Packet from={w.to} to={w.from} wait={((i * 0.7) % 4) + 2.2} answer />}
    </g>
  );
}

function Packet({ from, to, wait, answer = false }: { from: [number, number]; to: [number, number]; wait: number; answer?: boolean }) {
  const style = { "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px`, "--long": "4.4s", "--wait-for": `${wait}s` } as CSSProperties;
  return <rect x={from[0] - 3} y={from[1] - 3} width="6" height="6" rx="1.5" className={cx(styles.packet, answer ? "fill-ink-2" : "fill-accent")} style={style} />;
}

/** The route's own way to the database runs past the model, along the inside of the frame. */
function SpendWire() {
  return (
    <g>
      <path d="M862 128H854V382H862" fill="none" className="stroke-ink-3/60" strokeWidth="1.2" />
      <Packet from={[854, 128]} to={[854, 382]} wait={1.2} />
      <Packet from={[854, 382]} to={[854, 128]} wait={3.4} answer />
    </g>
  );
}

function Box({ p, tall }: { p: Part; tall: boolean }) {
  const engine = p.name === "Engine";
  return (
    <g>
      <rect x={p.x + 0.5} y={p.y + 0.5} width={p.w - 1} height={p.h - 1} rx="6" className={cx("fill-raised", engine ? "stroke-accent/50" : "stroke-line-strong")} />
      <text x={p.x + 12} y={p.y + 22} className="fill-ink text-[13px] font-medium">
        {p.name}
      </text>
      <text x={p.x + 12} y={p.y + 38} className={MONO}>
        {p.at}
      </text>
      {p.lines.map((l, i) => (
        <text key={l} x={p.x + 12} y={p.y + 58 + i * 17} className="fill-ink-2 text-[11.5px]">
          {l}
        </text>
      ))}
      {engine && STEPS.map((s, i) => <Step key={s.name} s={s} n={i} p={p} tall={tall} />)}
    </g>
  );
}

function Step({ s, n, p, tall }: { s: (typeof STEPS)[number]; n: number; p: Part; tall: boolean }) {
  const rows = tall ? STEPS.length / 2 : STEPS.length;
  const wide = tall ? p.w / 2 : p.w;
  const x = p.x + Math.floor(n / rows) * wide;
  const y = p.y + (tall ? 62 : 68) + (n % rows) * (tall ? 21 : 26.5);
  return (
    <g>
      <text x={x + 12} y={y} className="fill-ink-2 text-[11.5px]">
        {s.name}
      </text>
      <text x={x + wide - 12} y={y} textAnchor="end" className={cx("font-mono text-[10.5px]", s.by === "AI" ? "fill-accent" : "fill-ink-3")}>
        {s.by}
      </text>
    </g>
  );
}
