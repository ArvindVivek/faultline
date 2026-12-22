"use client";

import type { NodeId } from "@/core/types";
import { NODE_LABEL } from "@/lib/format";
import { NODE_ICON } from "../live/service-map";
import { cx } from "../ui";

/** Centers in a 300 by 190 drawing, the same layout as the live map. */
const AT: Record<NodeId, [number, number]> = { gateway: [42, 95], cart: [150, 28], inventory: [150, 95], payments: [150, 162], postgres: [258, 60], bank: [258, 162] };
const EDGES: [NodeId, NodeId][] = [["gateway", "cart"], ["gateway", "inventory"], ["gateway", "payments"], ["cart", "postgres"], ["inventory", "postgres"], ["payments", "postgres"], ["payments", "bank"]];

/** The shop in small. The parts this step reads or changes are lit, and dots run between them while it works. */
export function ShopMap({ look, broken, busy }: { look: NodeId[]; broken: NodeId | null; busy: boolean }) {
  const lit = new Set(look);
  return (
    <div className="relative mx-auto aspect-[300/190] w-full max-w-[320px]" role="img" aria-label={look.length ? `This step looks at ${look.map((n) => NODE_LABEL[n]).join(", ")}` : "The shop's services"}>
      <svg viewBox="0 0 300 190" aria-hidden className="absolute inset-0 size-full">
        {EDGES.map(([a, b]) => {
          const [[x1, y1], [x2, y2]] = [AT[a], AT[b]];
          const m = (x1 + x2) / 2;
          const d = `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
          const on = lit.has(a) && lit.has(b);
          return (
            <g key={`${a}-${b}`}>
              <path d={d} fill="none" className={cx("transition-colors duration-300", on ? "stroke-accent/50" : "stroke-line-strong")} />
              {on && busy && <path d={d} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="0.01 16" className="flow stroke-accent" />}
            </g>
          );
        })}
      </svg>
      {(Object.keys(AT) as NodeId[]).map((id) => {
        const Icon = NODE_ICON[id];
        return (
          <span
            key={id}
            aria-hidden
            className={cx("absolute flex h-7 -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-md border bg-panel px-2 text-2xs transition-colors duration-300", id === broken ? "border-fail-line text-fail" : lit.has(id) ? "border-accent/60 text-ink" : "border-line-strong text-ink-3")}
            style={{ left: `${AT[id][0] / 3}%`, top: `${AT[id][1] / 1.9}%` }}
          >
            <Icon size={12} /> {NODE_LABEL[id]}
          </span>
        );
      })}
    </div>
  );
}
