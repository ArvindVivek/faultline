import type { ErrorCode, Fingerprint, Health, RequestRecord, RouteHealth, RouteId } from "../types";
import { ROUTES } from "../types";

/** A route is failing above either line. Normal is about 0% errors and under 350 ms. */
export const MAX_ERROR_RATE = 0.15;
export const MAX_P95_MS = 900;
/** Long enough to hold several checkouts, short enough to react quickly. */
export const WINDOW_MS = 8000;
const MIN_REQUESTS = 5;

export function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!);
}

/** Health over the window ending at `to`, counting requests by when they finished. */
export function measureHealth(records: RequestRecord[], to: number, window = WINDOW_MS): Health {
  const from = Math.max(0, to - window);
  const recent = records.filter((r) => r.end > from && r.end <= to);
  const routes = ROUTES.map((route) => routeHealth(route, recent.filter((r) => r.route === route)));
  return { from, to, failing: routes.some((r) => r.failing), routes };
}

function routeHealth(route: RouteId, records: RequestRecord[]): RouteHealth {
  const errors = records.filter((r) => !r.ok);
  const counts = new Map<ErrorCode, number>();
  for (const r of errors) if (r.error) counts.set(r.error, (counts.get(r.error) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  const errorRate = records.length ? Math.round((errors.length / records.length) * 1000) / 1000 : 0;
  const speed = p95(records.map((r) => r.end - r.at));
  return {
    route,
    requests: records.length,
    errorRate,
    p95: speed,
    topError: top,
    failing: records.length >= MIN_REQUESTS && (errorRate >= MAX_ERROR_RATE || speed > MAX_P95_MS),
  };
}

/** The worst failing route, described well enough to recognize the same failure elsewhere. */
export function fingerprint(h: Health): Fingerprint | null {
  const failing = h.routes.filter((r) => r.failing);
  if (failing.length === 0) return null;
  const worst = failing.sort((a, b) => b.errorRate - a.errorRate || b.p95 - a.p95)[0]!;
  const errors = worst.errorRate >= MAX_ERROR_RATE;
  return {
    route: worst.route,
    kind: errors ? "errors" : "slow",
    error: errors ? worst.topError : null,
    errorRate: worst.errorRate,
    p95: worst.p95,
  };
}

/** Same route, same kind of failure, similar size. */
export function sameFailure(a: Fingerprint | null, b: Fingerprint | null): boolean {
  if (!a || !b) return false;
  return a.route === b.route && a.kind === b.kind && a.error === b.error && Math.abs(a.errorRate - b.errorRate) <= 0.25;
}
