import { useCallback, useEffect, useRef, useState } from "react";
import type { IncidentView, Phase } from "@/core/types";

const PLACE: Record<Phase, string> = {
  investigate: "investigators",
  theorize: "experiments",
  experiment: "experiments",
  challenge: "skeptic",
  repair: "repair",
  approve: "approval",
  rollout: "rollout",
  closed: "outcome",
};

/** A verdict is the point of the page, so it stays long enough to read a row of the grid. */
const VERDICT_MS = 5000;
/** Any other step stays at least this long, so quick steps do not make the page race. */
const STEP_MS = 1500;
/** The top bar, plus a little air. */
const TOP = 64;

interface Stop {
  id: string;
  /** What to center when the section is taller than the screen. */
  focus?: string;
  hold: number;
}

function reveal({ id, focus }: Stop): void {
  const section = document.getElementById(id);
  if (!section) return;
  const tall = section.offsetHeight > window.innerHeight - TOP;
  // The grid has a phone and a wide version, and only one of them is on screen.
  const inner = tall && focus ? [...section.querySelectorAll<HTMLElement>(focus)].findLast((e) => e.offsetParent !== null) : undefined;
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  (inner ?? section).scrollIntoView({ behavior, block: inner ? "center" : "start" });
}

/** Keeps the working step on screen until the reader scrolls by themselves. */
export function useFollow(view: IncidentView, running: boolean, onStory: boolean) {
  const [following, setFollowing] = useState(true);
  const { phase } = view;
  const verdicts = view.theories.filter((t) => t.verdict).map((t) => t.id);
  const newest = verdicts.join();
  const second = view.agents.lead_revised?.status ?? "";
  const seen = useRef({ phase, newest, second });
  const waiting = useRef<Stop[]>([]);
  const heldUntil = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  const move = useCallback(function next() {
    window.clearTimeout(timer.current);
    if (waiting.current.length === 0) return;
    const left = heldUntil.current - Date.now();
    if (left <= 0) {
      const stop = waiting.current.shift()!;
      reveal(stop);
      heldUntil.current = Date.now() + stop.hold;
    }
    timer.current = window.setTimeout(next, Math.max(50, heldUntil.current - Date.now()));
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!onStory) return;
    const stop = () => {
      waiting.current = [];
      setFollowing(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "].includes(e.key) && !document.querySelector("dialog[open]")) stop();
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", onKey);
    };
  }, [onStory]);

  useEffect(() => {
    const last = seen.current;
    seen.current = { phase, newest, second };
    if (!following || !onStory) return;
    // Only the newest of each kind is worth showing, but a step never pushes a verdict out.
    if (newest !== last.newest) {
      const id = newest.split(",").at(-1);
      waiting.current = [{ id: "experiments", focus: `[data-verdict="${id}"]`, hold: VERDICT_MS }];
    }
    if (second !== last.second) waiting.current = [...waiting.current.filter((s) => s.hold === VERDICT_MS), { id: "experiments", focus: "[data-second-look]", hold: second === "done" ? VERDICT_MS : STEP_MS }];
    else if (phase !== last.phase && PLACE[phase] !== PLACE[last.phase]) waiting.current = [...waiting.current.filter((s) => s.hold === VERDICT_MS), { id: PLACE[phase], focus: "[data-verdict]", hold: STEP_MS }];
    move();
  }, [phase, newest, second, following, onStory, move]);

  return {
    paused: running && onStory && !following,
    resume() {
      setFollowing(true);
      heldUntil.current = 0;
      waiting.current = [{ id: PLACE[phase], focus: "[data-verdict]", hold: STEP_MS }];
      move();
    },
  };
}
