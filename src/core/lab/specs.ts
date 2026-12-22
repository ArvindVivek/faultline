import type { Change, RepairAction, RunSpec, ServiceId } from "../types";
import { ALL_SERVICES, HARMLESS } from "./run";

/** Every experiment runs three times: once on the exact traffic, twice with arrivals shifted. */
export const RUNS = [0, 1, 2];

const tag = (ids: string[]) => [...ids].sort().join("+");

export const untouched = (): RunSpec[] =>
  RUNS.map((variant) => ({ id: `untouched:${variant}`, arm: "untouched", suspects: [], omit: [], variant }));

/**
 * Goes on after the recording, like every arm that can end healthy. A copy that stopped earlier
 * could look healthy only because a second, slower failure had not shown yet, and the suspect
 * would be blamed for both.
 */
export const without = (suspects: string[]): RunSpec[] =>
  RUNS.map((variant) => ({ id: `fixed:${tag(suspects)}:${variant}`, arm: "fixed", suspects, omit: suspects, secondPass: {}, variant }));

export const putBack = (suspects: string[]): RunSpec[] =>
  RUNS.map((variant) => ({
    id: `putback:${tag(suspects)}:${variant}`,
    arm: "putback",
    suspects,
    omit: suspects,
    secondPass: { apply: suspects },
    variant,
  }));

/** Same restart a fix would cause, with a change that cannot matter. Exposes "any restart fixes it". */
export const unrelated = (): RunSpec[] =>
  RUNS.map((variant) => ({
    id: `unrelated:${variant}`,
    arm: "unrelated",
    suspects: [],
    omit: [],
    secondPass: { op: [HARMLESS], restart: ALL_SERVICES },
    variant,
  }));

export const onItsOwn = (suspects: string[], all: Change[]): RunSpec[] =>
  RUNS.map((variant) => ({
    id: `isolation:${tag(suspects)}:${variant}`,
    arm: "isolation",
    suspects,
    omit: all.map((c) => c.id).filter((id) => !suspects.includes(id)),
    secondPass: {},
    variant,
  }));

export interface CounterTest {
  id: string;
  label: string;
  spec: RunSpec;
}

/**
 * The Skeptic chooses from this list. Where the suspect stays, the shop must still fail. With
 * different shoppers the suspect is taken out and the shop must stay healthy: a quieter crowd may
 * not trigger the outage at all, so "it still fails" would depend on luck, not on the suspect.
 */
export function counterTests(suspects: string[], all: Change[]): CounterTest[] {
  const others = all.filter((c) => !suspects.includes(c.id));
  const service = all.find((c) => suspects.includes(c.id))?.service;
  const own = ALL_SERVICES.find((s) => s === service);
  return [
    {
      id: "different_shoppers",
      label: "Send different shoppers, without the suspect",
      spec: { id: `counter:${tag(suspects)}:shoppers`, arm: "counter", suspects, omit: suspects, secondPass: {}, variant: 100 },
    },
    ...others.map((c) => ({
      id: `without_${c.id}`,
      label: `Keep the suspect, remove "${c.title}"`,
      spec: { id: `counter:${tag(suspects)}:no-${c.id}`, arm: "counter" as const, suspects, omit: [c.id], secondPass: {}, variant: 0 },
    })),
    ...(own ? [restartTest(suspects, own)] : []),
  ];
}

function restartTest(suspects: string[], service: ServiceId): CounterTest {
  return {
    id: "restart_only",
    label: `Only restart ${service}`,
    spec: {
      id: `counter:${tag(suspects)}:restart`,
      arm: "counter",
      suspects,
      omit: [],
      secondPass: { restart: [service] },
      variant: 0,
    },
  };
}

export const repairRuns = (repairId: string, actions: RepairAction[]): RunSpec[] =>
  RUNS.map((variant) => ({
    id: `repair:${repairId}:${variant}`,
    arm: "repair",
    suspects: [],
    omit: [],
    repair: actions,
    variant,
  }));
