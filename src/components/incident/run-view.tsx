"use client";

import { Check, ChevronLeft, ChevronRight, FastForward, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { IncidentView } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { nextBeat, STORY_STEPS, rowsTold, toldSoFar, toScenes, type Scene } from "@/lib/story";
import { storyStore, type StoryState } from "@/lib/story-store";
import { Button, cx, StatusIcon } from "../ui";
import { Properties } from "./properties";
import { StepList } from "./step-list";

/** One incident as a growing list of steps. The engine is long done; the reader sets the pace. */
export function RunView({ view, story, onEnd }: { view: IncidentView; story: StoryState; onEnd: () => void }) {
  const { engine, resumeEngine, goAhead } = useFaultline();
  const scenes = useMemo(() => toScenes(view), [view]);
  const at = Math.min(story.scene, scenes.length - 1);
  const scene = scenes[at]!;
  const beat = Math.min(story.beat, scene.beats.length - 1);
  const closed = view.outcome !== "open";
  const told = useMemo(() => toldSoFar(view, at), [view, at]);
  const stopped = !closed && engine === "stopped";
  const deciding = scene.kind === "approve" && view.approval === "waiting";
  const more = nextBeat(scenes, { scene: at, beat }) !== null;
  const over = closed && !more;
  const { playing } = story;

  // The clock. It restarts for every beat, so a beat is never cut short.
  const since = useRef({ key: "", at: 0 });
  const key = `${view.id}:${at}:${beat}`;
  const ms = scene.beats[beat]?.ms ?? 1000;
  // One bar for the whole scene, not one for every beat.
  const total = scene.beats.reduce((n, b) => n + b.ms, 0);
  const done = scene.beats.slice(0, beat).reduce((n, b) => n + b.ms, 0);
  useEffect(() => {
    if (since.current.key !== key) since.current = { key, at: Date.now() };
    if (!playing || (!more && !over)) return;
    const left = Math.max(30, since.current.at + ms - Date.now());
    const t = window.setTimeout(() => (over ? onEnd() : storyStore.advance(view)), left);
    return () => window.clearTimeout(t);
  }, [key, ms, playing, more, over, view, onEnd]);

  // The engine holds the approved repair back until the reader is here.
  const live = scene.step === "rollout";
  useEffect(() => {
    if (live && engine === "running") goAhead();
  }, [live, engine, goAhead]);

  const goTo = (n: number) => (n >= scenes.length ? closed && onEnd() : storyStore.goTo(view, Math.max(0, n)));
  // The first press shows the rest of the scene, so stepping by hand never skips a result.
  const next = () => void (storyStore.finish(view) || goTo(at + 1));
  const keys = useRef({ goTo, next, at, playing });
  useEffect(() => {
    keys.current = { goTo, next, at, playing };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const k = keys.current;
      if (e.key === "ArrowRight") k.next();
      else if (e.key === "ArrowLeft") k.goTo(k.at - 1);
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        storyStore.setPlaying(!k.playing);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Keeps the step being worked on in view: its head first, and its newest line as it grows.
  const active = useRef<HTMLLIElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const frame = window.setTimeout(() => {
      const box = active.current?.getBoundingClientRect();
      if (!box) return;
      const top = 112;
      const floor = (bar.current?.getBoundingClientRect().top ?? window.innerHeight) - 12;
      const by = beat === 0 || !playing ? box.top - top : Math.max(0, box.bottom - floor);
      if (beat === 0 && box.top >= top && box.bottom <= floor) return;
      if (Math.abs(by) > 4) window.scrollBy({ top: by, behavior: "smooth" });
    }, 60);
    return () => window.clearTimeout(frame);
  }, [at, beat, playing]);

  const lastOfLive = at === scenes.length - 1 && !closed;
  return (
    <div className={cx("flex flex-1 flex-col", !playing && "held")}>
      <Rail scenes={scenes} at={at} onPick={goTo} />
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 px-4 pt-5 pb-10 sm:px-6 lg:border-r">
          <div className="mx-auto max-w-[840px]">
            <p className="mb-3 text-xs text-ink-3"><span className="num">{view.id}</span> {view.facts.title}</p>
            <StepList view={view} scenes={scenes} at={at} beat={beat} activeRef={active} />
          </div>
        </div>
        <div className="max-lg:hidden"><div className="sticky top-[93px]"><Properties view={told} step={scene} rows={rowsTold(view, at).length} busy={playing && !over} stopped={stopped} /></div></div>
      </div>
      {stopped && (
        <div role="status" className="arrive mx-auto mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-wait-line bg-raised px-5 py-3">
          <span className="text-base">
            <span className="font-medium">The engine was stopped.</span> <span className="text-ink-2">Every finished step is saved.</span>
          </span>
          <Button look="primary" size="lg" onClick={resumeEngine}>
            <Play size={14} aria-hidden /> Resume
          </Button>
        </div>
      )}
      <footer ref={bar} className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 border-t bg-canvas/95 backdrop-blur md:bottom-0">
        <div className="h-px bg-line">
          <div key={key} className={cx("h-full bg-accent", more || over ? "fill" : "working")} style={{ "--long": `${ms}ms`, "--from": done / total, "--to": (done + ms) / total } as CSSProperties} />
        </div>
        <div className="flex h-14 items-center gap-2 px-3 sm:px-6">
          <Button size="lg" look="quiet" onClick={() => goTo(at - 1)} disabled={at === 0} aria-label="Back" className="px-3!">
            <ChevronLeft size={18} aria-hidden />
          </Button>
          <Button size="lg" onClick={() => storyStore.setPlaying(!playing)} className="w-[104px]">
            {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button size="lg" look="quiet" onClick={next} disabled={lastOfLive && !more} aria-label="Next" className="px-3!">
            <ChevronRight size={18} aria-hidden />
          </Button>
          <span role="status" className="min-w-0 flex-1 truncate px-2 text-ink-2 max-sm:invisible">
            {deciding ? "Waiting for you" : !more && !over && !stopped ? <span className="flex items-center gap-2"><StatusIcon status="running" /> The engine is working</span> : "Slowed down to reading speed"}
          </span>
          {closed ? (
            <Button look="quiet" size="lg" onClick={onEnd}>
              Skip to report
            </Button>
          ) : (
            <Button look="quiet" size="lg" onClick={() => goTo(scenes.length - 1)} disabled={lastOfLive}>
              <FastForward size={15} aria-hidden /> Catch up
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

/** The whole way from the alarm to the report, and where it is now. */
function Rail({ scenes, at, onPick }: { scenes: Scene[]; at: number; onPick: (n: number) => void }) {
  // A second round goes back to the suspects, and so does the mark.
  const now = STORY_STEPS.findIndex((s) => s.id === scenes[at]!.step);
  return (
    <nav aria-label="Steps" className="sticky top-12 z-10 border-b bg-canvas">
      <ol className="flex h-11 items-stretch px-2 sm:px-4">
        {STORY_STEPS.map((s, i) => {
          const first = scenes.findIndex((x) => x.step === s.id);
          const here = i === now;
          const done = i < now && first !== -1;
          return (
            <li key={s.id} aria-current={here ? "step" : undefined} className={cx("flex min-w-0 md:flex-1", here ? "max-md:flex-none" : "max-md:flex-1")}>
              <button type="button" onClick={() => onPick(first)} disabled={first === -1 || first > at} aria-label={s.label} className={cx("-mb-px flex min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 px-1 text-xs transition-colors duration-300 disabled:cursor-default sm:justify-start sm:px-2", here ? "border-accent font-medium text-ink" : done ? "border-line-strong text-ink-2 hover:text-ink" : "border-transparent text-ink-3")}>
                {done ? <Check size={12} strokeWidth={2.6} aria-hidden className="shrink-0" /> : <span aria-hidden className={cx("num shrink-0 text-2xs", here && "text-accent")}>{i + 1}</span>}
                <span className={cx("truncate", !here && "max-md:hidden")}>{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
