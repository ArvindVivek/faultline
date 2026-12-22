import type { ReactNode } from "react";

/** The slim row at the top of every list page: a name, one line, and what can be done here. */
export function PageTop({ title, line, action }: { title: string; line: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2.5 sm:px-6">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="min-w-0 flex-1 basis-64 text-ink-2 max-sm:basis-full">{line}</p>
      {action}
    </header>
  );
}

export const PAGE = "w-full min-w-0 pb-16";

export interface Fact {
  name: string;
  value: ReactNode;
}

/** Counted figures in one line of cells. Phones get two to a row. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px border-b bg-line md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
      {items.map((f) => (
        <div key={f.name} className="flex flex-col-reverse justify-end bg-canvas px-4 py-2 max-md:last:odd:col-span-full md:first:pl-6 xl:px-6">
          <dd className="num text-base text-ink">{f.value}</dd>
          <dt className="text-xs text-ink-3">{f.name}</dt>
        </div>
      ))}
    </dl>
  );
}

/** A titled part of a page, with a thin line above it. */
export function Block({ id, title, line, meta, children }: { id: string; title: string; line?: ReactNode; meta?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-b">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 pt-6 pb-3 sm:px-6">
        <h2 id={id} className="text-lg">
          {title}
        </h2>
        {line && <p className="max-w-[80ch] min-w-0 text-ink-2">{line}</p>}
        {meta && <span className="num text-xs text-ink-3 sm:ml-auto">{meta}</span>}
      </div>
      {children}
    </section>
  );
}
