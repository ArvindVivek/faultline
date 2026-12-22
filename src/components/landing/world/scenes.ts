import type { UnitState } from "./unit";

export type SceneName = "hero" | "break" | "suspects" | "copies" | "test" | "proof" | "repair" | "play" | "end";

/** What the visitor is doing in the "try it" part. */
export interface PlayState {
  broken: boolean;
  gone: "banner" | "coupon" | null;
}

export interface View {
  /** Where the camera looks, and the direction and distance it looks from. */
  look: [number, number, number];
  yaw: number;
  pitch: number;
  dist: number;
  /** How wide a slice of the world must stay in the picture. On a narrow screen the camera backs off to keep it. */
  width: number;
  /** Moves the picture down by this share of the screen height, to leave room for words. */
  shift: number;
}

export interface Scene {
  view: View;
  /** How far the ground reaches. Under 3 only the slab is left. */
  reach: number;
  /** 0: the copies are folded into the live shop. 1: they stand on their own. */
  spread: number;
  dawn: number;
  live: UnitState;
  left: UnitState;
  right: UnitState;
}

export const FOV = 30;

const BROKEN: UnitState = { open: 1, calm: 0, lamp: 0.62, show: 1, bannerGone: 0, couponGone: 0, mark: 0 };
const HEALED: UnitState = { ...BROKEN, open: 0, calm: 1, lamp: 1 };
const HIDDEN: UnitState = { ...BROKEN, show: 0 };

/** `healed` closes the fault in the last scene. `rollout` is the share of shoppers on the repaired version, 0 to 100. */
export function sceneFor(name: SceneName, tall: boolean, play: PlayState, rollout: number, healed: boolean): Scene {
  const one = (view: Partial<View>, live: UnitState, extra: Partial<Scene> = {}): Scene => ({
    view: { look: [0, 0.35, 0], yaw: 0.3, pitch: 0.24, dist: 10.4, width: 5.6, shift: tall ? -0.07 : -0.05, ...view },
    reach: 0,
    spread: 0,
    dawn: 0,
    live,
    left: HIDDEN,
    right: HIDDEN,
    ...extra,
  });
  const three = (left: UnitState, right: UnitState): Scene =>
    one(tall ? { look: [0, -0.35, 0], yaw: 0.12, pitch: 0.26, dist: 20, width: 10.3, shift: -0.08 } : { look: [0, 0.2, 0], yaw: 0.1, pitch: 0.2, dist: 17, width: 17.8, shift: -0.05 }, BROKEN, { spread: 1, left, right });

  switch (name) {
    case "hero":
      return one({ look: [0, 0.85, 0], yaw: 0, pitch: 0.17, dist: 14.2, width: 5.2, shift: tall ? 0.2 : 0.25 }, BROKEN, { reach: 90 });
    case "end":
      return one({ look: [0, 0.85, 0], yaw: 0, pitch: 0.17, dist: 14.2, width: 5.2, shift: tall ? 0.14 : 0.2 }, healed ? HEALED : BROKEN, { reach: 90, dawn: healed ? 1 : 0 });
    case "break":
      return one({}, BROKEN);
    case "suspects":
      return one({ look: [0, 0.75, 0], yaw: -0.16, pitch: 0.15, dist: 9.6, width: 5.0, shift: tall ? -0.07 : -0.075 }, { ...BROKEN, lamp: 0.25, mark: 1 });
    case "copies":
      return three(BROKEN, BROKEN);
    case "test":
      return three({ ...BROKEN, bannerGone: 1 }, { ...HEALED, couponGone: 1 });
    case "proof":
      return three({ ...BROKEN, bannerGone: 1 }, { ...BROKEN, mark: 0.4 });
    case "repair": {
      const left = rollout >= 100 ? 0 : rollout >= 50 ? 0.4 : rollout >= 10 ? 0.75 : 1;
      return one({ yaw: -0.32 }, { ...BROKEN, open: left, calm: left ? 0 : 1, lamp: 1 - 0.38 * left, couponGone: 1 }, { dawn: left ? 0 : 0.6 });
    }
    case "play": {
      const base = play.broken ? BROKEN : HEALED;
      const live = { ...base, bannerGone: play.gone === "banner" ? 1 : 0, couponGone: play.gone === "coupon" ? 1 : 0 };
      return one({ look: [0, 0.15, 0], yaw: 0.2, pitch: 0.2, dist: 14.6, width: 5.2, shift: tall ? -0.075 : 0.01 }, live, { dawn: play.broken ? 0 : 0.5 });
    }
  }
}
