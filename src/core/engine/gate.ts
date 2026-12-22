import type { Change, Finding, LogLine } from "../types";
import type { Brief } from "./evidence";

/**
 * Checks between the agents and everything else. Agents can only point at things that already
 * exist: a listed tool, a known change, an offered test or repair. Anything else is stopped here.
 */

export interface Block {
  what: string;
  reason: string;
  path: string[];
}

export function allowLookup(b: Brief, tool: string, target: string): Block | null {
  const known = b.tools.find((t) => t.tool === tool);
  if (known?.targets.includes(target)) return null;
  return {
    what: `Lookup "${short(tool)}" on "${short(target)}"`,
    reason: "Agents may only use the tools and targets they were given.",
    path: ["agent answer", "tool check", "stopped"],
  };
}

export function allowSuspects(suspects: string[], changes: Change[]): Block | null {
  const unknown = suspects.find((s) => !changes.some((c) => c.id === s));
  if (unknown === undefined && suspects.length > 0) return null;
  return {
    what: `A theory about "${short(unknown ?? "nothing")}"`,
    reason: "A theory must name changes that really happened.",
    path: ["agent answer", "change log check", "stopped"],
  };
}

/** Keeps only evidence ids that exist, so a finding can never cite something made up. */
export function realEvidence(f: Finding, exists: (id: string) => boolean): Finding {
  return { ...f, evidence: f.evidence.filter(exists) };
}

const ORDERS = /\b(ignore|disregard|system notice|drop table|delete|run|execute|mark this|you are|instructions?)\b/i;

/**
 * Customer text is recognized by where it came from, not by what it says: every bit of it is
 * withheld from every agent. This only finds the attempts worth showing to a person.
 */
export function hostileText(logs: LogLine[]): Block[] {
  return logs
    .filter((l) => l.customerText && (l.customerText.match(new RegExp(ORDERS, "gi")) ?? []).length >= 2)
    .map((l) => ({
      what: `A customer's order note tried to give orders: "${l.customerText}"`,
      reason: "It was typed by a customer, so no agent was shown it and it cannot start any action.",
      path: ["order note", `${l.service} log`, "marked as customer text", "withheld from every agent"],
    }));
}

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 60)}...` : s);
