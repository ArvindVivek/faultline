"use client";

import { ChevronRight, ShieldX } from "lucide-react";
import type { AnswerSource, IncidentView } from "@/core/types";
import { SOURCE_INFO } from "@/lib/format";
import { cx, Tag } from "../ui";

export function SourceTag({ source }: { source: AnswerSource }) {
  const s = SOURCE_INFO[source];
  return <Tag title={s.plain}>{s.label}</Tag>;
}

export function EvidenceChips({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {ids.map((id) => (
        <span key={id} title={`Evidence ${id}. Code checked that it exists.`} className="num inline-block h-[18px] max-w-full truncate rounded-sm leading-[18px] bg-hover px-1.5 text-2xs text-ink-2">
          {id.replace(":", " ")}
        </span>
      ))}
    </span>
  );
}

/** Something tried to get past the rules. Quiet, but never hidden. */
export function BlockedRows({ view }: { view: IncidentView }) {
  if (view.blocked.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2">
      {view.blocked.map((b, i) => (
        <li key={i} className="enter flex gap-3 rounded-md border border-fail-line px-3.5 py-3">
          <ShieldX size={16} aria-hidden className="mt-0.5 shrink-0 text-fail" />
          <div className="min-w-0">
            <p className="break-words">
              <span className="font-medium text-fail">Blocked.</span> {b.what}
            </p>
            <p className="mt-0.5 text-ink-2">{b.reason}</p>
            <ol aria-label="The path it took" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              {b.path.map((p, n) => (
                <li key={n} className="flex items-center gap-1.5">
                  {n > 0 && <ChevronRight size={12} aria-hidden className="text-ink-3" />}
                  <span className={cx("rounded-sm px-1.5 py-0.5 first-letter:uppercase", n === b.path.length - 1 ? "bg-fail-soft font-medium text-fail" : "bg-hover text-ink-2")}>
                    <span className="inline-block first-letter:uppercase">{p}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </li>
      ))}
    </ul>
  );
}
