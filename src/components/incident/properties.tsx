"use client";

import type { ReactNode } from "react";
import type { IncidentView } from "@/core/types";
import { brokenNode, clock, day, duration, ERROR_LABEL, NODE_LABEL, phaseNow, provenTheory, ROUTE_LABEL, SOURCE_INFO, speed, symptom, timeToCause } from "@/lib/format";
import type { Scene } from "@/lib/story";
import { StatusText } from "../ui";
import { incidentStatus } from "./check";
import { ShopMap } from "./shop-map";
import { lookingAt } from "./steps";

/** Facts of the incident, in the same place while it runs and after. */
export function Properties({ view, step = null, rows = view.rows.length, busy = false, stopped = false }: { view: IncidentView; rows?: number; step?: Scene | null; busy?: boolean; stopped?: boolean }) {
  const { facts } = view;
  const f = facts.fingerprint;
  const node = brokenNode(view);
  // While the steps still play, `view` ends at the step on screen, but its rows do not.
  const took = provenTheory(view) ? timeToCause(view) : null;
  const sources = [...new Set(Object.values(view.agents).flatMap((a) => (a?.answer ? [SOURCE_INFO[a.answer.source].label] : [])))];
  const normal = facts.baseline.routes.find((r) => r.route === f.route);
  return (
    <aside aria-label="Details" className="min-w-0 text-xs">
      <section className="border-b px-4 py-4">
        <h2 className="mb-3 font-medium text-ink-2">{step ? "Where this step looks" : "Where it broke"}</h2>
        <ShopMap look={step ? lookingAt({ view, scene: step }) : ["gateway", node]} broken={node} busy={busy} />
      </section>
      <dl className="grid grid-cols-[104px_1fr] gap-x-3 gap-y-2.5 px-4 py-4">
        <Row name="Status"><StatusText status={incidentStatus(view, stopped)}>{stopped ? "Engine stopped" : phaseNow(view)}</StatusText></Row>
        <Row name="Symptom">{symptom(f)}</Row>
        <Row name="Page">{ROUTE_LABEL[f.route]}</Row>
        <Row name="Part">{NODE_LABEL[node]}</Row>
        <Row name="Error">{f.error ? <><span className="num">{f.error}</span><span className="block text-ink-3">{ERROR_LABEL[f.error]}</span></> : `Slow. Normal is ${speed(normal?.p95 ?? 0)}`}</Row>
        <Row name="Started">{day(facts.openedAtWall)}, <span className="num">{clock(facts.openedAtWall)}</span></Row>
        <Row name="Changes before">{facts.changes.length}</Row>
        <Row name="Copies run"><span className="num">{view.runs.filter((r) => r.result).length}</span></Row>
        <Row name="Time to proof">{took === null ? (view.outcome === "open" || step ? "Not proven yet" : "Not proven") : `${duration(took)} of engine time`}</Row>
        <Row name="Answers">{sources.length ? sources.join(", ") : "None yet"}</Row>
        <Row name="Record">{rows} journal entries</Row>
      </dl>
    </aside>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-3">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}
