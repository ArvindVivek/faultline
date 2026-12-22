import * as THREE from "three";
import { FAULT, LIGHT } from "./glsl";

const SLAB = { w: 2.15, z: 1.75, h: 1.75 };

/* ---------------------------------------------------------------- slab of rock */

/** Small repeatable noise for shaping the rock. Not used for anything that must match a shader. */
function hash(x: number, y: number, z: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453;
  return n - Math.floor(n);
}
/** Pulls a point toward the middle of its cell, which breaks a smooth surface into flat faces. */
function chip(p: THREE.Vector3, size: number, seed: number): number {
  let best = 9;
  let value = 0;
  const [px, py, pz] = [p.x / size, p.y / size, p.z / size];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const [cx, cy, cz] = [Math.floor(px) + i, Math.floor(py) + j, Math.floor(pz) + k];
        const d = (cx + hash(cx, cy, cz, seed) - px) ** 2 + (cy + hash(cx, cy, cz, seed + 1) - py) ** 2 + (cz + hash(cx, cy, cz, seed + 2) - pz) ** 2;
        if (d < best) {
          best = d;
          value = hash(cx, cy, cz, seed + 3) - 0.5;
        }
      }
  return value;
}

/** Half a floating slab. x is the distance from the fault, so the shader can bend the inner face to fit. */
function halfSlab(side: 1 | -1, high: boolean): THREE.BufferGeometry {
  const k = high ? 1 : 0.6;
  const g = new THREE.BoxGeometry(1, 1, 1, Math.round(44 * k), Math.round(40 * k), Math.round(70 * k));
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const seed = side > 0 ? 3 : 19;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const d = p.x + 0.5;
    const down = 0.5 - p.y;
    const zz = p.z * 2;
    // Rounded outline from above, narrowing to a broken point below.
    const taper = 1 - 0.62 * Math.pow(down, 1.5);
    const outline = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zz), 4.5)), 1 / 3.4);
    p.set(d * SLAB.w * (0.35 + 0.65 * outline) * taper, -down * SLAB.h * (0.72 + 0.28 * (1 - d * d)), zz * SLAB.z * (1 - 0.2 * d * d) * taper);
    const outer = THREE.MathUtils.smoothstep(Math.max(d, Math.abs(zz)), 0.55, 1);
    const below = THREE.MathUtils.smoothstep(down, 0.02, 0.25);
    const inner = THREE.MathUtils.smoothstep(d, 0, 0.12);
    const push = (chip(p, 0.62, seed) * 0.42 + chip(p, 0.24, seed + 9) * 0.15) * Math.max(below, outer * 0.5);
    const len = Math.hypot(p.x, p.z) || 1;
    p.x += (p.x / len) * push * inner;
    p.z += (p.z / len) * push;
    p.y += (below > 0.5 ? push * 0.7 * (down > 0.95 ? 1.6 : 0.4) : 0) + (down < 0.01 ? chip(p, 0.4, seed + 5) * 0.05 * outer - 0.012 : 0);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  return g;
}

const SLAB_VERT = /* glsl */ `
uniform float uSide;
varying vec3 vP; varying vec3 vRest; varying float vD;
${FAULT}
void main() {
  vD = position.x;
  vec3 r = vec3(cutX(position.y, position.z) + uSide * position.x, position.yz);
  vRest = r;
  vP = slip(r, uSide, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
}
`;

const SLAB_FRAG = /* glsl */ `
precision highp float;
uniform float uSide, uShow, uLamp;
varying vec3 vP; varying vec3 vRest; varying float vD;
${FAULT}
${LIGHT}
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  vec3 v = normalize(uEye - vP);
  if (dot(n, v) < 0.0) n = -n;
  float top = smoothstep(0.75, 0.95, n.y);
  /* Layers in the rock, seen on the sides. */
  float layer = n3(vec3(vRest.x * 0.7, vRest.y * 7.0 + n3(vRest * 1.5) * 2.0, vRest.z * 0.7));
  vec3 e = vec3(0.012, 0.0, 0.0);
  float s = mix(16.0, 9.0, top);
  float b0 = n3(vRest * s) + 0.5 * n3(vRest * s * 2.7);
  vec3 bump = vec3(n3((vRest + e.xyy) * s) + 0.5 * n3((vRest + e.xyy) * s * 2.7), n3((vRest + e.yxy) * s) + 0.5 * n3((vRest + e.yxy) * s * 2.7), n3((vRest + e.yyx) * s) + 0.5 * n3((vRest + e.yyx) * s * 2.7)) - b0;
  n = normalize(n - bump * mix(1.1, 0.8, top));
  vec3 alb = mix(vec3(0.026, 0.028, 0.034), vec3(0.062, 0.066, 0.078), layer);
  alb = mix(alb, vec3(0.046, 0.049, 0.058), top);
  float ao = 1.0;
  float shade = 1.0;
  if (vRest.y > -0.12) {
    vec2 q = abs(vRest.xz) - vec2(1.14, 0.74);
    ao = mix(0.25, 1.0, smoothstep(-0.05, 0.6, length(max(q, 0.0))));
    shade = shopShadow(vP, uKey);
  }
  vec3 c = lit(vP, n, alb, mix(0.36, 0.5, layer), ao, shade);
  vec2 win = vRest.xz - vec2(-0.3, 0.85);
  c += vec3(1.0, 0.62, 0.32) * alb * 4.5 * uLamp * top * smoothstep(-0.2, 0.25, win.y) * exp(-dot(win, win) * 0.8);
  /* The face that opens to the fault glows from below. */
  float inner = 1.0 - smoothstep(0.0, 0.02, vD);
  float hot = smoothstep(-0.05, -1.1, vRest.y) * smoothstep(-1.55, -1.2, vRest.y) * (0.45 + 0.7 * n3(vec3(vRest.y * 3.0, vRest.z * 3.0, uTime * 0.2)));
  c += heat(clamp(hot, 0.0, 0.85)) * inner * uOpen * (1.0 - uCalm) * 0.8;
  /* Healed: a thin line of light where the halves meet. */
  float dc = abs(vRest.x - cutX(vRest.y, vRest.z));
  float line = exp(-dc * dc * 2600.0) + 0.14 * exp(-dc * 14.0);
  c += COOL * line * uCalm * (1.0 - uOpen) * 1.25;
  gl_FragColor = vec4(c * uShow, 1.0);
}
`;

/* ---------------------------------------------------------------- lava between the halves */

const CORE_VERT = /* glsl */ `
varying vec3 vP;
${FAULT}
void main() {
  vec3 p = position;
  float t = clamp(-p.y / ${SLAB.h.toFixed(2)}, 0.0, 1.0);
  p.z *= (1.0 - 0.72 * pow(t, 1.3)) * 0.9;
  float w = gapAt(p.z) * (1.0 - 0.45 * t * t);
  vP = vec3(position.x, p.y, p.z);
  p.x = cutX(p.y, p.z) + position.x * w * 0.98;
  p.y += 0.09 * uOpen;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const CORE_FRAG = /* glsl */ `
precision highp float;
uniform float uShow;
varying vec3 vP;
${FAULT}
void main() {
  float a = n3(vec3(vP.x * 2.0, vP.y * 3.0 + uTime * 0.32, vP.z * 2.6));
  float b = n3(vec3(vP.x * 5.0 + 3.0, vP.y * 8.0 + uTime * 0.6, vP.z * 7.0));
  float middle = 1.0 - pow(abs(vP.x) * 2.0, 2.0);
  float t = 0.20 + 0.42 * a + 0.24 * b + 0.18 * middle - 0.22 * smoothstep(-1.0, -1.7, vP.y);
  gl_FragColor = vec4(heat(clamp(t, 0.0, 1.0)) * smoothstep(0.0, 0.3, uOpen) * (1.0 - uCalm) * uShow, 1.0);
}
`;

/* ---------------------------------------------------------------- the shop */

const SHOP_VERT = /* glsl */ `
attribute float aMat; attribute vec3 color;
uniform float uSide;
varying vec3 vP, vRest, vN, vColor; varying vec2 vUv; varying float vMat;
${FAULT}
void main() {
  vRest = position; vColor = color; vUv = uv; vMat = aMat; vN = normal;
  vP = slip(position, uSide, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
}
`;

const SHOP_FRAG = /* glsl */ `
precision highp float;
uniform float uSide, uShow, uLamp; uniform sampler2D uSheet;
varying vec3 vP, vRest, vN, vColor; varying vec2 vUv; varying float vMat;
${FAULT}
${LIGHT}
void main() {
  if (uSide * (vRest.x - cutX(vRest.y, vRest.z)) < 0.0) discard;
  float dc = abs(vRest.x - cutX(vRest.y, vRest.z));
  if (!gl_FrontFacing) {
    /* Looking into the broken half: a dark room lit by the fault below it. */
    float up = exp(-vRest.y * 1.5) * exp(-dc * 1.6);
    vec3 room = vec3(0.035, 0.026, 0.02) * (0.4 + uLamp) + EMBER * up * 0.75 * uOpen * (1.0 - uCalm);
    gl_FragColor = vec4(room * uShow, 1.0);
    return;
  }
  vec3 n = normalize(vN);
  vec3 alb = vColor;
  float rough = 0.62, ao = 1.0;
  vec3 glow = vec3(0.0);
  int m = int(vMat + 0.5);
  if (m == 1) {
    vec2 w = vec2(abs(n.x) > 0.5 ? vRest.z : vRest.x, vRest.y) * vec2(7.5, 17.0);
    if (n.y < 0.5) {
      w.x += 0.5 * mod(floor(w.y), 2.0);
      vec2 f = abs(fract(w) - 0.5);
      float mortar = max(smoothstep(0.42, 0.49, f.x), smoothstep(0.34, 0.48, f.y));
      float each = n3(vec3(floor(w), 3.0) * 7.3);
      alb *= mix(0.62 + 0.75 * each, 0.45, mortar);
      vec2 g = sign(fract(w) - 0.5) * vec2(smoothstep(0.40, 0.48, f.x), smoothstep(0.30, 0.46, f.y));
      n = normalize(n + (abs(n.x) > 0.5 ? vec3(0.0, g.y, g.x) : vec3(g.x, g.y, 0.0)) * 0.45);
    }
  }
  if (m == 3) {
    vec4 t = texture2D(uSheet, vUv);
    glow = t.rgb * t.rgb * uLamp * 2.1;
    alb = t.rgb * 0.05; rough = 0.16;
  }
  if (m == 4) { glow = vec3(1.0, 0.72, 0.42) * 5.0 * uLamp; }
  /* Under the awning, and near the ground, less light gets in. */
  float under = smoothstep(0.72, 0.80, vRest.z) * smoothstep(1.2, 0.2, vRest.y) ;
  if (vRest.y < 1.02 && vRest.z > 0.70 && n.z > 0.5 && vRest.z < 0.9) ao *= mix(0.45, 1.0, smoothstep(0.95, 0.25, vRest.y));
  ao *= mix(0.55, 1.0, smoothstep(0.0, 0.35, vRest.y));
  vec3 c = lit(vP, n, alb, rough, ao, 1.0);
  /* Light from the window falls on the step, the crates and the underside of the awning. */
  c += alb * vec3(1.0, 0.62, 0.32) * uLamp * 1.3 * under * max(0.15, -n.y + 0.25);
  /* Sign lamps wash the front. */
  float wash = exp(-pow((abs(vRest.x) - 0.75) * 2.4, 2.0)) * exp(-pow((vRest.y - 1.45) * 3.4, 2.0)) * step(0.7, vRest.z);
  c += alb * vec3(1.0, 0.72, 0.42) * wash * 3.2 * uLamp;
  c += glow;
  /* The broken edge catches the heat. */
  float edge = exp(-dc * 26.0) * smoothstep(1.7, 0.0, vRest.y);
  c += EMBER * edge * 0.9 * uOpen * (1.0 - uCalm);
  float line = exp(-dc * dc * 3200.0) + 0.10 * exp(-dc * 16.0);
  c += COOL * line * uCalm * (1.0 - uOpen) * 0.35;
  gl_FragColor = vec4(c * uShow, 1.0);
}
`;

/* ---------------------------------------------------------------- the two suspects */

const TAG_VERT = /* glsl */ `
attribute float aMat; attribute vec3 color;
uniform vec3 uAt; uniform float uGone, uSwing, uSize;
varying vec3 vP, vN, vColor; varying vec2 vUv; varying float vMat;
${FAULT}
void main() {
  vColor = color; vUv = uv; vMat = aMat;
  float a = (0.07 * sin(uTime * 0.9 + uSwing) + uGone * 1.4) , b = 0.22 * sin(uTime * 0.6 + uSwing * 2.0) + uGone * 2.2;
  vec3 p = position * uSize * (1.0 - 0.75 * uGone), n = normal;
  mat2 ra = mat2(cos(a), sin(a), -sin(a), cos(a)), rb = mat2(cos(b), -sin(b), sin(b), cos(b));
  p.xy = ra * p.xy; n.xy = ra * n.xy;
  p.xz = rb * p.xz; n.xz = rb * n.xz;
  vN = n;
  vec3 at = slip(uAt, sign(uAt.x), 1.0);
  at += vec3(sign(uAt.x) * 1.3, 1.5, 0.7) * uGone * uGone;
  vP = p + at;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
}
`;
const TAG_FRAG = /* glsl */ `
precision highp float;
uniform float uGone, uShow, uMark; uniform sampler2D uSheet;
varying vec3 vP, vN, vColor; varying vec2 vUv; varying float vMat;
${FAULT}
${LIGHT}
void main() {
  vec3 alb = vColor;
  if (vMat > 1.5) {
    vec4 t = texture2D(uSheet, vUv);
    if (t.a < 0.5) discard;
    alb = t.rgb / max(t.a, 0.01);
  }
  /* A removed change burns away instead of fading. */
  float burn = n3(vP * 9.0) - uGone * 1.25;
  if (burn < -0.12) discard;
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 c = lit(vP, n, alb * 0.75, 0.7, 1.0, 1.0) + alb * (0.055 + 0.42 * uMark);
  c += EMBER * 4.0 * smoothstep(0.02, -0.10, burn) * step(0.01, uGone);
  gl_FragColor = vec4(c * uShow, 1.0);
}
`;

/* ---------------------------------------------------------------- a pole or bracket for each */

export interface UnitState {
  open: number;
  calm: number;
  lamp: number;
  show: number;
  bannerGone: number;
  couponGone: number;
  mark: number;
}

export interface UnitParts {
  shop: THREE.BufferGeometry;
  banner: THREE.BufferGeometry;
  coupon: THREE.BufferGeometry;
  slabL: THREE.BufferGeometry;
  slabR: THREE.BufferGeometry;
  core: THREE.BufferGeometry;
  sheet: THREE.Texture;
}

export function makeParts(models: Pick<UnitParts, "shop" | "banner" | "coupon" | "sheet">, high: boolean): UnitParts {
  const core = new THREE.BoxGeometry(1, SLAB.h * 0.7, SLAB.z * 2, 6, 24, 40);
  core.translate(0, -(SLAB.h * 0.7) / 2 - 0.16, 0);
  return { ...models, slabL: halfSlab(-1, high), slabR: halfSlab(1, high), core };
}

export const BANNER_AT = new THREE.Vector3(-1.5, 1.66, 0.62);
export const COUPON_AT = new THREE.Vector3(1.52, 1.34, 0.62);

/** One shop on its slab: the live one, or a copy of it. */
export class Unit {
  group = new THREE.Group();
  slab = new THREE.Group();
  eye = { value: new THREE.Vector3() };
  private u = {
    uOpen: { value: 1 },
    uCalm: { value: 0 },
    uLamp: { value: 1 },
    uShow: { value: 1 },
    uMark: { value: 0 },
    bannerGone: { value: 0 },
    couponGone: { value: 0 },
  };
  private materials: THREE.ShaderMaterial[] = [];

  constructor(parts: UnitParts, shared: { uTime: THREE.IUniform; uKey: THREE.IUniform; uDawn: THREE.IUniform }) {
    const base = { ...shared, uEye: this.eye, uOpen: this.u.uOpen, uCalm: this.u.uCalm, uLamp: this.u.uLamp, uShow: this.u.uShow, uSheet: { value: parts.sheet } };
    const add = (to: THREE.Group, g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, extra: Record<string, THREE.IUniform>, side: THREE.Side = THREE.FrontSide) => {
      const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...base, ...extra }, side });
      this.materials.push(material);
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      to.add(mesh);
    };
    // The left half is mirrored in the shader, which flips its faces, so slabs draw both sides.
    add(this.slab, parts.slabL, SLAB_VERT, SLAB_FRAG, { uSide: { value: -1 } }, THREE.DoubleSide);
    add(this.slab, parts.slabR, SLAB_VERT, SLAB_FRAG, { uSide: { value: 1 } }, THREE.DoubleSide);
    add(this.slab, parts.core, CORE_VERT, CORE_FRAG, {});
    add(this.group, parts.shop, SHOP_VERT, SHOP_FRAG, { uSide: { value: -1 } }, THREE.DoubleSide);
    add(this.group, parts.shop, SHOP_VERT, SHOP_FRAG, { uSide: { value: 1 } }, THREE.DoubleSide);
    add(this.group, parts.banner, TAG_VERT, TAG_FRAG, { uAt: { value: BANNER_AT }, uGone: this.u.bannerGone, uMark: this.u.uMark, uSwing: { value: 0 }, uSize: { value: 1 } }, THREE.DoubleSide);
    add(this.group, parts.coupon, TAG_VERT, TAG_FRAG, { uAt: { value: COUPON_AT }, uGone: this.u.couponGone, uMark: this.u.uMark, uSwing: { value: 2 }, uSize: { value: 1.08 } }, THREE.DoubleSide);
    this.group.add(this.slab);
  }

  set(s: UnitState) {
    this.u.uOpen.value = s.open;
    this.u.uCalm.value = s.calm;
    this.u.uLamp.value = s.lamp;
    this.u.uShow.value = s.show;
    this.u.uMark.value = s.mark;
    this.u.bannerGone.value = s.bannerGone;
    this.u.couponGone.value = s.couponGone;
    this.group.visible = s.show > 0.004;
  }

  dispose() {
    for (const m of this.materials) m.dispose();
  }
}
