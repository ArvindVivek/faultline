"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { COMMITS } from "@/core/shop/config";
import { useFaultline } from "@/lib/faultline-context";
import { day, ERROR_LABEL, NODE_LABEL, plural, symptom } from "@/lib/format";
import { Explained } from "./explained";
import { RowsSkeleton } from "./shell";
import { Button, Dialog, Empty, PageHead, StatusIcon } from "./ui";

export function MemoryPage() {
  const { memory, incidents, status, clearAll } = useFaultline();
  const [asking, setAsking] = useState(false);
  const [clearing, setClearing] = useState(false);
  const known = new Set(incidents.map((i) => i.id));
  const clear = () => {
    setClearing(true);
    clearAll()
      .catch((e: unknown) => console.error("clear:", e))
      .finally(() => {
        setClearing(false);
        setAsking(false);
      });
  };
  return (
    <>
      <PageHead
        title="Memory"
        action={
          (memory.length > 0 || incidents.length > 0) && (
            <Button onClick={() => setAsking(true)}>
              <Trash2 size={13} aria-hidden /> Clear everything
            </Button>
          )
        }
      >
        Causes that were proven before. When the same symptom returns, memory suggests what to test first. It never skips the experiment.
      </PageHead>
      {status === "booting" && memory.length === 0 ? (
        <RowsSkeleton rows={3} />
      ) : memory.length === 0 ? (
        <Empty title="Nothing learned yet">A cause is saved here only after it was proven and its repair worked on the live shop.</Empty>
      ) : (
        <ul>
          {memory.map((m) => (
            <li key={m.id} className="grid gap-x-8 gap-y-3 border-b px-4 py-4 sm:px-6 md:grid-cols-3">
              <Fact name="When this happens">
                <span className="font-medium">{symptom(m.fingerprint)}</span>
                {m.fingerprint.error && <span className="block text-ink-2">{ERROR_LABEL[m.fingerprint.error]}</span>}
              </Fact>
              <Fact name="This was the cause">
                {m.cause.map((c, i) => (
                  <span key={i} className="block">
                    <span className="font-medium break-words">
                      <Explained text={COMMITS[c.detail]?.title ?? c.detail} />
                    </span> <span className="text-ink-2">in {NODE_LABEL[c.service]}</span>
                  </span>
                ))}
              </Fact>
              <Fact name="This repaired it">
                <span className="font-medium">
                  <Explained text={m.repairTitle} />
                </span>
                <span className="block text-xs text-ink-3">
                  Seen {plural(m.timesSeen, "time")}, last on {day(m.learnedAtWall)} in{" "}
                  {known.has(m.incidentId) ? (
                    <Link href={`/app/incidents/${m.incidentId}`} className="num text-accent hover:underline">
                      {m.incidentId}
                    </Link>
                  ) : (
                    <span className="num">{m.incidentId}</span>
                  )}
                </span>
              </Fact>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={asking} onClose={() => setAsking(false)} label="Clear everything" className="max-w-[420px]">
        <div className="p-5">
          <h2 className="text-lg">Clear everything?</h2>
          <p className="mt-1.5 text-ink-2">
            This deletes {plural(memory.length, "memory", "memories")} and {plural(incidents.length, "incident")} from this browser, journals included. It cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button autoFocus onClick={() => setAsking(false)}>
              Keep them
            </Button>
            <Button look="danger" onClick={clear} disabled={clearing}>
              {clearing && <StatusIcon status="running" size={13} />}
              Clear everything
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-ink-3">{name}</div>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}
