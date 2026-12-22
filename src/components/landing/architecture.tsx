import { Bot, Brain, Cpu, Database, FlaskConical, Link2, Server, Store } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cx } from "../classes";
import { Panel } from "../evidence/evidence";
import type { journalData } from "./data";
import { Section } from "./parts";

/**
 * The real parts and what travels between them, as docs/ARCHITECTURE.md describes them. On wide
 * screens the boxes sit on a fixed drawing of W by H and the lines are drawn under them. On small
 * screens the same boxes stack, and each one says in words what it sends.
 */
const W = 1168;
const H = 548;
const BROWSER = { x: 0, w: 836 };
const SERVER = { x: 900, w: 268 };

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const place = (b: Box, region: { x: number; w: number }): CSSProperties =>
  ({ "--x": `${((b.x - region.x) / region.w) * 100}%`, "--y": `${(b.y / H) * 100}%`, "--w": `${(b.w / region.w) * 100}%`, "--h": `${(b.h / H) * 100}%` }) as CSSProperties;

const SHOP: Box = { x: 24, y: 64, w: 204, h: 156 };
const MEMORY: Box = { x: 24, y: 384, w: 204, h: 140 };
const ENGINE: Box = { x: 340, y: 64, w: 188, h: 460 };
const LAB: Box = { x: 632, y: 64, w: 180, h: 156 };
const JOURNAL: Box = { x: 632, y: 384, w: 180, h: 140 };
const MODEL: Box = { x: 924, y: 64, w: 220, h: 112 };
const API: Box = { x: 924, y: 240, w: 220, h: 116 };
const STORE: Box = { x: 924, y: 420, w: 220, h: 104 };

/** One line of travel. `turn` is when its packet leaves, in steps of one incident. */
interface Wire {
  from: [number, number];
  to: [number, number];
  label: string;
  turn: number[];
}
const WIRES: Wire[] = [
  { from: [228, 116], to: [340, 116], label: "recorded outage", turn: [0] },
  { from: [528, 282], to: [924, 282], label: "evidence, in a fixed shape", turn: [1] },
  { from: [1010, 240], to: [1010, 176], label: "question", turn: [2] },
  { from: [1058, 176], to: [1058, 240], label: "answer", turn: [3] },
  { from: [1010, 356], to: [1010, 420], label: "set aside cost", turn: [2] },
  { from: [1058, 420], to: [1058, 356], label: "saved answers", turn: [3] },
  { from: [924, 324], to: [528, 324], label: "suspects, as ids and short text", turn: [4] },
  { from: [528, 116], to: [632, 116], label: "copies to run", turn: [5] },
  { from: [632, 176], to: [528, 176], label: "what failed", turn: [6] },
  { from: [528, 428], to: [632, 428], label: "every step", turn: [1, 4, 6, 8] },
  { from: [632, 486], to: [528, 486], label: "resume point", turn: [] },
  { from: [340, 176], to: [228, 176], label: "tested fix", turn: [7] },
  { from: [340, 428], to: [228, 428], label: "proven cause", turn: [8] },
  { from: [228, 486], to: [340, 486], label: "test this first", turn: [] },
];

function Wires() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="lp-wires">
      {WIRES.map((w) => {
        const [x1, y1] = w.from;
        const [x2, y2] = w.to;
        const flat = y1 === y2;
        const way = flat ? Math.sign(x2 - x1) : Math.sign(y2 - y1);
        const tip = flat ? `M${x2 - 6 * way} ${y2 - 4}L${x2 - 1 * way} ${y2}L${x2 - 6 * way} ${y2 + 4}` : `M${x2 - 4} ${y2 - 6 * way}L${x2} ${y2 - 1 * way}L${x2 + 4} ${y2 - 6 * way}`;
        return (
          <g key={w.label}>
            <path d={`M${x1} ${y1}L${x2} ${y2}`} className="stroke-line-strong" />
            <path d={tip} fill="none" className="stroke-ink-3" />
            {w.turn.map((t) => (
              <circle key={t} cx={x1} cy={y1} r="3" className="lp-packet" style={{ "--dx": `${x2 - x1}px`, "--dy": `${y2 - y1}px`, animationDelay: `${t * 0.9}s` } as CSSProperties} />
            ))}
            <text x={flat ? (x1 + x2) / 2 : x1 + (x1 < 1034 ? -8 : 8)} y={flat ? y1 - 8 : (y1 + y2) / 2 + 4} textAnchor={flat ? "middle" : x1 < 1034 ? "end" : "start"}>
              {w.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Part({ box, region, icon, name, kind, children, sends, className }: { box: Box; region: { x: number; w: number }; icon: ReactNode; name: string; kind: string; children: ReactNode; sends?: string; className?: string }) {
  return (
    <li className={cx("lp-part", className)} style={place(box, region)}>
      <h3 className="flex items-center gap-2 text-sm">
        <span aria-hidden className="text-ink-3">{icon}</span>
        {name}
      </h3>
      <p className="num text-2xs text-ink-3">{kind}</p>
      <div className="mt-2 text-xs text-ink-2">{children}</div>
      {sends && <p className="mt-2 border-t pt-2 text-xs text-ink-2 lg:hidden"><span className="text-ink-3">Sends</span> {sends}</p>}
    </li>
  );
}

const region = (r: { x: number; w: number }) => ({ "--x": `${(r.x / W) * 100}%`, "--w": `${(r.w / W) * 100}%` }) as CSSProperties;

export function Architecture({ journal }: { journal: ReturnType<typeof journalData> }) {
  return (
    <Section id="architecture" claim="It runs in your browser." line="Shop, database, experiments and record all live there. One server route talks to the AI.">
      <div className="lp-map">
        <Wires />
        <section aria-label="Your browser" className="lp-region" style={region(BROWSER)}>
          <p className="lp-region-name">Your browser</p>
          <ul>
            <Part box={SHOP} region={BROWSER} icon={<Store size={14} />} name="Live shop" kind="web worker" sends="the recorded outage to the engine">
              <p>4 services and endless shoppers on a repeatable clock.</p>
              <Postgres />
            </Part>
            <Part box={ENGINE} region={BROWSER} icon={<Cpu size={14} />} name="Engine" kind="web worker" sends="evidence to the server, copies to the lab, every step to the journal" className="lp-part-hub">
              <ol className="lp-hub">
                {["Investigate", "Rebuild the outage", "Test each suspect", "Decide, in code", "Test the fix", "Roll it out"].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </Part>
            <Part box={LAB} region={BROWSER} icon={<FlaskConical size={14} />} name="Experiment lab" kind="1 to 4 web workers" sends="what failed back to the engine">
              <p>Throwaway copies that replay the outage.</p>
              <Postgres />
            </Part>
            <Part box={MEMORY} region={BROWSER} icon={<Brain size={14} />} name="Memory" kind="IndexedDB" sends="the suspect to test first">
              <p>Causes proven before. A match is tested first, never trusted.</p>
            </Part>
            <Part box={JOURNAL} region={BROWSER} icon={<Link2 size={14} />} name="Journal" kind="IndexedDB" sends="the point to resume from">
              <p>One hashed row per step. Every screen is drawn from it.</p>
            </Part>
          </ul>
        </section>
        <section aria-label="Server" className="lp-region" style={region(SERVER)}>
          <p className="lp-region-name">Server</p>
          <ul>
            <Part box={MODEL} region={SERVER} icon={<Bot size={14} />} name="Claude" kind="Haiku 5.5, Opus 5.6">
              <p>Haiku investigates. Opus names the suspects.</p>
            </Part>
            <Part box={API} region={SERVER} icon={<Server size={14} />} name="/api/agent" kind="Next.js on Vercel" sends="suspects back to the engine, as ids and short text">
              <p>Refuses any request that is not in the exact shape.</p>
            </Part>
            <Part box={STORE} region={SERVER} icon={<Database size={14} />} name="Answers and budget" kind="Supabase Postgres">
              <p>Stops at $1 a day, $5 in total.</p>
            </Part>
          </ul>
        </section>
      </div>

      <div className="mt-6 grid items-start gap-x-10 gap-y-8 lg:mt-8 lg:grid-cols-12">
        <Panel className="lg:col-span-7" icon={<Link2 size={13} />} title={<>Journal of <span className="num text-ink">{journal.id}</span></>} meta={`last ${journal.rows.length} of ${journal.total} rows`}>
          <ol className="num py-1.5 text-xs">
            {journal.rows.map((r) => (
              <li key={r.seq} className="lp-row">
                <span className="text-ink-3">{r.seq}</span>
                <span className="text-ink-3 max-sm:hidden">{r.at}</span>
                <span className="min-w-0 truncate font-sans tracking-normal text-ink">{r.text}</span>
                <span className="text-ink-3 max-md:hidden">{r.prev}</span>
                <span className="text-accent">{r.hash}</span>
              </li>
            ))}
          </ol>
        </Panel>
        <dl className="space-y-5 text-base lg:col-span-5">
          {[
            ["Edits show.", "Each row holds the hash of the row before it, so editing a row, or taking one from the middle, breaks the chain."],
            ["Crashes cost nothing.", "Kill the engine and a new one carries on from the last row. No step runs twice."],
            ["AI is optional.", "Without a model, code tests the newest changes first, then combinations of them."],
          ].map(([name, text]) => (
            <div key={name}>
              <dt className="inline font-medium">{name}</dt> <dd className="inline text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}

function Postgres() {
  return (
    <p className="num mt-2.5 inline-flex h-6 items-center gap-1.5 rounded-sm border border-line-strong bg-canvas px-2 text-2xs text-ink">
      <Database size={11} aria-hidden className="text-accent" /> PGlite Postgres
    </p>
  );
}
