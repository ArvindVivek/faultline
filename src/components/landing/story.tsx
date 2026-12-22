"use client";

import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../classes";
import { STEPS, STORY_LENGTH, useStage } from "./stage-store";
import type { Anchor } from "./world/engine";

export interface StoryFacts {
  /** Share of add-to-cart requests that failed when the alarm went off, "95%". */
  failing: string;
}

/** A small label pinned to a point in the scene. */
export function Tag({ at, show, look = "plain", children }: { at: Anchor; show: boolean; look?: "plain" | "fail" | "ok"; children: ReactNode }) {
  return (
    <span data-anchor={at} className="lp-tag" data-show={show} data-look={look} aria-hidden={!show}>
      <span className="lp-tag-box">
        {look === "fail" && <X size={14} strokeWidth={2.8} aria-hidden />}
        {look === "ok" && <Check size={14} strokeWidth={2.8} aria-hidden />}
        {children}
      </span>
    </span>
  );
}

const LINES = [
  "Adding to cart stops working.",
  "AI agents name two suspects.",
  "The outage is rebuilt in throwaway copies.",
  "Each copy leaves one suspect out.",
  "Put it back, and it breaks again. Proven.",
  "The repair goes live gradually.",
];

/** One real outage, told in six pictures. The scene behind it changes as you scroll. */
export function Story({ facts }: { facts: StoryFacts }) {
  const { step, rollout } = useStage();
  const name = STEPS[step]?.scene;
  const three = name === "copies" || name === "test" || name === "proof";
  return (
    <section id="story" aria-label="One outage, from break to repair" style={{ height: `${STORY_LENGTH * 85 + 100}svh` }} className="relative">
      <div className="lp-pin">
        <div className="lp-tags">
          <Tag at="shop" show={name === "break"} look="fail">
            {facts.failing} of add-to-cart requests fail
          </Tag>
          <Tag at="banner" show={name === "suspects"}>
            Holiday banner
          </Tag>
          <Tag at="coupon" show={name === "suspects"}>
            Coupon check
          </Tag>
          <Tag at="live" show={three} look="fail">
            The live shop
          </Tag>
          <Tag at="left" show={three} look="fail">
            {name === "copies" ? "Copy 1" : "No banner"}
          </Tag>
          <Tag at="right" show={three} look={name === "test" ? "ok" : "fail"}>
            {name === "copies" ? "Copy 2" : name === "test" ? "No coupon check" : "Coupon check is back"}
          </Tag>
          <Tag at="shop" show={name === "repair" && rollout > 0} look="ok">
            {rollout < 100 ? `${rollout}% of shoppers on the repair` : "Everyone is on the repair"}
          </Tag>
        </div>
        <div className="lp-caption">
          <ol className="grid">
            {LINES.map((line, i) => (
              <li key={line} data-state={i === step ? "now" : i < step ? "past" : "next"} className="lp-line font-display">
                {line}
              </li>
            ))}
          </ol>
          <div aria-hidden className="lp-steps">
            {STEPS.map((s, i) => (
              <span key={s.scene} className={cx("lp-step", i <= step && "lp-step-on")} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
