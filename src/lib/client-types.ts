import type { IncidentView, LiveTick, MemoryItem, Scenario } from "@/core/types";

/** Everything a screen can read or do. The real provider and the mock both implement it. */
export interface FaultlineClient {
  status: "booting" | "ready" | "unsupported";
  /** Plain-English progress line while booting, or why the browser cannot run it. */
  statusNote: string;
  /** Latest reading from the live shop, about 4 per second. Null until the first one. */
  tick: LiveTick | null;
  /** The incident being worked on now, if any. */
  active: IncidentView | null;
  /** Every incident in this browser, newest first, the active one included. */
  incidents: IncidentView[];
  memory: MemoryItem[];
  engine: "idle" | "running" | "stopped";
  /** True while a new outage is being started but has not been detected yet. */
  breaking: boolean;

  breakShop(scenario: Scenario): void;
  approve(incidentId: string): void;
  decline(incidentId: string): void;
  /** Lets the approved repair reach the live shop. Called when the story gets to that step. */
  goAhead(): void;
  /** Really terminates the engine's worker. */
  stopEngine(): void;
  /** Starts a new worker that carries on from the journal. */
  resumeEngine(): void;
  /** Runs every experiment again with no AI and compares the verdicts. */
  recheck(incidentId: string): Promise<RecheckResult>;
  /** Walks the hash chain. */
  verify(incidentId: string): Promise<{ ok: boolean; rows: number; brokenAt: number | null }>;
  /** Deletes what this visitor ran and puts the sample history back. */
  reset(): Promise<void>;
}

export interface RecheckResult {
  same: boolean;
  runs: number;
  matchingRuns: number;
  wallMs: number;
}

// ---------------------------------------------------------------- measured results (JSON in src/data)

export interface BenchRow {
  drillId: string;
  title: string;
  truth: string[]; // plain-English causes
  combined: boolean;
  /** Per method: did it name exactly the true cause, name something wrong, or decline to say? */
  results: Record<string, "right" | "wrong" | "wrong_proof" | "unsure">;
}
export interface BenchData {
  generatedAt: string;
  note: string;
  methods: { id: string; name: string; what: string }[];
  rows: BenchRow[];
}

export interface PracticeVersion {
  id: string; // "v1"
  parent: string | null;
  /** The lesson this version tried to add. */
  lesson: string;
  kept: boolean;
  fixed: number;
  broke: number;
  score: number; // drills right
  total: number;
  reason: string;
}
export interface PracticeData {
  generatedAt: string;
  note: string;
  drills: { id: string; title: string; faults: string[]; decoys: string[]; accepted: boolean; why: string }[];
  versions: PracticeVersion[];
}
