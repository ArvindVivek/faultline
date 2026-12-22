"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { IncidentView } from "@/core/types";
import type { RecheckResult } from "@/lib/client-types";
import { useFaultline } from "@/lib/faultline-context";
import { duration } from "@/lib/format";
import { Button, StatusIcon, StatusText, type Status } from "../ui";

export function incidentStatus(view: IncidentView, stopped = false): Status {
  if (view.outcome === "resolved") return "ok";
  if (view.outcome === "needs_person" || view.approval === "waiting" || stopped) return "wait";
  return "running";
}

/** Runs the proof again from nothing. */
export function Recheck({ view }: { view: IncidentView }) {
  const { recheck } = useFaultline();
  const [state, setState] = useState<"idle" | "running" | "failed" | RecheckResult>("idle");
  const run = () => {
    setState("running");
    recheck(view.id)
      .then(setState)
      .catch((e: unknown) => {
        console.error("recheck:", e);
        setState("failed");
      });
  };
  return (
    <div>
      <Button onClick={run} disabled={state === "running"}>
        {state === "running" ? <StatusIcon status="running" size={13} /> : <RotateCcw size={13} aria-hidden />}
        {state === "running" ? "Running the proof again" : "Run the proof again without AI"}
      </Button>
      <div aria-live="polite">
        {typeof state === "object" && (
          <div className="enter mt-2 text-xs text-ink-2">
            <StatusText status={state.same ? "ok" : "fail"}>{state.same ? "Same answer" : "Not the same answer"}</StatusText>
            <p className="mt-0.5">
              {state.matchingRuns} of {state.runs} copies gave the same result, in {duration(state.wallMs)}. No model was used.
            </p>
          </div>
        )}
        {state === "failed" && <p className="mt-2 text-xs text-ink-2">That did not work. Try once more when the engine is idle.</p>}
      </div>
    </div>
  );
}
