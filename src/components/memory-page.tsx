"use client";

import { Brain, RotateCcw, Siren, Wrench } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { COMMITS } from "@/core/shop/config";
import type { ChangeOp, MemoryItem } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { ERROR_LABEL, NODE_LABEL, plural, ROUTE_LABEL } from "@/lib/format";
import { Explained } from "./explained";
import { PAGE, PageTop } from "./page-top";
import { RowsSkeleton } from "./shell";
import { Orb } from "./story/parts";
import { Button, cx, Dialog, Empty, StatusIcon } from "./ui";

export function MemoryPage() {
  const { memory, incidents, status, active, breaking, reset } = useFaultline();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const known = new Set(incidents.map((i) => i.id));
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
      <div className="flex items-center gap-7">
        <div className="min-w-0 flex-1">
          <PageTop title="Memory" line="Proven causes, kept for next time. A memory is tested first, never trusted." />
        </div>
        <span className="pt-6 max-md:hidden">
          <Orb icon={Brain} busy size={132} />
        </span>
      </div>
      {status === "booting" && memory.length === 0 ? (
        <RowsSkeleton rows={4} />
      ) : memory.length === 0 ? (
        <Empty title="Nothing learned yet">A cause is saved once it is proven and its repair worked.</Empty>
      ) : (
        <ul className="space-y-3">
          {[...memory].sort((a, b) => b.learnedAtWall - a.learnedAtWall).map((m, i) => (
            <li key={m.id} className="arrive" style={{ animationDelay: `${i * 70}ms` }}>
              <Learned item={m} linked={known.has(m.incidentId)} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-10 flex justify-center">
        <Button look="quiet" size="lg" onClick={() => setAsking(true)} disabled={status !== "ready" || active !== null || breaking}>
          <RotateCcw size={14} aria-hidden /> Start the demo over
        </Button>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} label="Start over" className="max-w-[420px]">
        <div className="p-6">
          <h2 className="text-xl">Start the demo over?</h2>
          <p className="mt-2 text-base text-ink-2">Everything you ran in this browser is deleted, and the sample incidents come back.</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button size="lg" autoFocus onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button size="lg" look="danger" onClick={start} disabled={busy}>
              {busy && <StatusIcon status="running" size={14} />} Start over
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

const KEYS: Record<string, string> = { poolSize: "Too few database connections", bankTimeoutMs: "Gave up on the bank too soon", bank: "The bank got slow", traffic: "Many more shoppers at once", "0042_tidy_indexes": "A database clean-up removed a shortcut" };
const causeName = (c: { op: ChangeOp["t"]; detail: string }) => COMMITS[c.detail]?.title ?? KEYS[c.detail] ?? c.detail;

/** What happened, why, and what helped, as one line that lights up when touched. */
function Learned({ item, linked }: { item: MemoryItem; linked: boolean }) {
  const f = item.fingerprint;
  const body = (
    <span className="group grid items-stretch gap-2 rounded-2xl border bg-panel p-3 transition-colors duration-200 hover:border-line-strong md:grid-cols-[1fr_44px_1.25fr_44px_1.25fr] md:gap-0 md:p-4">
      <Piece icon={<Siren size={17} aria-hidden />} tone="text-fail bg-fail-soft" name={`${ROUTE_LABEL[f.route]} ${f.kind === "slow" ? "was slow" : "failed"}`} note={f.error ? ERROR_LABEL[f.error] : "Pages took too long"} />
      <Link2 />
      <Piece icon={<Brain size={17} aria-hidden />} tone="text-ember bg-ember/12" name={item.cause.map(causeName).join(" + ")} note={[...new Set(item.cause.map((c) => NODE_LABEL[c.service]))].join(", ")} />
      <Link2 />
      <Piece icon={<Wrench size={17} aria-hidden />} tone="text-ok bg-ok-soft" name={<Explained text={item.repairTitle} />} note={`Worked ${plural(item.timesSeen, "time")}`} />
    </span>
  );
  // A link may not hold the buttons that explain a code, so only the id is one.
  return (
    <div>
      {body}
      {linked && (
        <Link href={`/app/incidents/${item.incidentId}`} className="tap ml-4 inline-flex items-center py-1.5 text-ink-3 hover:text-ink">
          Learned in {item.incidentId}
        </Link>
      )}
    </div>
  );
}

function Link2() {
  return (
    <span aria-hidden className="relative hidden items-center md:flex">
      <svg viewBox="0 0 44 4" className="h-1 w-full text-ink-3 group-hover:text-accent">
        <path d="M2 2H42" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="0.01 8" className="flow" />
      </svg>
    </span>
  );
}

function Piece({ icon, tone, name, note }: { icon: ReactNode; tone: string; name: ReactNode; note: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3 p-1">
      <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-xl", tone)}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-base leading-5 font-medium [overflow-wrap:anywhere]">{name}</span>
        <span className="mt-0.5 block text-ink-2">{note}</span>
      </span>
    </span>
  );
}
