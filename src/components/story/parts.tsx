import { Check, Database, GitCommitHorizontal, Landmark, LoaderCircle, SlidersHorizontal, Users, X, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { Change, ChangeOp, Fingerprint, RunResult } from "@/core/types";
import { NODE_LABEL } from "@/lib/format";
import { RunTrace } from "../charts";
import { cx } from "../classes";

export const wait = (s: number) => ({ "--wait-for": `${s}s` }) as CSSProperties;

/** Text that arrives word by word, at about the speed a model writes. */
export function Words({ text, after = 0, each = 0.055 }: { text: string; after?: number; each?: number }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(" ").map((w, i) => (
          <span key={i}>
            <span className="word" style={wait(after + i * each)}>
              {w}
            </span>{" "}
          </span>
        ))}
      </span>
    </>
  );
}

const CHANGE_ICON: Record<ChangeOp["t"], LucideIcon> = { deploy: GitCommitHorizontal, setting: SlidersHorizontal, migration: Database, traffic: Users, bank: Landmark };

export function ChangeIcon({ change, size = 18, className }: { change: Change; size?: number; className?: string }) {
  const Icon = CHANGE_ICON[change.op.t];
  return <Icon size={size} strokeWidth={1.8} aria-hidden className={className} />;
}

/** One suspect as an object you can pick up: an icon, a name and where it lives. */
export function Suspect({ change, state = "open", note, big = false, style, className }: { change: Change; state?: "open" | "cleared" | "guilty"; note?: ReactNode; big?: boolean; style?: CSSProperties; className?: string }) {
  return (
    <div style={style} className={cx("flex min-w-0 items-center gap-3.5 rounded-xl border bg-panel text-left", big ? "px-5 py-4" : "px-4 py-3", state === "guilty" ? "border-ember/60 shadow-[0_0_44px_-14px_var(--ember)]" : "border-line-strong", state === "cleared" && "opacity-55", className)}>
      <span className={cx("flex shrink-0 items-center justify-center rounded-lg", big ? "size-11" : "size-9", state === "guilty" ? "bg-ember/15 text-ember" : "bg-raised text-ink-2")}>
        <ChangeIcon change={change} size={big ? 21 : 17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block font-medium text-balance [overflow-wrap:anywhere]", big ? "text-lg" : "text-base leading-5")}>{change.title}</span>
        <span className="block text-ink-2">{note ?? NODE_LABEL[change.service]}</span>
      </span>
    </div>
  );
}

/** A thinking agent: a calm core with something always turning around it. */
export function Orb({ icon: Icon, busy, size = 112, tone = "accent" }: { icon: LucideIcon; busy: boolean; size?: number; tone?: "accent" | "ember" | "ok" | "fail" | "ink" }) {
  const color = { accent: "var(--accent)", ember: "var(--ember)", ok: "var(--ok)", fail: "var(--fail)", ink: "var(--ink-2)" }[tone];
  return (
    <span className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size, color }}>
      <span aria-hidden className={cx("absolute inset-0 rounded-full opacity-90 blur-2xl", busy && "breathe")} style={{ background: `radial-gradient(circle, color-mix(in oklab, ${color} 34%, transparent), transparent 68%)` }} />
      <svg viewBox="0 0 100 100" aria-hidden className={cx("absolute inset-0 size-full", busy && "orbit")} style={{ "--long": "5s" } as CSSProperties}>
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray={busy ? "52 237" : "289 0"} className="transition-[stroke-dasharray] duration-700" />
        {busy && <circle cx="96" cy="50" r="2.6" fill="currentColor" />}
      </svg>
      <span className="relative flex size-[62%] items-center justify-center rounded-full border border-current/25 bg-panel">
        <Icon size={size * 0.27} strokeWidth={1.6} aria-hidden />
      </span>
    </span>
  );
}

/** Three copies of the shop, each drawing its own line, then the result. */
/** A copy can fail another way than the shop did, such as by being slow. Draw the way it failed. */
function shows(run: RunResult, kind: Fingerprint["kind"], max: number): { kind: Fingerprint["kind"]; max: number } {
  if (kind === "slow" || !run.failed || run.series.some((s) => s.errorRate >= 0.05)) return { kind, max };
  return { kind: "slow", max: Math.max(1300, ...run.series.map((s) => s.p95)) };
}

export function Copies({ runs, kind, max, played = true, tall = false }: { runs: (RunResult | null)[]; kind: Fingerprint["kind"]; max: number; played?: boolean; tall?: boolean }) {
  return (
    <span className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-3">
      {runs.map((r, i) => (
        <span key={i} className={cx("relative overflow-hidden rounded-lg border bg-canvas px-2 pt-2.5 pb-1.5", r && played ? (r.failed ? "border-fail-line" : "border-ok/35") : "border-line")}>
          <span className={cx("block", tall ? "h-14 sm:h-20" : "h-9 sm:h-11", !r && "working rounded-sm")}>
            {r && (
              <span className="reveal block size-full" style={wait(0.15 + i * 0.22)}>
                <RunTrace run={r} {...shows(r, kind, max)} className="size-full" />
              </span>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}

export function Result({ runs, after = 1.9 }: { runs: (RunResult | null)[]; after?: number }) {
  const done = runs.filter((r) => r !== null);
  if (done.length < runs.length || done.length === 0)
    return (
      <span className="flex items-center gap-1.5 text-ink-2">
        <LoaderCircle size={15} aria-hidden className="motion-safe:animate-spin" /> Running
      </span>
    );
  const failed = done.filter((r) => r.failed).length;
  return (
    <span className={cx("late flex items-center gap-1.5 text-base font-medium whitespace-nowrap", failed ? "text-fail" : "text-ok")} style={wait(after)}>
      {failed ? <X size={16} strokeWidth={2.6} aria-hidden /> : <Check size={16} strokeWidth={2.6} aria-hidden />}
      {failed === 0 ? "Healthy" : failed === done.length ? "Fails" : `Fails in ${failed} of ${done.length}`}
    </span>
  );
}

/** Every shopper is a dot. The repaired share turns green, step by step. */
export function Crowd({ percent, ok = true, className }: { percent: number; ok?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cx("grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[5px] sm:gap-2", className)}>
      {Array.from({ length: 100 }, (_, i) => {
        // Spread out, so the first ten are scattered through the crowd.
        const place = (i * 37) % 100;
        const on = place < percent;
        return <span key={i} className={cx("aspect-square rounded-full transition-colors duration-700", on ? (ok ? "bg-ok" : "bg-fail") : "bg-press")} style={{ transitionDelay: `${(place % 25) * 24}ms` }} />;
      })}
    </span>
  );
}

export function Stamp({ children, tone, after = 0, big = false }: { children: ReactNode; tone: "ember" | "ink"; after?: number; big?: boolean }) {
  return (
    <span className={cx("seal inline-flex items-center rounded-lg border-2 font-display font-bold tracking-tight", big ? "px-5 py-1.5 text-3xl sm:text-4xl" : "px-3 py-0.5 text-lg", tone === "ember" ? "border-ember text-ember" : "border-ink-3 text-ink-2")} style={wait(after)}>
      {children}
    </span>
  );
}
