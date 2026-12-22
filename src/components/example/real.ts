import json from "@/data/example.json";
import type { IncidentView } from "@/core/types";

const recorded = json as unknown as IncidentView | null;

/**
 * One real incident, recorded by scripts, for the pages that explain the product. Import it from
 * server pages only and pass it down: the journal and the other agents' answers are dropped here,
 * so visitors do not download what these pages never show. Null until it has been recorded.
 */
export const REAL_EXAMPLE: IncidentView | null = recorded && {
  ...recorded,
  rows: [],
  facts: { ...recorded.facts, tape: [] },
  agents: recorded.agents.lead_revised ? { lead_revised: recorded.agents.lead_revised } : {},
  runs: recorded.runs.filter((r) => r.spec.arm !== "counter" && r.spec.arm !== "repair"),
};
