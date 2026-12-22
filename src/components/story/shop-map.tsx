"use client";

import type { NodeId } from "@/core/types";
import { NODE_LABEL } from "@/lib/format";
import { NODE_ICON } from "../live/service-map";
import { cx } from "../ui";

/** Centers in a 600 by 190 drawing, the same layout as the live map. */
const AT: Record<NodeId, [number, number]> = { gateway: [60, 95], cart: [300, 28], inventory: [300, 95], payments: [300, 162], postgres: [540, 55], bank: [540, 162] };
const EDGES: [NodeId, NodeId][] = [["gateway", "cart"], ["gateway", "inventory"], ["gateway", "payments"], ["cart", "postgres"], ["inventory", "postgres"], ["payments", "postgres"], ["payments", "bank"]];

/** The shop in small, with the parts an agent is looking at lit up. */
export function ShopMap({ look, broken, busy }: { look: NodeId[]; broken: NodeId | null; busy: boolean }) {
  const lit = new Set(look);
  return (
    <div className="relative mx-auto aspect-[600/190] w-full max-w-[640px]">
      <svg viewBox="0 0 600 190" aria-hidden className="absolute inset-0 size-full">
        {EDGES.map(([a, b]) => {
          const [[x1, y1], [x2, y2]] = [AT[a], AT[b]];
          const m = (x1 + x2) / 2;
          const d = `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
          const on = lit.has(a) && lit.has(b);
          return (
            <g key={`${a}-${b}`}>
              <path d={d} fill="none" strokeWidth="1.4" className={on ? "stroke-accent/50" : "stroke-line-strong"} />
              {on && <path d={d} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.01 16" className={cx("stroke-accent", busy && "flow")} />}
            </g>
          );
        })}
      </svg>
      {(Object.keys(AT) as NodeId[]).map((id) => {
        const Icon = NODE_ICON[id];
        const on = lit.has(id);
        return (
          <span key={id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${AT[id][0] / 6}%`, top: `${AT[id][1] / 1.9}%` }}>
            {on && busy && <span aria-hidden className="ring absolute inset-0 rounded-xl border-2 border-accent" />}
            <span className={cx("relative flex h-9 items-center gap-2 rounded-xl border bg-panel px-2.5 transition-colors duration-500 sm:h-10 sm:px-3.5", on ? "border-accent text-ink" : "border-line-strong text-ink-3", id === broken && "border-fail text-fail")}>
              <Icon size={16} aria-hidden /> <span className="text-xs sm:text-sm">{NODE_LABEL[id]}</span>
            </span>
          </span>
        );
      })}
    </div>
  );
}
