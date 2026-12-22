"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { FAULT_INFO } from "@/core/scenarios";
import type { FaultId } from "@/core/types";
import { plural } from "@/lib/format";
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
        result === "right" ? "border-ink bg-ink text-canvas" : result === "half" ? "border-ink-2 bg-[linear-gradient(135deg,var(--ink-2)_50%,transparent_50%)]" : "border-ink-3",
        className,
      )}
    >
      {result === "right" && <Check strokeWidth={3.4} className="size-[62%]" />}
    </span>
  );
}

function Matrix({ when, cells, onPick }: { when: When; cells: Map<string, SweepRow>; onPick: (r: SweepRow | null) => void }) {
  return (
    <table className="w-full max-w-[520px] table-fixed border-separate border-spacing-[3px]" onPointerLeave={() => onPick(null)}>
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
    <div>
      <h3 className="text-sm font-medium text-ink-2">{WHEN[when]}</h3>
      <p className="mt-0.5">
        <span className="text-2xl font-semibold tracking-[-0.02em]">{n.right}</span>
        <span className="text-ink-2"> of {data.rows.length} fully proven</span>
      </p>
      <p className="text-xs text-ink-2">
        {n.half} incomplete or wrong, {n.none} not proven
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
    <section aria-labelledby="sweep" className="border-b px-4 py-5 sm:px-6">
      <h2 id="sweep" className="text-base">
        Every outage you can build
      </h2>
      <p className="mt-0.5 max-w-[78ch] text-ink-2">
        {FAULTS.length} faults, alone and in every pair. Each square is one outage, made of the fault in its row and the fault in its column. The last square of a row is that fault alone. The first run missed {data.before.half + data.before.none}. We fixed the flaw it exposed and ran all {data.rows.length} again.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-2">
        {(["right", "half", "none"] as const).map((r) => (
          <li key={r} className="flex items-center gap-2">
            <Mark result={r} className="w-3.5" /> {WORD[r]}
          </li>
        ))}
      </ul>

      <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-4 xl:gap-x-14">
        {(["before", "after"] as const).map((w) => (
          <Score key={w} when={w} data={data} />
        ))}
        <div role="group" aria-label="Which results to show" className="col-span-2 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-line-strong/50 lg:hidden">
          {(["before", "after"] as const).map((w) => (
            <button key={w} type="button" aria-pressed={shown === w} onClick={() => setShown(w)} className={cx("tap h-9 text-xs font-medium focus-visible:-outline-offset-2", shown === w ? "bg-press text-ink" : "bg-panel text-ink-2 hover:bg-hover")}>
              {WHEN[w]}
            </button>
          ))}
        </div>
        {(["before", "after"] as const).map((w) => (
          <div key={w} className={cx("min-w-0 max-lg:col-span-2", shown !== w && "max-lg:hidden")}>
            <Matrix when={w} cells={cells} onPick={setPicked} />
          </div>
        ))}
      </div>

      <p className="mt-3 min-h-10 text-xs text-ink-2 sm:min-h-5">
        {picked ? (
          <>
            <span className="font-medium text-ink">{picked.title}.</span> Before: {WORD[picked.before].toLowerCase()}. After: {WORD[picked.after].toLowerCase()}.
          </>
        ) : (
          "Point at or tap a square to see which outage it is."
        )}
      </p>
      <details className="mt-1 text-xs">
        <summary className="tap inline-flex list-none items-center text-ink-2 underline decoration-ink-3 underline-offset-[3px] hover:text-ink">Show all {plural(data.rows.length, "outage")} as a list</summary>
        <ul className="mt-2 divide-y border-y">
          {data.rows.map((r) => (
            <li key={r.title} className="grid gap-x-6 gap-y-0.5 py-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <span className="font-medium">{r.title}</span>
              <span className="text-ink-2">Before: {WORD[r.before].toLowerCase()}</span>
              <span className="text-ink-2">After: {WORD[r.after].toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </details>
      <p className="mt-3 max-w-[90ch] text-xs text-ink-3">
        {data.note} {measured}
      </p>
    </section>
  );
}
