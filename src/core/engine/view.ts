import type { IncidentView, JournalRow, Phase } from "../types";

/** Rebuilds everything the screen shows from journal rows alone. */
export function toView(rows: JournalRow[]): IncidentView | null {
  const first = rows.find((r) => r.event.type === "opened")?.event;
  if (first?.type !== "opened") return null;
  const v: IncidentView = {
    id: rows[0]!.incidentId,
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
  for (const { event: e } of rows) {
    switch (e.type) {
      case "opened":
        break;
      case "agent_started":
        v.agents[e.agent] = { status: "running", answer: null };
        v.phase = ({ lead: "theorize", lead_revised: "theorize", skeptic: "challenge", fixer: "repair" } as Partial<Record<string, Phase>>)[e.agent] ?? v.phase;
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
        for (const t of e.theories) v.theories.push({ ...t, round: e.round, verdict: null });
        v.phase = "experiment";
        break;
      case "run_started":
        v.runs.push({ spec: e.spec, result: null });
        if (e.spec.arm === "counter") v.phase = "challenge";
        if (e.spec.arm === "repair") v.phase = "repair";
        break;
      case "run_finished": {
        const run = v.runs.find((r) => r.spec.id === e.result.spec.id);
        if (run) run.result = e.result;
        else v.runs.push({ spec: e.result.spec, result: e.result });
        break;
      }
      case "rebuild_checked":
        v.rebuild = { matches: e.matches, note: e.note };
        break;
      case "verdict": {
        const t = v.theories.find((x) => x.id === e.theoryId);
        if (t) t.verdict = e.verdict;
        break;
      }
      case "repair_chosen":
        v.repair = e.repair;
        v.repairOptions = e.options;
        v.phase = "repair";
        break;
      case "repair_tested":
        if (e.repairId === v.repair?.id) v.repairTest = { healthy: e.healthy, note: e.note };
        break;
      case "approval_needed":
        v.approval = "waiting";
        v.approvalReason = e.reason;
        v.phase = "approve";
        break;
      case "approved":
        v.approval = e.by === "policy" ? "not_needed" : "approved";
        v.phase = "rollout";
        break;
      case "declined":
        v.approval = "declined";
        break;
      case "rollout_step":
        v.rollout.push({ percent: e.percent, canary: e.canary, stable: e.stable, ok: e.ok, note: e.note });
        v.phase = "rollout";
        break;
      case "rolled_back":
        v.rolledBack = e.reason;
        break;
      case "resumed":
        v.resumed++;
        break;
      case "learned":
        break;
      case "closed":
        v.outcome = e.outcome;
        v.summary = e.summary;
        v.phase = "closed";
        break;
    }
  }
  return v;
}
