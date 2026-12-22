import type { Health, NodeId } from "../types";
import data from "../../data/baseline.json";

/** Readings from a healthy minute of the same shop. Written by scripts/build-baseline.ts. */
export const BASELINE = data as unknown as {
  health: Health;
  nodes: Record<NodeId, number>;
  pages: Record<string, number>;
};
