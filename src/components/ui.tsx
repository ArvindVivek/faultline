"use client";

import { CircleAlert, CircleCheck, CircleDashed, CircleDot, LoaderCircle, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { buttonClass, cx, type Look } from "./classes";

export { buttonClass, cx };

// ---------------------------------------------------------------- buttons

export function Button({ look, size, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; size?: "sm" | "lg" }) {
  return <button type="button" className={buttonClass(look, size, className)} {...rest} />;
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd className={cx("inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-sm border border-line-strong bg-canvas px-1 font-sans text-2xs leading-none text-ink-3", className)}>
      {children}
    </kbd>
  );
}

// ---------------------------------------------------------------- status

export type Status = "fail" | "ok" | "wait" | "running" | "idle" | "slow";
const STATUS: Record<Status, { icon: LucideIcon; color: string }> = {
  fail: { icon: CircleAlert, color: "text-fail" },
  ok: { icon: CircleCheck, color: "text-ok" },
  wait: { icon: CircleDot, color: "text-wait" },
  slow: { icon: TriangleAlert, color: "text-wait" },
  running: { icon: LoaderCircle, color: "text-ink-2" },
  idle: { icon: CircleDashed, color: "text-ink-3" },
};

export function StatusIcon({ status, size = 14, className }: { status: Status; size?: number; className?: string }) {
  const { icon: Icon, color } = STATUS[status];
  return <Icon size={size} strokeWidth={2.1} aria-hidden className={cx("shrink-0", color, status === "running" && "motion-safe:animate-spin", className)} />;
}

export function StatusText({ status, children, className }: { status: Status; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 font-medium", STATUS[status].color, className)}>
      <StatusIcon status={status} />
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- small pieces

export function Tag({ children, title, solid = false, className }: { children: ReactNode; title?: string; solid?: boolean; className?: string }) {
  return (
    <span
      title={title}
      className={cx("inline-flex h-5 items-center gap-1 rounded-sm border px-1.5 text-2xs font-medium whitespace-nowrap", solid ? "border-ink bg-ink text-canvas" : "border-line-strong text-ink-2", className)}
    >
      {children}
    </span>
  );
}

export function Id({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("num text-xs text-ink-3", className)}>{children}</span>;
}

/** A code or setting difference. Plus and minus carry the meaning; color does not. */
export function Diff({ text, label }: { text: string; label?: ReactNode }) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-md border bg-canvas">
      {label && <figcaption className="border-b px-3 py-1.5 text-2xs text-ink-3">{label}</figcaption>}
      <pre className="py-1.5 font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {text.split("\n").map((line, i) => (
          <div
            key={i}
            className={cx(
              "pr-3 pl-[34px] -indent-[22px]", // a wrapped line hangs under its own code
              line.startsWith("+") ? "bg-white/[0.06] text-ink" : line.startsWith("-") ? "bg-white/[0.03] text-ink-2" : "text-ink-3",
            )}
          >
            {line || " "}
          </div>
        ))}
      </pre>
    </figure>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("working rounded-sm bg-raised", className)} />;
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 px-4 py-12 sm:px-6 md:py-16">
      <svg width="132" height="30" viewBox="0 0 132 30" fill="none" aria-hidden className="mb-3 text-ink-3">
        <path d="M1 24H131" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 5" />
      </svg>
      <h2 className="text-lg">{title}</h2>
      <p className="max-w-[56ch] text-ink-2">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b px-4 py-5 sm:px-6">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="text-xl">{title}</h1>
        {children && <p className="mt-1 max-w-[72ch] text-ink-2">{children}</p>}
      </div>
      {action}
    </header>
  );
}

// ---------------------------------------------------------------- dialogs

/** The browser's own dialog: it traps focus, closes on Escape and hides the page from readers. */
export function Dialog({
  open,
  onClose,
  label,
  side = false,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  side?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cx(
        "border-line-strong bg-panel text-ink shadow-[0_24px_64px_rgb(0_0_0/0.55)]",
        side
          ? "dialog-side fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[480px] border-l"
          : "dialog-center m-auto max-h-[min(86dvh,820px)] w-[calc(100%-24px)] rounded-lg border",
        className,
      )}
    >
      {open && children}
    </dialog>
  );
}

export function DialogHead({ title, children, onClose }: { title: string; children?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-lg">{title}</h2>
        {children && <p className="mt-0.5 text-ink-2">{children}</p>}
      </div>
      <Button look="quiet" aria-label="Close" onClick={onClose} className="-mr-1.5 w-7 shrink-0 px-0!">
        <X size={15} aria-hidden />
      </Button>
    </div>
  );
}
