/** Class helpers with no React in them, so server and client components can both call them. */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export type Look = "primary" | "plain" | "quiet" | "danger";
const LOOKS: Record<Look, string> = {
  primary: "bg-ink text-canvas hover:bg-white border-transparent",
  plain: "bg-raised text-ink hover:bg-press border-line-strong",
  quiet: "text-ink-2 hover:text-ink hover:bg-hover border-transparent",
  danger: "bg-raised text-fail hover:bg-fail-soft border-fail-line",
};

export function buttonClass(look: Look = "plain", size: "sm" | "lg" = "sm", extra?: string): string {
  return cx(
    "tap inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors duration-(--fast) disabled:opacity-50",
    size === "sm" ? "h-7 px-2.5 text-xs" : "h-10 px-4 text-base",
    LOOKS[look],
    extra,
  );
}
