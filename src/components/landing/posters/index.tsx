"use client";

import type { CSSProperties } from "react";
import { useStage } from "../stage-store";
import breakTall from "./break-tall.webp";
import breakWide from "./break-wide.webp";
import copiesTall from "./copies-tall.webp";
import copiesWide from "./copies-wide.webp";
import endTall from "./end-tall.webp";
import endWide from "./end-wide.webp";
import heroTall from "./hero-tall.webp";
import heroWide from "./hero-wide.webp";
import playBannerTall from "./play-banner-tall.webp";
import playBannerWide from "./play-banner-wide.webp";
import playCouponTall from "./play-coupon-tall.webp";
import playCouponWide from "./play-coupon-wide.webp";
import playTall from "./play-tall.webp";
import playWide from "./play-wide.webp";
import proofTall from "./proof-tall.webp";
import proofWide from "./proof-wide.webp";
import repairTall from "./repair-tall.webp";
import repairWide from "./repair-wide.webp";
import suspectsTall from "./suspects-tall.webp";
import suspectsWide from "./suspects-wide.webp";
import testTall from "./test-tall.webp";
import testWide from "./test-wide.webp";

/** Pictures drawn by the 3D scene itself, one per step. */
const PICTURES = {
  hero: [heroWide, heroTall],
  break: [breakWide, breakTall],
  suspects: [suspectsWide, suspectsTall],
  copies: [copiesWide, copiesTall],
  test: [testWide, testTall],
  proof: [proofWide, proofTall],
  repair: [repairWide, repairTall],
  play: [playWide, playTall],
  "play-banner": [playBannerWide, playBannerTall],
  "play-coupon": [playCouponWide, playCouponTall],
  end: [endWide, endTall],
} as const;

export default function Posters() {
  const { scene, play } = useStage();
  const now = scene === "play" && play.gone ? (`play-${play.gone}` as const) : scene;
  return Object.entries(PICTURES).map(([name, [wide, tall]]) => <div key={name} className="lp-poster" data-show={name === now} style={{ "--wide": `url(${wide.src})`, "--tall": `url(${tall.src})` } as CSSProperties} />);
}
