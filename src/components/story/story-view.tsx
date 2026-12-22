"use client";

import { Check, ChevronLeft, ChevronRight, FastForward, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { IncidentView } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { nextBeat, STORY_STEPS, toScenes, type Scene } from "@/lib/story";
import { storyStore, type StoryState } from "@/lib/story-store";
import { Button, cx, StatusIcon } from "../ui";
import { SceneView } from "./scenes";

/** Tells one incident a scene at a time. The engine is long done; the reader sets the pace. */
export function StoryView({ view, story, onEnd }: { view: IncidentView; story: StoryState; onEnd: () => void }) {
  const { engine, resumeEngine, goAhead } = useFaultline();
  const scenes = useMemo(() => toScenes(view), [view]);
  const at = Math.min(story.scene, scenes.length - 1);
  const scene = scenes[at]!;
  const beat = Math.min(story.beat, scene.beats.length - 1);
  const closed = view.outcome !== "open";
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

  // A new scene starts at its top, which matters on phones. The braces matter too: scrollTo
  // returns a promise in new browsers, and an effect may only return its clean-up.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [at]);

  // On a small screen the newest part would arrive out of sight. A verdict changes the title, so
  // that one brings the reader back up.
  const verdict = beat === scene.beats.length - 1 && ["rebuild", "test", "skeptic", "repair", "rollout"].includes(scene.kind);
  useEffect(() => {
    if (!playing || beat === 0) return;
    const t = window.setTimeout(() => window.scrollTo({ top: verdict ? 0 : document.documentElement.scrollHeight, behavior: "smooth" }), 80);
    return () => window.clearTimeout(t);
  }, [beat, playing, verdict]);

  const lastOfLive = at === scenes.length - 1 && !closed;
  return (
    <div className={cx("flex flex-1 flex-col", !playing && "held")}>
      <Rail scenes={scenes} at={at} onPick={goTo} />
      <section aria-label="What is happening" className="flex flex-1 items-start justify-center overflow-x-clip px-4 pt-9 pb-10 sm:px-8 sm:pt-12 lg:items-center lg:pt-8">
        <div key={scene.id} className="arrive w-full max-w-[1040px]">
          <SceneView view={view} scene={scene} beat={beat} />
        </div>
      </section>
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
      <footer className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 border-t bg-canvas/95 backdrop-blur md:bottom-0">
        <div className="h-0.5 bg-line">
          <div key={key} className={cx("h-full bg-accent", more || over ? "fill" : "working")} style={{ "--long": `${ms}ms`, "--from": done / total, "--to": (done + ms) / total } as CSSProperties} />
        </div>
        <div className="flex h-16 items-center gap-2 px-3 sm:px-6">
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
            {deciding ? "Waiting for you" : !more && !over && !stopped ? <span className="flex items-center gap-2"><StatusIcon status="running" /> The engine is working</span> : "Shown at reading speed"}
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

/** One straight line from the alarm to the report. */
function Rail({ scenes, at, onPick }: { scenes: Scene[]; at: number; onPick: (n: number) => void }) {
  // A second look goes back to the suspects, and so does the line.
  const now = STORY_STEPS.findIndex((s) => s.id === scenes[at]!.step);
  const within = scenes.filter((s) => s.step === scenes[at]!.step);
  const part = (within.indexOf(scenes[at]!) + 0.5) / within.length;
  const share = (now + part) / STORY_STEPS.length;
  return (
    <nav aria-label="Steps" className="border-b px-4 pt-4 pb-3 sm:px-8">
      <div className="relative mx-auto max-w-[1040px]">
        <div aria-hidden className="absolute inset-x-0 top-[11px] h-0.5 rounded-full bg-press">
          <div className="h-full rounded-full bg-accent transition-[width] duration-1000" style={{ width: `${share * 100}%` }} />
        </div>
        <ol className="relative grid grid-cols-8">
          {STORY_STEPS.map((s, i) => {
            const first = scenes.findIndex((x) => x.step === s.id);
            const done = i < now && first !== -1;
            const here = i === now;
            return (
              <li key={s.id} aria-current={here ? "step" : undefined} className="flex justify-center">
                <button type="button" onClick={() => onPick(first)} disabled={first === -1 || first > at} aria-label={s.label} className="flex min-h-10 min-w-10 flex-col items-center gap-1.5 disabled:cursor-default">
                  <span className={cx("flex size-6 items-center justify-center rounded-full border-2 transition-colors duration-500", here ? "border-accent bg-accent text-canvas shadow-[0_0_20px_-2px_var(--accent)]" : done ? "border-accent bg-canvas text-accent" : "border-press bg-canvas")}>
                    {done ? <Check size={12} strokeWidth={3.5} aria-hidden /> : here ? <span className="size-2 rounded-full bg-canvas" /> : null}
                  </span>
                  <span className={cx("text-xs max-sm:sr-only", here ? "font-medium text-ink" : done ? "text-ink-2" : "text-ink-3")}>{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <p aria-hidden className="mt-1 text-center text-xs font-medium sm:hidden">
          {STORY_STEPS[now]!.label}
        </p>
      </div>
    </nav>
  );
}
