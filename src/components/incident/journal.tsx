"use client";

import { ChevronRight, Link2 } from "lucide-react";
import { useState } from "react";
import type { IncidentView, JournalRow } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { clock, eventText, plural, shortHash } from "@/lib/format";
import { Button, cx, StatusIcon, StatusText } from "../ui";

type Check = { state: "idle" } | { state: "checking" } | { state: "done"; ok: boolean; rows: number; brokenAt: number | null };

export function RecordCheck({ id }: { id: string }) {
  const { verify } = useFaultline();
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const run = () => {
    setCheck({ state: "checking" });
    verify(id)
      .then((r) => setCheck({ state: "done", ...r }))
      .catch((e: unknown) => {
        console.error("verify:", e);
        setCheck({ state: "idle" });
      });
  };
  return (
    <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button onClick={run} disabled={check.state === "checking"}>
        <Link2 size={13} aria-hidden /> {check.state === "checking" ? "Checking" : "Check the record"}
      </Button>
      {check.state === "done" && (
        <StatusText status={check.ok ? "ok" : "fail"} className="enter text-xs">
          {check.ok ? `Intact. ${plural(check.rows, "row")} checked` : `Row ${check.brokenAt ?? "?"} was changed`}
        </StatusText>
      )}
    </div>
  );
}

/** The recorded traffic and the per-second series run to thousands of lines, so they are counted instead. */
function readable(row: JournalRow): string {
  return JSON.stringify(
    { event: row.event, prev: row.prev, hash: row.hash },
    (key, value: unknown) => {
      if ((key === "tape" || key === "series") && Array.isArray(value)) return `${value.length} entries, not shown`;
      return value;
    },
    2,
  );
}

const PAGE = 100;

export function Journal({ view }: { view: IncidentView }) {
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(PAGE);
  const rows = [...view.rows].reverse();
  return (
    <div className="px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <p className="max-w-[68ch] min-w-0 flex-1 basis-72 text-ink-2">
          Every step is written here before the next one starts. Each row carries a short code, called a hash, made from its own content and the row before it. Changing an old row breaks every code after it.
        </p>
        <RecordCheck id={view.id} />
      </div>
      <ol className="mt-4 overflow-hidden rounded-md border bg-panel">
        {rows.slice(0, shown).map((row) => {
          const isOpen = open === row.seq;
          const bad = row.event.type === "blocked" || row.event.type === "rolled_back";
          return (
            <li key={row.seq} className="border-b last:border-b-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : row.seq)}
                className="tap flex w-full items-center gap-3 px-3 py-1.5 text-left transition-colors duration-(--fast) hover:bg-hover focus-visible:-outline-offset-2"
              >
                <ChevronRight size={12} aria-hidden className={cx("shrink-0 text-ink-3 transition-transform duration-(--fast)", isOpen && "rotate-90")} />
                <span className="num w-7 shrink-0 text-right text-2xs text-ink-3">{row.seq}</span>
                <span className="num hidden w-16 shrink-0 text-2xs text-ink-3 sm:block">{clock(row.wall)}</span>
                {bad && <StatusIcon status="fail" size={12} />}
                <span className="min-w-0 flex-1 sm:truncate">{eventText(row.event)}</span>
                <span className="num shrink-0 text-2xs text-ink-3" title={row.hash}>
                  {shortHash(row.hash)}
                </span>
              </button>
              {isOpen && (
                <pre tabIndex={0} className="scroll-quiet max-h-96 overflow-auto border-t bg-canvas px-4 py-3 font-mono text-2xs break-words whitespace-pre-wrap text-ink-2">
                  {readable(row)}
                </pre>
              )}
            </li>
          );
        })}
      </ol>
      {rows.length > shown && (
        <Button className="mt-3" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - shown)} older rows
        </Button>
      )}
    </div>
  );
}
