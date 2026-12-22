"use client";

import { Check, ChevronRight } from "lucide-react";
import { useState } from "react";
import { FAULT_INFO } from "@/core/scenarios";
import type { FaultId } from "@/core/types";
import { plural } from "@/lib/format";
import { Block } from "./page-top";
import { cx } from "./ui";

type Result = "right" | "half" | "none";
type When = "before" | "after";
interface SweepRow {
  title: string;
  truth: string[];
  before: Result;
  after: Result;
}
export interface SweepData {
  generatedAt: string;
  note: string;
  before: Record<Result, number>;
  after: Record<Result, number>;
  rows: SweepRow[];
}

const FAULTS = Object.keys(FAULT_INFO) as FaultId[];
const WORD: Record<Result, string> = { right: "Full cause proven", half: "Proof was incomplete or wrong", none: "Nothing proven" };
const WHEN: Record<When, string> = { before: "Before the fix", after: "After the fix" };

/** The square of one outage: its two faults by position, or the same one twice when it is alone. */
function place(row: SweepRow): string | null {
  const found = FAULTS.flatMap((id, i) => (row.truth.includes(FAULT_INFO[id].label) ? [i] : []));
  const [a, b = a] = found;
  return a === undefined || b === undefined || found.length > 2 ? null : `${b}:${a}`;
}

function Mark({ result, className }: { result: Result; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "flex aspect-square items-center justify-center rounded-xs border",
        result === "right" ? "border-transparent bg-ink/15 text-ink" : result === "half" ? "border-ink-2 bg-[linear-gradient(135deg,var(--ink-2)_50%,transparent_50%)]" : "border-ink-3",
        className,
      )}
    >
      {result === "right" && <Check strokeWidth={3.4} className="size-[62%]" />}
    </span>
  );
}

function Matrix({ when, cells, onPick }: { when: When; cells: Map<string, SweepRow>; onPick: (r: SweepRow | null) => void }) {
  return (
    <table className="w-full max-w-[440px] table-fixed border-separate border-spacing-[2px]" onPointerLeave={() => onPick(null)}>
      <caption className="sr-only">{WHEN[when]}. Each square is one outage, made of the fault in its row and the fault in its column.</caption>
      <colgroup>
        <col className="w-[120px]" />
        {FAULTS.map((f) => (
          <col key={f} />
        ))}
      </colgroup>
      <tbody>
        {FAULTS.map((f, r) => (
          <tr key={f}>
            <th scope="row" className="pr-1.5 text-right text-2xs font-normal whitespace-nowrap text-ink-2">
              {FAULT_INFO[f].label}
            </th>
            {FAULTS.slice(0, r + 1).map((g, c) => {
              const row = cells.get(`${r}:${c}`);
              return (
                <td key={g} className="p-0" onPointerEnter={() => row && onPick(row)} onClick={() => row && onPick(row)}>
                  {row && (
                    <>
                      <Mark result={row[when]} className="hover:outline-2 hover:outline-offset-1 hover:outline-accent" />
                      <span className="sr-only">{WORD[row[when]]}</span>
                    </>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td />
          {FAULTS.map((f) => (
            <th key={f} scope="col" className="p-0 pt-1 align-top text-2xs font-normal text-ink-2">
              <span className="mx-auto block rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{FAULT_INFO[f].label}</span>
            </th>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

function Score({ when, data }: { when: When; data: SweepData }) {
  const n = data[when];
  return (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <h3 className="text-sm font-medium">{WHEN[when]}</h3>
      <p className="text-xs text-ink-2">
        <span className="num text-ink">
          {n.right} of {data.rows.length}
        </span>{" "}
        fully proven, <span className="num">{n.half}</span> incomplete or wrong, <span className="num">{n.none}</span> not proven
      </p>
    </div>
  );
}

/** Every single fault and every pair, so there is no lucky choice of examples. */
export function SweepSection({ data, measured }: { data: SweepData; measured: string }) {
  const [shown, setShown] = useState<When>("after");
  const [picked, setPicked] = useState<SweepRow | null>(null);
  if (data.rows.length === 0) return null;
  const cells = new Map<string, SweepRow>();
  for (const row of data.rows) {
    const at = place(row);
    if (at) cells.set(at, row);
    else console.error("sweep: no square for", row.title);
  }
  return (
    <Block
      id="sweep"
      title="Every outage you can build"
      line={`${FAULTS.length} faults, alone and in every pair. The first run missed ${data.before.half + data.before.none}, so we fixed the flaw and ran all ${data.rows.length} again.`}
      meta={measured}
    >
      <div className="border-t px-4 pt-3 pb-4 sm:px-6">
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
          {(["right", "half", "none"] as const).map((r) => (
            <li key={r} className="flex items-center gap-2">
              <Mark result={r} className="w-3.5" /> {WORD[r]}
            </li>
          ))}
        </ul>
        <div role="group" aria-label="Which results to show" className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-line-strong/50 lg:hidden">
          {(["before", "after"] as const).map((w) => (
            <button key={w} type="button" aria-pressed={shown === w} onClick={() => setShown(w)} className={cx("tap h-9 text-xs font-medium focus-visible:-outline-offset-2", shown === w ? "bg-press text-ink" : "bg-panel text-ink-2 hover:bg-hover")}>
              {WHEN[w]}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-x-10 lg:grid-cols-2">
          {(["before", "after"] as const).map((w) => (
            <div key={w} className={cx("min-w-0", shown !== w && "max-lg:hidden")}>
              <Score when={w} data={data} />
              <div className="mt-3">
                <Matrix when={w} cells={cells} onPick={setPicked} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 min-h-10 text-xs text-ink-2 sm:min-h-5">
          {picked ? (
            <>
              <span className="font-medium text-ink">{picked.title}.</span> Before: {WORD[picked.before].toLowerCase()}. After: {WORD[picked.after].toLowerCase()}.
            </>
          ) : (
            "Touch a square to see which outage it is. The last one in a row is that fault alone."
          )}
        </p>
      </div>
      <details className="group/all border-t">
        <summary className="tap flex h-9 list-none items-center gap-2 px-4 text-xs font-medium text-ink-2 hover:bg-raised hover:text-ink focus-visible:-outline-offset-2 sm:px-6">
          <ChevronRight size={13} aria-hidden className="transition-transform duration-(--fast) group-open/all:rotate-90" />
          Show all {plural(data.rows.length, "outage")} as a list
        </summary>
        <ul className="border-t">
          {data.rows.map((r) => (
            <li key={r.title} className="grid gap-x-6 gap-y-0.5 border-b px-4 py-2 text-xs last:border-b-0 sm:px-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <span className="font-medium">{r.title}</span>
              <span className="text-ink-2">Before: {WORD[r.before].toLowerCase()}</span>
              <span className="text-ink-2">After: {WORD[r.after].toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </details>
      <p className="border-t px-4 py-3 text-xs text-ink-2 sm:px-6 lg:pr-[calc(100%-92ch)]">{data.note}</p>
    </Block>
  );
}
