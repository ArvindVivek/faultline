import type { Capture } from "@/core/shop/live";
import type { Change, Health, IncidentFacts, JournalRow, LiveTick, RepairAction, RunResult, RunSpec, Scenario } from "@/core/types";

/** Everything the page and its workers say to each other. */

export type ToShop =
  | {
      type: "start";
      /** Raised on every start, so readings from an older shop can be ignored. */
      run: number;
      scenario: Scenario | null;
      /** After a page reload the same outage is rebuilt up to this moment, at full speed. */
      fastForwardTo?: number;
      repaired?: { key: string; actions: RepairAction[]; changes: Change[] };
    }
  | { type: "port"; port: MessagePort };

export type FromShop =
  | { type: "ready"; run: number }
  | { type: "tick"; run: number; tick: LiveTick }
  | { type: "capture"; run: number; capture: Capture }
  | { type: "coped"; run: number }
  | { type: "error"; message: string };

export type ShopCall =
  | { id: number; do: "canary"; key: string; actions: RepairAction[]; changes: Change[]; percent: number }
  | { id: number; do: "promote"; key: string }
  | { id: number; do: "undo"; key: string }
  | { id: number; do: "direct"; key: string; actions: RepairAction[]; changes: Change[] }
  | { id: number; do: "observe"; ms: number };
export type ShopReply = { id: number; health?: { canary: Health; stable: Health; all: Health }; error?: string };

export type ToLab = { type: "facts"; facts: IncidentFacts } | { type: "run"; id: number; spec: RunSpec };
export type FromLab = { type: "ready" } | { type: "done"; id: number; result: RunResult } | { type: "failed"; id: number; message: string };

export type ToEngine =
  | { type: "start"; incidentId: string; shop: MessagePort; lab: MessagePort }
  | { type: "decision"; answer: "approve" | "decline" }
  /** The visitor has reached the rollout. Until then the live shop is not touched. */
  | { type: "go_ahead" };
export type FromEngine = { type: "row"; row: JournalRow } | { type: "finished" } | { type: "error"; message: string };

export type LabCall = { id: number; facts: IncidentFacts; spec: RunSpec };
export type LabReply = { id: number; result?: RunResult; error?: string };
