import { useSyncExternalStore } from "react";
import type { Wish } from "./world/engine";
import type { PlayState, SceneName } from "./world/scenes";

/**
 * The page and the scene behind it share one small record. Sections and scrolling write to it,
 * the scene reads it every frame, and React only hears about the parts that change the words.
 */
export const wish: Wish = {
  scene: "hero",
  dive: 0,
  play: { broken: true, gone: null },
  rollout: 0,
  healed: false,
  lift: 0,
  visible: true,
};

/** The story, in order. `long` steps get more scrolling because more happens in them. */
export const STEPS = [
  { scene: "break", long: 1 },
  { scene: "suspects", long: 1 },
  { scene: "copies", long: 1 },
  { scene: "test", long: 1.15 },
  { scene: "proof", long: 1.15 },
  { scene: "repair", long: 1.9 },
] as const satisfies { scene: SceneName; long: number }[];
export const STORY_LENGTH = STEPS.reduce((n, s) => n + s.long, 0);

/** loading: nothing drawn yet. live: moving. still: one drawing per step. poster: pictures only. */
export type Mode = "loading" | "live" | "still" | "poster";

interface Told {
  step: number;
  rollout: number;
  mode: Mode;
  healed: boolean;
  scene: SceneName;
  play: PlayState;
}
const FIRST: Told = { step: 0, rollout: 0, mode: "loading", healed: false, scene: "hero", play: wish.play };
let told = FIRST;
const listeners = new Set<() => void>();

export function tell(change: Partial<Told>) {
  if ((Object.keys(change) as (keyof Told)[]).every((k) => told[k] === change[k])) return;
  told = { ...told, ...change };
  for (const l of listeners) l();
}
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
export const useStage = () =>
  useSyncExternalStore(
    subscribe,
    () => told,
    () => FIRST,
  );
export function setPlay(play: PlayState) {
  if (play.broken === wish.play.broken && play.gone === wish.play.gone) return;
  wish.play = play;
  tell({ play });
}
export const stageMode = () => told.mode;

/** Works out from the scroll position what the scene should be. */
export function measure() {
  const top = (id: string) => document.getElementById(id)?.getBoundingClientRect();
  const h = window.innerHeight;
  const [story, play, proof, end] = [top("story"), top("try"), top("proof"), top("end")];
  if (!story || !play || !proof || !end) return;

  wish.lift = 0;
  wish.dive = 0;
  if (end.top < h) wish.scene = "end";
  else if (play.top < h * 0.5) {
    wish.scene = "play";
    wish.lift = Math.max(0, -play.top);
  } else if (story.top > 0) {
    wish.scene = "hero";
    wish.dive = Math.min(1, Math.max(0, (1 - story.top / h - 0.08) / 0.86));
  } else {
    let at = Math.min(0.9999, -story.top / Math.max(1, story.height - h)) * STORY_LENGTH;
    let step = 0;
    while (step < STEPS.length - 1 && at >= STEPS[step]!.long) at -= STEPS[step++]!.long;
    wish.scene = STEPS[step]!.scene;
    const through = at / STEPS[step]!.long;
    wish.rollout = wish.scene !== "repair" ? 0 : through > 0.6 ? 100 : through > 0.36 ? 50 : through > 0.12 ? 10 : 0;
    tell({ step, rollout: wish.rollout });
  }
  if (story.top > 0) tell({ step: 0, rollout: 0 });
  wish.healed = wish.scene === "end" && end.top < h * 0.45;
  wish.visible = !(proof.top <= 0 && proof.bottom >= h);
  tell({ healed: wish.healed, scene: wish.scene });

  // The picture steps aside while one headline leaves and the next one passes over it.
  const clear = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
  const away = play.top > 0 && play.top < h ? Math.max(clear(0.62, 0.95, play.top / h), clear(0.16, 0, play.top / h)) : 1;
  const back = end.top > 0 && end.top < h ? clear(0.26, 0, end.top / h) : 1;
  const root = document.documentElement.style;
  root.setProperty("--lp-picture", String(Math.min(away, back)));
}
