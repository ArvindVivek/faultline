"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { COMMITS } from "@/core/shop/config";
import type { ChangeOp, IncidentView, MemoryItem } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { day, ERROR_LABEL, NODE_LABEL, pct, ROUTE_LABEL, speed } from "@/lib/format";
import { Explained } from "./explained";
import { Block, PAGE, PageTop } from "./page-top";
import { Button, cx, Dialog, Empty, Skeleton, StatusIcon } from "./ui";

export function MemoryPage() {
  const { memory, incidents, status, active, breaking, reset } = useFaultline();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const booting = status === "booting" && memory.length === 0;
  const start = () => {
    setBusy(true);
    reset()
      .catch((e: unknown) => console.error("reset:", e))
      .finally(() => {
        setBusy(false);
        setAsking(false);
      });
  };
  return (
    <div className={PAGE}>
      <PageTop
        title="Memory"
        line="Proven causes, saved so the same failure is solved faster next time."
        action={
          <Button onClick={() => setAsking(true)} disabled={status !== "ready" || active !== null || breaking}>
            <RotateCcw size={13} aria-hidden /> Start the demo over
          </Button>
        }
      />
      {memory.length === 0 && !booting ? (
        <Empty title="Nothing learned yet">A cause is saved once it is proven and its repair worked.</Empty>
      ) : (
        <Learned items={memory} incidents={incidents} booting={booting} />
      )}
      <Block id="recall" title="How recall works" line="A memory is a suspect to test first. It never counts as proof.">
        <ol className="grid gap-px border-t bg-line sm:grid-cols-2 xl:grid-cols-4">
          {RECALL.map((r, i) => (
            <li key={r.name} className="bg-canvas px-4 py-3 sm:px-6">
              <span className="flex items-baseline gap-2">
                <span className="num text-xs text-ink-3">{i + 1}</span>
                <span className="font-medium">{r.name}</span>
              </span>
              <span className="mt-0.5 block text-ink-2">{r.rule}</span>
            </li>
          ))}
        </ol>
      </Block>
      <Dialog open={asking} onClose={() => setAsking(false)} label="Start over" className="max-w-[420px]">
        <div className="p-5">
          <h2 className="text-lg">Start the demo over?</h2>
          <p className="mt-1.5 text-ink-2">Everything you ran in this browser is deleted, and the sample incidents come back.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button autoFocus onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button look="danger" onClick={start} disabled={busy}>
              {busy && <StatusIcon status="running" size={13} />} Start over
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

/** What `recall` in core/engine/memory.ts and the engine do with a match. */
const RECALL = [
  { name: "Same failure", rule: "Same page and same error, with a failure rate within 25 points." },
  { name: "Same change", rule: "The remembered cause has to be in the new change log too." },
  { name: "Tested first", rule: "It takes the same experiments, plus one extra test." },
  { name: "Agents skipped", rule: "If it is proven, no investigator or Lead is called. If not, they start as usual." },
];

const KEYS: Record<string, string> = { poolSize: "Too few database connections", bankTimeoutMs: "Gave up on the bank too soon", bank: "The bank got slow", traffic: "Many more shoppers at once", "0042_tidy_indexes": "A database clean-up removed an index" };
const OP: Record<ChangeOp["t"], string> = { deploy: "deploy", setting: "setting", migration: "migration", traffic: "outside", bank: "outside" };
const causeName = (c: MemoryItem["cause"][number]) => COMMITS[c.detail]?.title ?? KEYS[c.detail] ?? c.detail;

const HEADS = ["Failure", "Remembered cause", "Fix that worked", "Seen", "Incidents", "Learned"];
const WIDTHS = ["w-[24%]", "w-[30%]", "", "w-16", "w-28", "w-24"];
const CELL = "align-top max-md:block md:px-3 md:py-2.5 md:first:pl-6 md:last:pr-6";

/** Phones stack each memory as labeled lines. The roles keep it a table for screen readers. */
function Learned({ items, incidents, booting }: { items: MemoryItem[]; incidents: IncidentView[]; booting: boolean }) {
  return (
    <table role="table" aria-label="What was learned" className="w-full text-left max-md:block md:table-fixed">
      <thead className="max-md:sr-only">
        <tr role="row" className="h-8 border-b text-xs text-ink-3">
          {HEADS.map((h, i) => (
            <th key={h} role="columnheader" scope="col" className={cx("px-3 font-normal first:pl-6 last:pr-6", WIDTHS[i], (i === 3 || i === 5) && "text-right")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:block">
        {booting
          ? Array.from({ length: 5 }, (_, i) => (
              <tr key={i} role="row" className="border-b max-md:block max-md:px-4 max-md:py-3">
                {HEADS.map((h) => (
                  <td key={h} role="cell" className={cx(CELL, "max-md:py-1.5")}>
                    <Skeleton className="h-3 max-w-40" />
                    <Skeleton className="mt-3 h-2.5 max-w-24 max-md:hidden" />
                  </td>
                ))}
              </tr>
            ))
          : [...items].sort((a, b) => b.learnedAtWall - a.learnedAtWall).map((m) => <Memory key={m.id} item={m} incidents={incidents} />)}
      </tbody>
    </table>
  );
}

function Memory({ item, incidents }: { item: MemoryItem; incidents: IncidentView[] }) {
  const f = item.fingerprint;
  // The one that taught it, then every later one that was recognized by it.
  const seenIn = incidents.filter((v) => v.id === item.incidentId || v.memoryMatch?.incidentId === item.incidentId).map((v) => v.id).reverse();
  return (
    <tr role="row" className="border-b transition-colors duration-(--fast) hover:bg-panel max-md:grid max-md:grid-cols-3 max-md:gap-x-3 max-md:px-4 max-md:py-3">
      <Cell label="Failure">
        <span className="block font-medium">
          {ROUTE_LABEL[f.route]}: {f.error ? ERROR_LABEL[f.error].toLowerCase() : "too slow"}
        </span>
        <span className="num block text-xs text-ink-3">
          {f.kind === "slow" ? `slowest 5% at ${speed(f.p95)}` : <><Explained text={f.error ?? "errors"} />, {pct(f.errorRate)} failing</>}
        </span>
      </Cell>
      <Cell label="Remembered cause">
        {item.cause.map((c) => (
          <span key={`${c.service}${c.detail}`} className="block [&+&]:mt-1.5">
            <span className="block">{causeName(c)}</span>
            <span className="num block text-xs text-ink-3">
              {OP[c.op]} / {NODE_LABEL[c.service].toLowerCase()} / <Explained text={c.detail} />
            </span>
          </span>
        ))}
      </Cell>
      <Cell label="Fix that worked">
        <span className="text-ink-2">
          <Explained text={item.repairTitle} />
        </span>
      </Cell>
      <Cell label="Seen" small end>
        <span className="num text-xs whitespace-nowrap">{item.timesSeen}x</span>
      </Cell>
      <Cell label="Incidents" small>
        <span className="flex flex-wrap gap-x-3 max-md:-my-2.5">
          {seenIn.length === 0 && <span className="num text-xs text-ink-3">{item.incidentId}</span>}
          {seenIn.map((id) => (
            <Link key={id} href={`/app/incidents/${id}`} className="tap num inline-flex items-center text-xs leading-5 text-accent hover:underline">
              {id}
            </Link>
          ))}
        </span>
      </Cell>
      <Cell label="Learned" small end>
        <span className="num text-xs whitespace-nowrap text-ink-3">{day(item.learnedAtWall)}</span>
      </Cell>
    </tr>
  );
}

/** On phones the small ones share a line, with the label on top. */
function Cell({ label, end = false, small = false, children }: { label: string; end?: boolean; small?: boolean; children: ReactNode }) {
  return (
    <td role="cell" className={cx(CELL, end && "md:text-right", !small && "max-md:col-span-full")}>
      <span className={cx("block max-md:py-1", !small && "max-md:grid max-md:grid-cols-[112px_minmax(0,1fr)] max-md:items-baseline max-md:gap-3")}>
        <span aria-hidden className="text-xs text-ink-3 md:hidden">
          {label}
        </span>
        <span className="block min-w-0 [overflow-wrap:anywhere]">{children}</span>
      </span>
    </td>
  );
}
