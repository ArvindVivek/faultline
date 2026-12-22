"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { measure, stageMode, subscribe, tell, useStage, wish } from "./stage-store";
import type { Anchor, World } from "./world/engine";

/** Drawings of the same scene, fetched only by a device that cannot draw it. */
const Posters = dynamic(() => import("./posters"), { ssr: false });

/** The scene behind the whole page. It loads after the words, and the page works without it. */
export function Stage() {
  const holder = useRef<HTMLDivElement>(null);
  const { mode, scene } = useStage();

  useEffect(() => {
    const box = holder.current;
    if (!box) return;
    let world: World | null = null;
    let gone = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canvas = document.createElement("canvas");
    canvas.className = "lp-canvas";
    box.append(canvas);

    /** Labels sit in sections that scroll, so each one is placed relative to its own section. */
    const moveLabels = (at: (a: Anchor) => { x: number; y: number }) => {
      for (const el of document.querySelectorAll<HTMLElement>("[data-anchor]")) {
        const parent = el.offsetParent;
        if (!parent) continue;
        const p = at(el.dataset.anchor as Anchor);
        const r = parent.getBoundingClientRect();
        const half = el.offsetWidth / 2 + 12;
        const x = Math.min(Math.max(p.x, half), r.width - half);
        el.style.transform = `translate(${x.toFixed(1)}px, ${(p.y - r.top).toFixed(1)}px) translate(-50%, -100%)`;
      }
    };
    const redraw = () => {
      if (calm.matches) world?.still();
    };
    const apply = () => {
      if (!world) return;
      if (calm.matches) {
        world.stop();
        tell({ mode: "still" });
        world.still();
      } else {
        tell({ mode: "live" });
        world.start();
      }
    };
    const onScroll = () => {
      measure();
      redraw();
    };
    const onResize = () => {
      measure();
      world?.resize();
      redraw();
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    calm.addEventListener("change", apply);
    const stopListening = subscribe(redraw);

    const load = async () => {
      try {
        const small = window.matchMedia("(max-width: 900px), (pointer: coarse)").matches;
        const { createWorld } = await import("./world/engine");
        if (gone) return;
        const made = await createWorld(canvas, wish, small);
        if (gone) return made.dispose();
        world = made;
        world.onFrame(moveLabels);
        canvas.addEventListener("webglcontextlost", () => tell({ mode: "poster" }), { once: true });
        apply();
      } catch (e) {
        if (gone) return;
        console.warn("The 3D scene is off:", e);
        canvas.remove();
        tell({ mode: "poster" });
      }
    };
    void load();

    return () => {
      gone = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      calm.removeEventListener("change", apply);
      stopListening();
      world?.dispose();
      canvas.remove();
      if (stageMode() !== "poster") tell({ mode: "loading" });
    };
  }, []);

  return (
    <div ref={holder} aria-hidden className="lp-stage" data-mode={mode} data-scene={scene}>
      {mode === "poster" && <Posters />}
    </div>
  );
}
