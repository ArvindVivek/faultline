import type { IncidentView, JournalEvent, JournalRow } from "@/core/types";

/** Builds an example view from example events. Used by the mock only. */
export function exampleView(rows: JournalRow[]): IncidentView | null {
  const first = rows[0]?.event;
  if (first?.type !== "opened") return null;
  const view: IncidentView = {
    id: first.facts.id,
    facts: first.facts,
    phase: "investigate",
    outcome: "open",
    summary: null,
    agents: {},
    theories: [],
    runs: [],
    rebuild: null,
    repair: null,
    repairOptions: [],
    repairTest: null,
    approval: null,
    approvalReason: null,
    rollout: [],
    rolledBack: null,
    blocked: [],
    resumed: 0,
    memoryMatch: null,
    rows,
  };
  for (const row of rows) apply(view, row.event);
  return view;
}

function apply(v: IncidentView, e: JournalEvent): void {
  switch (e.type) {
    case "agent_started":
      v.agents[e.agent] = { status: "running", answer: null };
      if (e.agent === "lead" || e.agent === "lead_revised") v.phase = "theorize";
      if (e.agent === "skeptic") v.phase = "challenge";
      if (e.agent === "fixer") v.phase = "repair";
      break;
    case "agent_finished":
      v.agents[e.answer.agent] = { status: "done", answer: e.answer };
      break;
    case "blocked":
      v.blocked.push({ what: e.what, reason: e.reason, path: e.path });
      break;
    case "memory_match":
      v.memoryMatch = { incidentId: e.incidentId, note: e.note };
      break;
    case "theories":
      v.theories.push(...e.theories.map((t) => ({ ...t, verdict: null, round: e.round })));
      v.phase = "experiment";
      break;
    case "run_started":
      v.runs.push({ spec: e.spec, result: null });
      break;
    case "run_finished":
      v.runs = v.runs.map((r) => (r.spec.id === e.result.spec.id ? { ...r, result: e.result } : r));
      break;
    case "rebuild_checked":
      v.rebuild = { matches: e.matches, note: e.note };
      break;
    case "verdict":
      v.theories = v.theories.map((t) => (t.id === e.theoryId ? { ...t, verdict: e.verdict } : t));
      break;
    case "repair_chosen":
      v.repair = e.repair;
      v.repairOptions = e.options;
      break;
    case "repair_tested":
      v.repairTest = { healthy: e.healthy, note: e.note };
      break;
    case "approval_needed":
      v.approval = "waiting";
      v.approvalReason = e.reason;
      v.phase = "approve";
      break;
    case "approved":
      v.approval = e.by === "person" ? "approved" : "not_needed";
      v.phase = "rollout";
      break;
    case "declined":
      v.approval = "declined";
      break;
    case "rollout_step":
      v.phase = "rollout";
      v.rollout.push({ percent: e.percent, canary: e.canary, stable: e.stable, ok: e.ok, note: e.note });
      break;
    case "rolled_back":
      v.rolledBack = e.reason;
      break;
    case "resumed":
      v.resumed += 1;
      break;
    case "closed":
      v.phase = "closed";
      v.outcome = e.outcome;
      v.summary = e.summary;
      break;
    case "opened":
    case "learned":
      break;
  }
}
