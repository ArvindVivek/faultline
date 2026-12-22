import "server-only";
import { z } from "zod";
import type { StepId } from "@/agents/contracts";
import lessons from "@/data/lessons.json";

/**
 * Exactly what the engine sends for each step, and nothing else. The evidence itself is text from
 * the visitor's browser and cannot be fully checked here, so the caps in `store.ts` are what limit
 * misuse. This keeps the endpoint from accepting an ordinary chat request.
 */
const symptom = z.string().regex(/^(\d{1,3}% of (browse|add_to_cart|checkout) requests fail with [A-Z_]{3,30}|(browse|add_to_cart|checkout) is slow: the slowest 5% take \d+ ms or more)$/);
const changeId = z.string().regex(/^c\d{1,2}$/);
const change = z.string().max(160).regex(/^c\d{1,2} at [\d.]+ s, (outside|by the team), [a-z ]{3,20}: /);
const changes = z.array(change).min(1).max(10);
const alarmAt = z.string().regex(/^[\d.]+ s$/);
const overview = z.array(z.string().max(220)).max(20);
const tool = z.enum(["failing_request", "over_time", "logs", "query_plan", "connections", "memory", "read_change", "around_change"]);
const target = z.string().regex(/^[a-z0-9_]{1,40}$/);
const suspects = z.array(changeId).min(1).max(5);

const look = z.strictObject({ symptom, alarmAt, overview, tools: z.array(z.strictObject({ tool, does: z.string().max(80), targets: z.array(target).max(12) })).max(4) });
const report = z.strictObject({ symptom, alarmAt, overview, lookups: z.array(z.strictObject({ tool, target, result: z.string().max(3500) })).max(4) });

export const INPUTS: Record<StepId, z.ZodType> = {
  "traces.look": look,
  "data.look": look,
  "changes.look": look,
  "traces.report": report,
  "data.report": report,
  "changes.report": report,
  "lead.theories": z.strictObject({
    symptom,
    alarmAtSeconds: z.number(),
    changes,
    findings: z.array(z.strictObject({ text: z.string().max(400), evidence: z.array(z.string().max(300)).max(20), confidence: z.enum(["low", "medium", "high"]) })).max(9),
    lessons: z.array(z.string()).refine((l) => l.every((x) => (lessons as string[]).includes(x))),
  }),
  "lead.revise": z.strictObject({
    symptom,
    changes,
    results: z.array(z.strictObject({ suspects, withoutThem: z.string().max(90), onTheirOwn: z.string().max(90), verdict: z.string().max(200) })).max(6),
  }),
  "skeptic.tests": z.strictObject({
    symptom,
    theory: z.strictObject({ claim: z.string().max(500), suspects }),
    changes,
    tests: z.array(z.strictObject({ id: z.string().regex(/^[a-z0-9_]{1,40}$/), does: z.string().max(160) })).max(12),
  }),
  "fixer.order": z.strictObject({
    symptom,
    provenCause: z.array(z.string().max(160).regex(/^c\d{1,2}: /)).min(1).max(5),
    options: z
      .array(z.strictObject({ id: z.string().regex(/^r\d{1,2}$/), title: z.string().max(260), why: z.string().max(200), risk: z.enum(["low", "high"]), riskReason: z.string().max(260), undo: z.string().max(260) }))
      .max(8),
  }),
};
