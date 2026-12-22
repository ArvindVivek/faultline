"use client";

import { Boxes, CreditCard, Database, DoorOpen, Landmark, ShoppingCart, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import type { Gauge, NodeId, NodeStat } from "@/core/types";
import { NODE_LABEL, NODE_PLAIN, nodeState, pct, plural, speed, type NodeState } from "@/lib/format";
import { cx, Skeleton, StatusText } from "../ui";

export const NODE_ICON: Record<NodeId, LucideIcon> = {
  gateway: DoorOpen,
  cart: ShoppingCart,
  inventory: Boxes,
  payments: CreditCard,
  postgres: Database,
  bank: Landmark,
};

/** Centers in percent of the map: across for wide screens, down for phones. */
const WIDE: Record<NodeId, [number, number]> = {
  gateway: [13, 50],
  cart: [50, 16],
  inventory: [50, 50],
  payments: [50, 84],
  postgres: [87, 33],
  bank: [87, 84],
};
const TALL: Record<NodeId, [number, number]> = {
  gateway: [50, 15],
  cart: [17, 50],
  inventory: [50, 50],
  payments: [83, 50],
  postgres: [33, 86],
  bank: [83, 86],
};

const EDGES: [NodeId, NodeId][] = [
  ["gateway", "cart"],
  ["gateway", "inventory"],
  ["gateway", "payments"],
  ["cart", "postgres"],
  ["inventory", "postgres"],
  ["payments", "postgres"],
  ["payments", "bank"],
];

function curve([x1, y1]: [number, number], [x2, y2]: [number, number], tall: boolean): string {
  if (tall) {
    const m = (y1 + y2) / 2;
    return `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}`;
  }
  const m = (x1 + x2) / 2;
  return `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
}

function Edges({ stats, tall }: { stats: Partial<Record<NodeId, NodeStat>>; tall: boolean }) {
  const at = tall ? TALL : WIDE;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className={cx("absolute inset-0 size-full", tall ? "sm:hidden" : "hidden sm:block")}>
      {EDGES.map(([a, b]) => {
        const to = stats[b];
        const state = to ? nodeState(to) : "ok";
        const d = curve(at[a], at[b], tall);
        // Three speeds only, so a small change in traffic does not restart the motion.
        const rate = to?.callsPerSec ?? 0;
        const flow = rate > 25 ? "0.5s" : rate > 8 ? "0.8s" : "1.4s";
        return (
          <g key={`${a}-${b}`}>
            <path d={d} fill="none" strokeWidth="1.25" vectorEffect="non-scaling-stroke" className={state === "fail" ? "stroke-fail-line" : state === "slow" ? "stroke-wait-line" : "stroke-line-strong"} />
            {rate > 0 && (
              <path
                d={d}
                fill="none"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeDasharray="0.01 16"
                vectorEffect="non-scaling-stroke"
                style={{ "--flow": flow } as CSSProperties}
                className={cx("flow", state === "fail" ? "stroke-fail" : state === "slow" ? "stroke-wait" : "stroke-ink-3")}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

const WORD: Record<NodeState, string> = { ok: "Healthy", slow: "Slow", fail: "Failing" };

function pressure(node: NodeId, gauge: Gauge | null): string | null {
  if (!gauge) return null;
  if (node === "gateway") return `${Math.round(gauge.gatewayMemoryMb)} MB memory`;
  if (node === "cart" || node === "inventory" || node === "payments") return plural(gauge.pools[node], "database connection");
  return null;
}

function NodeCard({ id, stat, gauge, alarm }: { id: NodeId; stat: NodeStat | undefined; gauge: Gauge | null; alarm: boolean }) {
  const Icon = NODE_ICON[id];
  const state = stat ? nodeState(stat) : "ok";
  const extra = pressure(id, gauge);
  const [wx, wy] = WIDE[id];
  const [tx, ty] = TALL[id];
  return (
    <div
      title={NODE_PLAIN[id]}
      style={{ "--wx": `${wx}%`, "--wy": `${wy}%`, "--tx": `${tx}%`, "--ty": `${ty}%` } as CSSProperties}
      className={cx(
        "absolute top-(--ty) left-(--tx) w-[31%] -translate-1/2 rounded-lg border p-2 transition-colors duration-200 sm:top-(--wy) sm:left-(--wx) sm:w-[clamp(148px,25%,196px)] sm:px-3 sm:py-2.5 xl:max-2xl:px-2.5",
        state === "fail" ? "border-fail bg-[color-mix(in_oklab,var(--fail)_9%,var(--panel))]" : state === "slow" ? "border-wait-line bg-panel" : "border-line-strong bg-panel",
      )}
    >
      {alarm && (
        <>
          <span aria-hidden className="ring pointer-events-none absolute inset-0 rounded-lg border-2 border-fail" />
          <span aria-hidden className="pointer-events-none absolute -inset-5 -z-10 rounded-3xl bg-fail/20 blur-2xl" />
        </>
      )}
      <div className="flex items-center gap-2">
        <Icon size={15} strokeWidth={1.9} aria-hidden className={cx("hidden shrink-0 sm:block", state === "fail" ? "text-fail" : state === "slow" ? "text-wait" : "text-ink-3")} />
        <span className="min-w-0 truncate font-semibold">{NODE_LABEL[id]}</span>
        {stat && (
          <StatusText status={state} className="ml-auto text-2xs max-sm:hidden">
            <span className={state === "ok" ? "sr-only" : undefined}>{WORD[state]}</span>
          </StatusText>
        )}
      </div>
      {stat ? (
        <>
          <StatusText status={state} className="mt-0.5 text-2xs sm:hidden">
            {WORD[state]}
          </StatusText>
          <dl className="mt-1 flex flex-wrap items-baseline gap-x-3 text-xs sm:mt-1.5">
            <div className="flex gap-1">
              <dt className="sr-only">Speed</dt>
              <dd className="num whitespace-nowrap" title={`Usually ${speed(stat.baselineP95)}`}>
                {speed(stat.p95)}
              </dd>
            </div>
            <div>
              <dt className="sr-only">Errors</dt>
              <dd className={cx("whitespace-nowrap", state === "fail" ? "text-fail" : "text-ink-2")}>
                <span className="num">{pct(stat.errorRate)}</span> failing
              </dd>
            </div>
          </dl>
          {extra && <p className="mt-0.5 hidden truncate text-2xs text-ink-3 sm:block">{extra}</p>}
        </>
      ) : (
        <Skeleton className="mt-2 h-3 w-4/5" />
      )}
    </div>
  );
}

export function ServiceMap({ nodes, gauge, alarm = null }: { nodes: NodeStat[]; gauge: Gauge | null; /** The part the alarm points at. */ alarm?: NodeId | null }) {
  const stats: Partial<Record<NodeId, NodeStat>> = Object.fromEntries(nodes.map((n) => [n.node, n]));
  return (
    <div className="p-3 sm:px-6 sm:py-5">
      <div className="relative mx-auto h-[372px] max-w-[980px] sm:h-[352px] xl:h-[clamp(352px,calc(100dvh-440px),540px)]">
        <Edges stats={stats} tall />
        <Edges stats={stats} tall={false} />
        {(Object.keys(WIDE) as NodeId[]).map((id) => (
          <NodeCard key={id} id={id} stat={stats[id]} gauge={gauge} alarm={alarm === id} />
        ))}
      </div>
    </div>
  );
}
