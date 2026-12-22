import type { IncidentView } from "@/core/types";
import { exampleView } from "./reduce";
import { buildScript, playAll } from "./script";
import { LEAK } from "./stories";

/** One finished example incident that never changes. Always shown under the word "Example". */
const wall = Date.UTC(2026, 11, 1, 10, 0, 0);
const view = exampleView(playAll(buildScript(LEAK, { id: "FL-1", wall }), "FL-1", wall));
if (!view) throw new Error("the example story has no opening event");
export const EXAMPLE: IncidentView = view;
