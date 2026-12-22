import type { ReactNode } from "react";
import { cx } from "../classes";

export function Section({ id, title, note, aside, children, flush = false }: { id: string; title: string; note?: ReactNode; aside?: ReactNode; children?: ReactNode; flush?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-14 border-b px-4 py-5 last:border-b-0 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className="text-base">
          {title}
        </h2>
        {aside}
      </div>
      {note && <p className="mt-0.5 max-w-[78ch] text-ink-2">{note}</p>}
      {children && <div className={cx(flush ? "mt-3" : "mt-4")}>{children}</div>}
    </section>
  );
}

/** A step that has not started keeps its place, so the page never jumps when it does. */
export function Later({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line-strong px-3 py-3 text-ink-3">{children}</p>;
}
