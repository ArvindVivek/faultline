import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../classes";
import type { Source } from "./data";

export const BREAK_IT = "/app?break=1";
export const incidentPath = (id: string) => `/app/incidents/${id}`;

/** One claim in white, and what backs it in gray. */
export function Heading({ id, claim, children }: { id: string; claim: string; children: ReactNode }) {
  return (
    <h2 id={id} className="lp-h2">
      {claim} <span className="text-ink-3">{children}</span>
    </h2>
  );
}

export function Section({ id, claim, line, children }: { id: string; claim: string; line: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="lp-section">
      <div className="lp-wrap">
        <Heading id={`${id}-title`} claim={claim}>
          {line}
        </Heading>
        <div className="mt-10 sm:mt-14">{children}</div>
      </div>
    </section>
  );
}

/** What a piece of evidence shows, and which recorded incident it was taken from. */
export function Caption({ lead, children, source, className }: { lead: string; children: ReactNode; source?: Source; className?: string }) {
  return (
    <div className={cx("text-base text-ink-2", className)}>
      <p className="max-w-[58ch]">
        <span className="font-medium text-ink">{lead}</span> {children}
      </p>
      {source && (
        <Link href={incidentPath(source.id)} className="lp-link mt-1 text-xs">
          <span className="num">{source.id}</span> {source.title}
        </Link>
      )}
    </div>
  );
}
