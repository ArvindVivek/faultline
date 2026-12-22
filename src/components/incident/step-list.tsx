"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import type { IncidentView } from "@/core/types";
import { timesOf, type Scene } from "@/lib/story";
import { cx, StatusIcon, type Status } from "../ui";
import { StepBody, stepTitle, stepVerb } from "./steps";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function statusOf(view: IncidentView, scene: Scene, active: boolean): Status {
  if (active) return scene.kind === "approve" && view.approval === "waiting" ? "wait" : "running";
  if (scene.kind === "alarm") return "fail";
  if (scene.kind === "rollout" && view.rolledBack) return "fail";
  return "ok";
}

/** One step of the investigation: what was done, what came out, and the evidence under it. */
function Step({ view, scene, beat, active, open, onToggle, last, time, innerRef }: { view: IncidentView; scene: Scene; beat: number; active: boolean; open: boolean; onToggle?: () => void; last: boolean; time?: { from: number; to: number }; innerRef?: Ref<HTMLLIElement> }) {
  const title = stepTitle({ view, scene, beat });
  const head = (
    <>
      <span className="num w-[74px] shrink-0 text-xs text-ink-3">{stepVerb(scene)}</span>
      <span className={cx("min-w-0 flex-1 text-balance", active ? "text-lg leading-6 font-semibold" : "text-sm")}>{title}</span>
      {time && time.to >= 50 && <span title="When the engine finished this, after the alarm" className="num shrink-0 text-xs text-ink-3 max-sm:hidden">+{seconds(time.to)}</span>}
    </>
  );
  return (
    <li ref={innerRef} className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 scroll-mt-28">
      {!last && <span aria-hidden className="absolute top-7 bottom-[-10px] left-[9.5px] w-px bg-line-strong" />}
      <span className={cx("flex h-10 items-center justify-center", active && "h-11")}><StatusIcon status={statusOf(view, scene, active && (beat < scene.beats.length - 1 || view.approval === "waiting"))} size={16} className="bg-canvas" /></span>
      {active ? (
        <section aria-label="What is happening" className="min-w-0 pb-6">
          <h2 className="flex min-h-11 items-center gap-2">{head}</h2>
          <div className="mt-1"><StepBody view={view} scene={scene} beat={beat} /></div>
        </section>
      ) : (
        <div className="min-w-0">
          <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-10 w-full items-center gap-2 rounded-md text-left hover:bg-hover">
            {head}
            <ChevronRight size={14} aria-hidden className={cx("mr-1 shrink-0 text-ink-3 transition-transform duration-(--fast)", open && "rotate-90")} />
          </button>
          {open && <div className="pt-1 pb-5"><StepBody view={view} scene={scene} beat={beat} /></div>}
        </div>
      )}
    </li>
  );
}

/** Every step so far, on one line from the alarm down. `at` is the step being worked on now. */
export function StepList({ view, scenes, at, beat, activeRef, tail }: { view: IncidentView; scenes: Scene[]; at: number | null; beat: number; activeRef?: Ref<HTMLLIElement>; tail?: ReactNode }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const times = timesOf(view);
  const shown = at === null ? scenes : scenes.slice(0, at + 1);
  const toggle = (id: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const all = shown.length > 0 && shown.every((s) => open.has(s.id));
  return (
    <>
      {at === null && (
        <div className="mb-1 flex justify-end">
          <button type="button" onClick={() => setOpen(all ? new Set() : new Set(shown.map((s) => s.id)))} className="tap text-xs text-ink-2 hover:text-ink">
            {all ? "Close all" : "Open all"}
          </button>
        </div>
      )}
      <ol>
        {shown.map((s, i) => (
          <Step key={s.id} view={view} scene={s} beat={i === at ? beat : s.beats.length - 1} active={i === at} open={open.has(s.id)} onToggle={() => toggle(s.id)} last={i === shown.length - 1} time={times.get(s.id)} innerRef={i === at ? activeRef : undefined} />
        ))}
      </ol>
      {tail}
    </>
  );
}
