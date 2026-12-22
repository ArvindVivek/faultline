import { z } from "zod";
import type { AgentId } from "../core/types";

/**
 * What each agent must hand back. The same schemas shape Claude's output on the server, check
 * recorded answers, and reject anything malformed. Agents can only return ids and short text.
 */

/** Part of every saved-answer key: raise it when a prompt or schema changes. */
export const PROMPT_VERSION = 2;

const text = z.string();
const confidence = z.enum(["low", "medium", "high"]);

export const LookupsOutput = z.object({
  lookups: z.array(z.object({ tool: text, target: text })),
});
export const FindingsOutput = z.object({
  summary: text,
  findings: z.array(z.object({ text, evidence: z.array(text), confidence })),
});
export const TheoriesOutput = z.object({
  summary: text,
  theories: z.array(z.object({ suspects: z.array(text), claim: text, prediction: text })),
});
export const SkepticOutput = z.object({
  summary: text,
  tests: z.array(z.object({ id: text, why: text })),
});
export const FixerOutput = z.object({
  summary: text,
  order: z.array(text),
});

export const STEPS = {
  "traces.look": { agent: "traces", schema: LookupsOutput },
  "traces.report": { agent: "traces", schema: FindingsOutput },
  "data.look": { agent: "data", schema: LookupsOutput },
  "data.report": { agent: "data", schema: FindingsOutput },
  "changes.look": { agent: "changes", schema: LookupsOutput },
  "changes.report": { agent: "changes", schema: FindingsOutput },
  "lead.theories": { agent: "lead", schema: TheoriesOutput },
  "lead.revise": { agent: "lead_revised", schema: TheoriesOutput },
  "skeptic.tests": { agent: "skeptic", schema: SkepticOutput },
  "fixer.order": { agent: "fixer", schema: FixerOutput },
} as const satisfies Record<string, { agent: AgentId; schema: z.ZodType }>;

export type StepId = keyof typeof STEPS;
export type StepOutput<S extends StepId> = z.infer<(typeof STEPS)[S]["schema"]>;
export const STEP_IDS = Object.keys(STEPS) as StepId[];

/** One line per role decides which model it uses. Reading is cheap; forming theories is not. */
export const MODELS: Record<AgentId, "claude-haiku-5-5" | "claude-opus-5-6"> = {
  traces: "claude-haiku-5-5",
  data: "claude-haiku-5-5",
  changes: "claude-haiku-5-5",
  lead: "claude-opus-5-6",
  lead_revised: "claude-opus-5-6",
  skeptic: "claude-haiku-5-5",
  fixer: "claude-haiku-5-5",
};

/** Agents are asked for less than this; the caps are enforced in code as well. */
export const LIMITS = { lookups: 3, findings: 3, theories: 3, suspects: 2, tests: 2, inputChars: 14_000 };
