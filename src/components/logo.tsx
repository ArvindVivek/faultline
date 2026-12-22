import { cx } from "./classes";

/** A level line that breaks and steps up: what an outage looks like on a chart. */
export function Mark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden className={cx("shrink-0", className)}>
      <path d="M1.5 12.5H8V5.5h8.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 text-base font-semibold tracking-[-0.015em]", className)}>
      <Mark />
      Faultline
    </span>
  );
}
