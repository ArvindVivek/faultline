import type { ReactNode } from "react";

/** The top of every page but the live one: a big name, one line, and room to breathe. */
export function PageTop({ title, line, action }: { title: string; line: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-10 pb-8 sm:pt-14">
      <div className="min-w-0">
        <h1 className="font-display text-[34px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[46px]">{title}</h1>
        <p className="mt-2.5 max-w-[56ch] text-lg text-ink-2">{line}</p>
      </div>
      {action}
    </header>
  );
}

export const PAGE = "mx-auto w-full max-w-[1080px] px-4 pb-20 sm:px-8";
