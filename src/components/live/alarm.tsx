"use client";

import { ArrowRight, Pause, Siren } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import type { IncidentView, NodeId } from "@/core/types";
import { NODE_LABEL, ROUTE_LABEL, pct, speed } from "@/lib/format";
import { storyStore } from "@/lib/story-store";
import { Button } from "../ui";

/** Long enough to read the alarm and find the red part on the map. */
const LOOK_MS = 11_000;

/** The part that hurts most, compared with how it usually behaves. */
export function brokenNode(view: IncidentView): NodeId | null {
  const { fingerprint, nodes } = view.facts;
  const score = (n: (typeof nodes)[number]) => (fingerprint.kind === "slow" ? n.p95 / Math.max(1, n.baselineP95) : n.errorRate);
  const worst = nodes.filter((n) => n.node !== "gateway").sort((a, b) => score(b) - score(a))[0];
  return worst && score(worst) > (fingerprint.kind === "slow" ? 1.5 : 0.02) ? worst.node : "gateway";
}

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
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 px-4 py-5 sm:px-6">
        <span className="relative flex size-14 shrink-0 items-center justify-center">
          <span aria-hidden className="ring absolute inset-1 rounded-full border-2 border-fail" />
          <span className="flex size-12 items-center justify-center rounded-full bg-fail text-canvas">
            <Siren size={23} aria-hidden />
          </span>
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="font-display text-[26px] leading-tight font-semibold tracking-tight sm:text-3xl">
            {ROUTE_LABEL[f.route]} is {f.kind === "slow" ? "far too slow" : "failing"}
          </h1>
          <p className="mt-0.5 text-base text-ink-2">
            {f.kind === "slow" ? `It takes ${speed(f.p95)}.` : `${pct(f.errorRate)} of tries fail.`} {node && `The trouble shows at ${NODE_LABEL[node]}.`}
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
      {!stay && <span aria-hidden className="drain absolute inset-x-0 bottom-0 h-[3px] bg-fail" style={{ "--long": `${LOOK_MS}ms` } as CSSProperties} />}
    </section>
  );
}
