"use client";

import { ROUTES, type Health, type RouteId } from "@/core/types";
import { useRouteHistory } from "@/lib/faultline-context";
import { ERROR_LABEL, pct, ROUTE_LABEL, speed } from "@/lib/format";
import { MAX_ERROR_RATE } from "@/core/shop/health";
import { Sparkline } from "../charts";
import { cx, Skeleton, StatusIcon } from "../ui";

const WHAT: Record<RouteId, string> = {
  browse: "Looking at products",
  add_to_cart: "Picking something",
  checkout: "Paying",
};

/** Above this a page is plainly slow; it also sets the top of the speed chart. */
const SLOW_MS = 1200;

export function RouteRows({ health, compact = false }: { health: Health | null; compact?: boolean }) {
  const history = useRouteHistory();
  return (
    <ul>
      {ROUTES.map((id) => {
        const r = health?.routes.find((x) => x.route === id);
        const slowOnly = r?.failing === true && r.errorRate < 0.05;
        const points = history.flatMap((h) => {
          const v = h.routes[id];
          return v ? [{ at: h.at, v: slowOnly ? v.p95 : v.errorRate }] : [];
        });
        return (
          <li key={id} className={cx("flex items-center border-b last:border-b-0", compact ? "h-12 gap-x-2.5" : "min-h-14 gap-x-4 px-4 py-2 sm:px-6")}>
            <StatusIcon status={!r ? "idle" : r.failing ? "fail" : "ok"} />
            <div className={compact ? "w-[72px] shrink-0" : "w-24 shrink-0 sm:w-36"}>
              <div className="font-medium">{ROUTE_LABEL[id]}</div>
              {!compact && <div className="text-xs text-ink-3 max-sm:hidden">{WHAT[id]}</div>}
            </div>
            <div className="min-w-0 flex-1">
              {r ? <Sparkline points={points} max={slowOnly ? SLOW_MS : 0.6} tone={r.failing ? "fail" : points.some((p) => p.v >= MAX_ERROR_RATE) ? "past" : "ok"} className={cx("w-full", compact ? "h-5" : "h-7")} /> : <Skeleton className="h-3 w-full" />}
            </div>
            {r && (
              <div className={cx("shrink-0 text-right", compact ? "w-[66px]" : "w-24 sm:w-60")}>
                <div className={cx("text-xs", r.failing && !slowOnly ? "font-medium text-fail" : "text-ink-2")}>
                  <span className="num">{pct(r.errorRate)}</span> failing
                </div>
                <div className={cx("text-xs", slowOnly ? "font-medium text-fail" : "text-ink-3")}>
                  <span className="num">{speed(r.p95)}</span>
                  {!compact && r.failing && r.topError && <span className="hidden sm:inline"> · {ERROR_LABEL[r.topError]}</span>}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
