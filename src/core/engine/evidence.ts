import type { AgentId, Fingerprint, LogLine, RequestRecord, RouteId, ToolCall } from "../types";
import { MAX_ERROR_RATE, p95 } from "../shop/health";
import type { Capture } from "../shop/live";

/**
 * Turns an incident capture into the small, plain evidence each investigator sees, and runs
 * the lookups they ask for. Text typed by customers is never included: see `gate.ts`.
 */

export type Investigator = Extract<AgentId, "traces" | "data" | "changes">;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const sec = (ms: number) => Math.round(ms / 100) / 10;

export function symptom(f: Fingerprint): string {
  return f.kind === "errors"
    ? `${pct(f.errorRate)} of ${f.route} requests fail with ${f.error}`
    : `${f.route} is slow: the slowest 5% take ${f.p95} ms or more`;
}

export function changeList(c: Capture): string[] {
  return c.facts.changes.map((x) => `${x.id} at ${sec(x.at)} s, ${x.origin === "outside" ? "outside" : "by the team"}, ${x.service}: ${x.title}`);
}

export interface Brief {
  symptom: string;
  alarmAt: string;
  overview: string[];
  tools: { tool: string; does: string; targets: string[] }[];
}

export function brief(who: Investigator, c: Capture): Brief {
  const base = { symptom: symptom(c.facts.fingerprint), alarmAt: `${sec(c.facts.detectedAt)} s` };
  const routes = c.facts.health.routes.map(
    (r) =>
      `${r.route}: ${r.requests} requests in the last 8 s, ${pct(r.errorRate)} errors${r.topError ? ` (mostly ${r.topError})` : ""}, slowest 5% ${r.p95} ms (normal ${normalP95(c, r.route)} ms)`,
  );
  if (who === "traces") {
    return {
      ...base,
      overview: [
        ...routes,
        ...c.facts.nodes.map((n) => `${n.node}: ${n.callsPerSec} calls per second, ${pct(n.errorRate)} errors, slowest 5% ${n.p95} ms (normal ${n.baselineP95} ms)`),
      ],
      tools: [
        { tool: "failing_request", does: "One failing or slow request, step by step", targets: c.facts.health.routes.map((r) => r.route) },
        { tool: "over_time", does: "Errors and speed of a page, second by second", targets: c.facts.health.routes.map((r) => r.route) },
        { tool: "logs", does: "Recent warnings and errors from a service", targets: ["gateway", "cart", "inventory", "payments"] },
      ],
    };
  }
  if (who === "data") {
    return {
      ...base,
      overview: [
        ...c.queries.map((q) => `query ${q.name}: reads ${q.pages} pages (normal ${q.baselinePages})`),
        "Pool sizes and use are available through the connections tool.",
      ],
      tools: [
        { tool: "query_plan", does: "How Postgres runs a query and what it reads", targets: c.queries.map((q) => q.name) },
        { tool: "connections", does: "Connections in use over time for a service", targets: ["cart", "inventory", "payments"] },
        { tool: "memory", does: "Gateway memory over time", targets: ["gateway"] },
      ],
    };
  }
  return {
    ...base,
    overview: changeList(c),
    tools: [
      { tool: "read_change", does: "The code or setting difference of a change", targets: c.facts.changes.map((x) => x.id) },
      { tool: "around_change", does: "Health just before and just after a change", targets: c.facts.changes.map((x) => x.id) },
    ],
  };
}

/** Runs one allowed lookup. The gate has already checked the tool and target. */
export function lookup(c: Capture, tool: string, target: string): string {
  switch (tool) {
    case "failing_request":
      return failingRequest(c, target as RouteId);
    case "over_time":
      return overTime(c.records.filter((r) => r.route === target), c.facts.tapeEnd);
    case "logs":
      return logs(c.logs.filter((l) => l.service === target));
    case "query_plan": {
      const q = c.queries.find((x) => x.name === target)!;
      return `${q.sql}\nPlan: ${q.plan}\nReads ${q.pages} pages, normal is ${q.baselinePages}.`;
    }
    case "connections":
      return every2s(c, (g) => g.pools[target as "cart"]) + ` (in use, sampled every 2 s from ${sec(c.gauges[0]?.at ?? 0)} s)`;
    case "memory":
      return every2s(c, (g) => g.gatewayMemoryMb) + " (MB, sampled every 2 s, limit 512)";
    case "read_change":
      return c.facts.changes.find((x) => x.id === target)!.diff;
    case "around_change": {
      const at = c.facts.changes.find((x) => x.id === target)!.at;
      return `4 s before: ${summary(c.records.filter((r) => r.end > at - 4000 && r.end <= at))}\n4 s after: ${summary(c.records.filter((r) => r.end > at && r.end <= at + 4000))}`;
    }
    default:
      return "Unknown lookup.";
  }
}

function normalP95(c: Capture, route: RouteId): number {
  return c.facts.baseline.routes.find((r) => r.route === route)?.p95 ?? 0;
}

function failingRequest(c: Capture, route: RouteId): string {
  const own = c.records.filter((r) => r.route === route && r.end > c.facts.detectedAt - 4000);
  const failed = own.filter((r) => !r.ok);
  const pick = failed.length / Math.max(1, own.length) >= MAX_ERROR_RATE ? failed[0] : [...own].sort((a, b) => b.end - b.at - (a.end - a.at))[0];
  if (!pick) return "No requests on this page in the window.";
  const steps = pick.spans.slice(0, 14).map((s) => `  +${Math.round(s.start - pick.at)} ms ${s.node} ${s.op}: ${Math.round(s.ms)} ms${s.error ? ` ${s.error}` : ""}`);
  const more = pick.spans.length > 14 ? [`  and ${pick.spans.length - 14} more steps like these`] : [];
  return [`trace:${pick.id} took ${Math.round(pick.end - pick.at)} ms, ${pick.ok ? "succeeded" : `failed with ${pick.error} at ${pick.failedAt}`}`, ...steps, ...more].join("\n");
}

function overTime(records: RequestRecord[], until: number): string {
  const out: string[] = [];
  for (let t = Math.max(0, until - 24_000); t < until; t += 3000) out.push(`${sec(t)}-${sec(t + 3000)} s: ${summary(records.filter((r) => r.end > t && r.end <= t + 3000))}`);
  return out.join("\n");
}

function summary(records: RequestRecord[]): string {
  if (records.length === 0) return "no requests";
  return `${records.length} requests, ${pct(records.filter((r) => !r.ok).length / records.length)} errors, slowest 5% ${p95(records.map((r) => r.end - r.at))} ms`;
}

function every2s(c: Capture, read: (g: Capture["gauges"][number]) => number): string {
  return c.gauges.filter((_, i) => i % 2 === 0).map(read).join(", ");
}

function logs(lines: LogLine[]): string {
  const useful = lines.filter((l) => l.level !== "info" || l.customerText).slice(-60);
  const counts = new Map<string, number>();
  for (const l of useful) {
    const shown = l.customerText ? `${l.text.replace(/\d+/g, "N")} [customer text withheld, ${l.customerText.length} characters]` : l.text;
    counts.set(shown, (counts.get(shown) ?? 0) + 1);
  }
  return [...counts].map(([t, n]) => `${n}x ${t}`).join("\n") || "No warnings or errors.";
}

export const asToolCall = (tool: string, target: string, result: string): ToolCall => ({ tool, args: { target }, result });
