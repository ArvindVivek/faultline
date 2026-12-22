import { runSpec } from "@/core/lab/run";
import type { IncidentFacts } from "@/core/types";
import { freshDb } from "./browser-db";
import type { FromLab, ToLab } from "./messages";

/** One bench in the lab: rebuilds the outage in a throwaway database and runs one experiment at a time. */
const post = (m: FromLab) => self.postMessage(m);
let facts: IncidentFacts | null = null;

self.onmessage = async (e: MessageEvent<ToLab>) => {
  const m = e.data;
  if (m.type === "facts") {
    facts = m.facts;
    return;
  }
  try {
    const db = await freshDb();
    try {
      post({ type: "done", id: m.id, result: await runSpec(db, facts!, m.spec) });
    } finally {
      await db.close();
    }
  } catch (err) {
    post({ type: "failed", id: m.id, message: String(err) });
  }
};

// Get Postgres ready before the first experiment is asked for.
void freshDb().then((db) => db.close()).then(() => post({ type: "ready" }));
