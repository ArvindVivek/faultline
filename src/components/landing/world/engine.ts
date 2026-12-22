import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { FINISH, makeGlow, makeSky, makeSparks } from "./air";
import { FOV, sceneFor, type PlayState, type Scene, type SceneName } from "./scenes";
import { bannerGeometry, couponGeometry, paintSheet, shopGeometry } from "./shop-model";
import { makeTerrain } from "./terrain";
import { BANNER_AT, COUPON_AT, makeParts, Unit, type UnitState } from "./unit";

/** What the page asks the scene to show. Read once per frame. */
export interface Wish {
  scene: SceneName;
  /** 0 to 1: how far the camera has dived from the hero to the story. */
  dive: number;
  play: PlayState;
  rollout: number;
  /** The last scene closes the fault once enough of it is on screen. */
  healed: boolean;
  /** Pixels the picture has scrolled up with the page. */
  lift: number;
  visible: boolean;
}

export type Anchor = "shop" | "banner" | "coupon" | "left" | "live" | "right";

export interface World {
  /** Where a point of the scene is on the canvas, in CSS pixels. */
  onFrame(listener: (at: (a: Anchor) => { x: number; y: number }) => void): void;
  resize(): void;
  /** For visitors who asked for less motion: jump to the wish and draw it once. */
  still(): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

function mixUnit(a: UnitState, b: UnitState, t: number | ((k: keyof UnitState) => number)): UnitState {
  const at = typeof t === "number" ? () => t : t;
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof UnitState)[]) out[k] = mix(a[k], b[k], at(k));
  return out;
}

function mixScene(a: Scene, b: Scene, t: number): Scene {
  const v = (k: "yaw" | "pitch" | "dist" | "width" | "shift") => mix(a.view[k], b.view[k], t);
  return {
    view: {
      look: [mix(a.view.look[0], b.view.look[0], t), mix(a.view.look[1], b.view.look[1], t), mix(a.view.look[2], b.view.look[2], t)],
      yaw: v("yaw"),
      pitch: v("pitch"),
      dist: v("dist"),
      width: v("width"),
      shift: v("shift"),
    },
    // The ground gives way early in the dive, so the slab is seen on its own before the words arrive.
    reach: a.reach > b.reach ? b.reach + (a.reach - b.reach) * Math.pow(1 - t, 5) : mix(a.reach, b.reach, t),
    spread: mix(a.spread, b.spread, t),
    dawn: mix(a.dawn, b.dawn, t),
    live: mixUnit(a.live, b.live, t),
    left: mixUnit(a.left, b.left, t),
    right: mixUnit(a.right, b.right, t),
  };
}

/** The value that the finishing pass turns into the page's own background color. */
function beforeFilm(target: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    const x = m * 0.92;
    if ((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14) < target) lo = m;
    else hi = m;
  }
  return lo;
}

export async function createWorld(canvas: HTMLCanvasElement, wish: Wish, small: boolean): Promise<World> {
  const context = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!context) throw new Error("WebGL is not available");
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  if (!renderer.extensions.has("EXT_color_buffer_float") && !renderer.extensions.has("EXT_color_buffer_half_float")) throw new Error("This device cannot draw to float textures");

  const paper = new THREE.Color("#0a0b0d");
  const voidColor = new THREE.Color(beforeFilm(paper.r), beforeFilm(paper.g), beforeFilm(paper.b));

  const uTime = { value: 0 };
  const uDawn = { value: 0 };
  // Behind the shop, high on the left. Rock and roof edges catch it and the faces stay dark.
  const uKey = { value: new THREE.Vector3(-0.62, 0.5, -0.6).normalize() };
  const eye = { value: new THREE.Vector3() };
  const uOpen = { value: 1 };
  const uCalm = { value: 0 };
  const shared = { uTime, uKey, uDawn };
  const ground = { ...shared, uOpen, uCalm, uEye: eye };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 160);
  const sky = makeSky({ ...ground, uVoid: { value: voidColor } });
  const terrain = makeTerrain(renderer, ground, !small);
  const glow = makeGlow(ground, small ? 22 : 34, [6, -46], 2.6);
  const sparks = makeSparks(ground, small ? 70 : 150, [6, -14]);
  scene.add(sky.mesh, terrain.mesh, glow.mesh, sparks.points);

  await document.fonts.ready;
  const display = getComputedStyle(document.documentElement).getPropertyValue("--font-bricolage") || "sans-serif";
  const parts = makeParts({ shop: shopGeometry(), banner: bannerGeometry(), coupon: couponGeometry(), sheet: paintSheet(display) }, !small);
  const units = { live: new Unit(parts, shared), left: new Unit(parts, shared), right: new Unit(parts, shared) };
  scene.add(units.live.group, units.left.group, units.right.group);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.62, 1.0);
  composer.addPass(bloom);
  const finish = new ShaderPass(FINISH);
  finish.uniforms.uVoid!.value = voidColor;
  composer.addPass(finish);

  let width = 1;
  let height = 1;
  let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
  const tall = () => width / height < 0.85;

  let calm = false;
  const wanted = (): Scene => {
    const s = sceneFor(wish.scene, tall(), wish.play, wish.rollout, wish.healed);
    return wish.scene === "hero" && wish.dive > 0 ? mixScene(s, sceneFor("break", tall(), wish.play, 0, false), calm ? Math.round(wish.dive) : ease(wish.dive)) : s;
  };

  let now: Scene = wanted();
  let lastName = wish.scene;
  let clock = 0;
  let shake = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let listener: ((at: (a: Anchor) => { x: number; y: number }) => void) | null = null;
  const point = new THREE.Vector3();

  const place = (dt: number, still: boolean) => {
    const goal = wanted();
    // Crossing between the hero landscape and anything else, or to the end, is a cut: it happens behind other sections.
    if (lastName !== wish.scene && (wish.scene === "end" || lastName === "end")) now = goal;
    lastName = wish.scene;
    if (still) now = goal;
    else {
      const k = (rate: number) => 1 - Math.exp(-dt * rate);
      const cam = k(wish.scene === "hero" ? 5 : 2.1);
      const unit = (a: UnitState, b: UnitState) => {
        const opening = b.open > a.open;
        return mixUnit(a, b, (key) => (key === "open" ? k(opening ? 6 : wish.scene === "end" ? 0.85 : 1.9) : key === "calm" ? k(b.calm > a.calm ? 1.1 : 6) : key === "lamp" ? k(3) : key === "show" ? k(3.2) : k(2.6)));
      };
      const before = now.live.open;
      const cameraNow = mixScene(now, goal, cam);
      now = { view: cameraNow.view, reach: mix(now.reach, goal.reach, k(6)), spread: mix(now.spread, goal.spread, k(2.4)), dawn: mix(now.dawn, goal.dawn, k(0.9)), live: unit(now.live, goal.live), left: unit(now.left, goal.left), right: unit(now.right, goal.right) };
      shake = Math.max(shake * Math.exp(-dt * 5), Math.min(1, Math.max(0, now.live.open - before) / Math.max(dt, 0.001) / 3));
    }

    const { view } = now;
    uTime.value = clock;
    uDawn.value = now.dawn;
    const flicker = still ? 1 : 1 - now.live.open * 0.3 * Math.max(0, Math.sin(clock * 13) * Math.sin(clock * 7.3) * Math.sin(clock * 1.1));

    const w = tall() ? 2.75 : 5.7;
    const side = (s: 1 | -1) => (tall() ? [s * w * now.spread, -2.55 * now.spread, 0] : [s * w * now.spread, 0, 0]) as [number, number, number];
    units.live.group.position.set(0, tall() ? 2.35 * now.spread : 0, 0);
    units.left.group.position.set(...side(-1));
    units.right.group.position.set(...side(1));
    units.live.set({ ...now.live, lamp: now.live.lamp * flicker });
    units.left.set(now.left);
    units.right.set(now.right);
    units.live.slab.visible = now.reach < 60;

    uOpen.value = now.live.open;
    uCalm.value = now.live.calm;
    terrain.uniforms.uReach.value = now.reach;
    terrain.uniforms.uLamp.value = now.live.lamp * flicker;
    terrain.mesh.visible = now.reach > 2.6;
    sky.uniforms.uWorld.value = Math.min(1, now.reach / 55);
    const small_ = now.reach < 8;
    glow.uniforms.uRange.value.set(small_ ? 1.5 : Math.min(6, now.reach * 0.6), small_ ? -1.5 : -Math.min(46, now.reach * 0.7));
    glow.uniforms.uGlow.value = small_ ? 0.05 : 0.115 * Math.min(1, now.reach / 30);
    glow.mesh.visible = sparks.points.visible = now.spread < 0.25;
    sparks.uniforms.uRange.value.set(small_ ? 1.7 : 6, small_ ? -1.7 : -Math.min(14, now.reach * 0.6));
    sparks.uniforms.uAmount.value = small_ ? 0.35 : 1;

    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 2));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 2));
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const dist = Math.max(view.dist, view.width / (2 * half * (width / height)));
    const yaw = view.yaw + pointer.x * 0.05 + (still ? 0 : Math.sin(clock * 0.13) * 0.022);
    const pitch = view.pitch + pointer.y * 0.018 + (still ? 0 : Math.sin(clock * 0.17 + 1) * 0.005);
    const jolt = shake * 0.035;
    camera.position.set(view.look[0] + Math.sin(yaw) * Math.cos(pitch) * dist + Math.sin(clock * 61) * jolt, view.look[1] + Math.sin(pitch) * dist + Math.sin(clock * 47) * jolt, view.look[2] + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(...view.look);
    camera.aspect = width / height;
    // On a short screen the headline takes a bigger share, so the shop moves further down.
    const short = now.reach > 60 && !tall() ? Math.max(0, 780 - height) / 780 : 0;
    const down = (view.shift + short * 0.42) * height - wish.lift;
    camera.setViewOffset(width, height, 0, -down, width, height);
    camera.updateMatrixWorld();
    eye.value.copy(camera.position);
    for (const u of Object.values(units)) u.eye.value.copy(camera.position).sub(u.group.position);
    // The point where the fault meets the horizon, for the glow in the sky.
    point.set(0, camera.position.y, camera.position.z - 400).project(camera);
    sky.uniforms.uVanish.value.set(point.x * 0.5 + 0.5, 0.5);
    sky.uniforms.uHorizon.value = point.y * 0.5 + 0.5;
    sky.uniforms.uAspect.value = width / height;
    sparks.uniforms.uPx.value = (height * ratio) / (2 * half);
    finish.uniforms.uTime!.value = clock;
  };

  const where = (a: Anchor) => {
    const u = a === "left" ? units.left : a === "right" ? units.right : units.live;
    const o = now.live.open;
    if (a === "banner") point.copy(BANNER_AT).add(new THREE.Vector3(-0.2 * o, 0.1, 0));
    else if (a === "coupon") point.copy(COUPON_AT).add(new THREE.Vector3(0.2 * o, 0.12 + 0.24 * o, 0));
    else point.set(0, a === "shop" ? 2.3 : 2.45, 0);
    point.add(u.group.position).project(camera);
    return { x: (point.x * 0.5 + 0.5) * width, y: (0.5 - point.y * 0.5) * height };
  };

  const draw = (dt: number, still = false) => {
    place(dt, still);
    composer.render(dt);
    listener?.(where);
  };

  const applySize = () => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
  };
  const resize = () => {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    applySize();
  };

  let raf = 0;
  let last = 0;
  let slow = 0;
  let counted = 0;
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    const gap = t - last;
    last = t;
    if (!wish.visible) return;
    clock += dt;
    draw(dt);
    // If this device cannot keep up, draw fewer pixels. It never goes back up, so it cannot flutter.
    if (gap < 250) {
      counted++;
      if (gap > 24) slow++;
      if (counted >= 90) {
        if (slow > 45 && ratio > 0.8) {
          ratio = Math.max(0.8, ratio * 0.8);
          applySize();
        }
        counted = slow = 0;
      }
    }
  };

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

  resize();
  await renderer.compileAsync(scene, camera);

  return {
    onFrame(l) {
      listener = l;
    },
    resize,
    still() {
      calm = true;
      clock = 21;
      draw(0.016, true);
    },
    start() {
      calm = false;
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      terrain.dispose();
      for (const u of Object.values(units)) u.dispose();
      for (const p of Object.values(parts)) p.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
