import type { IncidentView } from "@/core/types";
import { lastReady, nextBeat, toScenes, type Playhead } from "./story";

/** Which story is on screen and how far it has been told. Kept for the tab, so a reload carries on. */
export interface StoryState extends Playhead {
  /** Null when no story is being told. */
  id: string | null;
  playing: boolean;
  /** The outage is happening now, so the rest of the app must not run ahead of the story. */
  live: boolean;
}

const KEY = "faultline:story";
const NONE: StoryState = { id: null, scene: 0, beat: 0, playing: false, live: false };

let state: StoryState = NONE;
let read = false;
const listeners = new Set<() => void>();

function set(next: StoryState): void {
  state = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows may refuse. The story then starts over after a reload.
  }
  for (const l of listeners) l();
}

export const storyStore = {
  get(): StoryState {
    if (!read && typeof window !== "undefined") {
      read = true;
      try {
        state = { ...NONE, ...(JSON.parse(sessionStorage.getItem(KEY) ?? "null") as StoryState | null) };
      } catch {
        state = NONE;
      }
    }
    return state;
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },

  start: (id: string, live: boolean) => set({ id, scene: 0, beat: 0, playing: true, live }),
  end: () => set(NONE),
  setPlaying: (playing: boolean) => set({ ...state, playing }),

  /** Moves on one beat. False when there is nothing more to show yet. */
  advance(view: IncidentView): boolean {
    const next = nextBeat(toScenes(view), state);
    if (next) set({ ...state, ...next });
    return next !== null;
  },
  /** Shows the rest of this scene at once. False when it was all there already. */
  finish(view: IncidentView): boolean {
    const here = toScenes(view)[state.scene];
    if (!here || state.beat >= lastReady(here)) return false;
    set({ ...state, beat: lastReady(here) });
    return true;
  },
  /** Jumps to a scene. While paused, the whole scene is shown at once. */
  goTo(view: IncidentView, scene: number) {
    const target = toScenes(view)[scene];
    if (target) set({ ...state, scene, beat: state.playing ? 0 : lastReady(target) });
  },
};
