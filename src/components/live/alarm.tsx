"use client";

import { ArrowRight, Pause, Siren } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import type { IncidentView } from "@/core/types";
import { brokenNode, NODE_LABEL, ROUTE_LABEL, pct, speed } from "@/lib/format";
import { storyStore } from "@/lib/story-store";
import { Button } from "../ui";

/** Long enough to read the alarm and find the red part on the map. */
const LOOK_MS = 11_000;

/** The alarm, right where it rang. After a calm look, it leads to the investigation. */
export function Alarm({ view }: { view: IncidentView }) {
  const router = useRouter();
  const [stay, setStay] = useState(false);
  const f = view.facts.fingerprint;
  const node = brokenNode(view);
  const href = `/app/incidents/${view.id}`;
  useEffect(() => {
    if (stay) return;
    const t = window.setTimeout(() => {
      storyStore.start(view.id, true);
      router.push(href);
    }, LOOK_MS);
    return () => window.clearTimeout(t);
  }, [stay, router, href, view.id]);
  return (
    <section role="alert" className="arrive relative overflow-hidden border-b border-fail-line bg-[linear-gradient(90deg,color-mix(in_oklab,var(--fail)_17%,var(--canvas)),var(--canvas)_75%)]">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 px-4 py-4 sm:px-6">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-fail text-canvas">
          <Siren size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-xl">
            {ROUTE_LABEL[f.route]} is {f.kind === "slow" ? "far too slow" : "failing"}
          </h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {f.kind === "slow" ? `It takes ${speed(f.p95)}.` : `${pct(f.errorRate)} of tries fail${f.error ? ` with ${f.error}` : ""}.`} {`It shows at ${NODE_LABEL[node]}.`}
          </p>
        </div>
        <span className="flex gap-2">
          {!stay && (
            <Button size="lg" look="quiet" onClick={() => setStay(true)}>
              <Pause size={14} aria-hidden /> Stay here
            </Button>
          )}
          <Button
            size="lg"
            look="primary"
            onClick={() => {
              storyStore.start(view.id, true);
              router.push(href);
            }}
          >
            Investigate <ArrowRight size={15} aria-hidden />
          </Button>
        </span>
      </div>
      {!stay && <span aria-hidden className="drain absolute inset-x-0 bottom-0 h-0.5 bg-fail" style={{ "--long": `${LOOK_MS}ms` } as CSSProperties} />}
    </section>
  );
}
