import * as THREE from "three";
import { FAULT } from "./glsl";

/** Everything that is not solid: the sky, the glow that hangs over the fault, the sparks, and the last pass on the picture. */

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uWorld, uAspect, uHorizon; uniform vec2 uVanish; uniform vec3 uVoid; uniform float uDawn;
${FAULT}
void main() {
  vec2 p = vec2((vUv.x - uVanish.x) * uAspect, vUv.y - uHorizon);
  float up = max(p.y, 0.0);
  vec3 c = mix(vec3(0.0085, 0.0105, 0.0155), vec3(0.0035, 0.0040, 0.0055), smoothstep(0.0, 0.55, up));
  /* Cool light from the side the key comes from, warm light over the fault, both held near the ground. */
  c += vec3(0.020, 0.030, 0.052) * exp(-up * 6.5) * smoothstep(0.9, -0.7, p.x) * (1.0 + 2.6 * uDawn);
  c += COOL * vec3(0.55, 0.7, 0.85) * 0.04 * uDawn * exp(-up * 7.0) * exp(-p.x * p.x * 1.6);
  float smoke = n3(vec3(p.x * 2.4 + uTime * 0.012, p.y * 4.5 - uTime * 0.035, uTime * 0.02)) * 0.65 + n3(vec3(p.x * 6.0, p.y * 9.0 - uTime * 0.06, 4.0)) * 0.35;
  /* A narrow screen sees only the middle of the sky, so the warm part is held back there. */
  c += EMBER * mix(0.42, 1.0, smoothstep(0.5, 1.5, uAspect)) * uOpen * (1.0 - uCalm) * (0.10 * exp(-up * 11.0) * exp(-p.x * p.x * 11.0) + 0.012 * exp(-up * 6.0) * exp(-p.x * p.x * 3.0) * smoke * 1.7);
  gl_FragColor = vec4(mix(uVoid, c, uWorld), 1.0);
}
`;

const GLOW_VERT = /* glsl */ `
attribute vec4 aPuff; // where along the fault, size, phase, height
uniform vec2 uRange; uniform float uGlow;
varying vec2 vQ; varying float vK; varying float vPhase;
${FAULT}
void main() {
  float z = mix(uRange.x, uRange.y, aPuff.x);
  vec3 at = vec3(crackX(z), 0.08 + aPuff.w * 0.35, z);
  vec4 mv = modelViewMatrix * vec4(at, 1.0);
  float s = aPuff.y * (0.85 + 0.15 * sin(uTime * 0.5 + aPuff.z * 6.3));
  mv.xy += position.xy * vec2(s * 1.35, s);
  vQ = position.xy * 2.0; vPhase = aPuff.z;
  float near = smoothstep(5.0, 11.0, -mv.z);
  vK = uGlow * near * smoothstep(0.0, 0.12, aPuff.x) * smoothstep(1.0, 0.88, aPuff.x);
  gl_Position = projectionMatrix * mv;
}
`;
const GLOW_FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ; varying float vK; varying float vPhase;
${FAULT}
void main() {
  float r = dot(vQ, vQ);
  if (r > 1.0) discard;
  float a = (1.0 - r); a *= a;
  a *= 0.45 + 0.8 * n3(vec3(vQ * 2.2 + vPhase * 9.0, uTime * 0.12 + vPhase * 5.0) - vec3(0.0, uTime * 0.16, 0.0));
  gl_FragColor = vec4(seamColor() * a * vK * seamPower(), 1.0);
}
`;

const SPARK_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec2 uRange; uniform float uPx, uAmount;
varying float vHeat;
${FAULT}
void main() {
  float life = 3.6 + 3.4 * aSeed.y;
  float t = fract(uTime / life + aSeed.x);
  float round_ = floor(uTime / life + aSeed.x);
  float z = mix(uRange.x, uRange.y, fract(aSeed.z + round_ * 0.377));
  /* They run along the fault while they are low, then the heat carries them up and away. */
  z += (aSeed.w - 0.35) * 2.4 * t;
  float x = crackX(z) + (aSeed.y - 0.5) * gapAt(z) * (1.0 - t);
  float swirl = uTime * 0.7 + aSeed.w * 40.0;
  vec3 p = vec3(x, -0.35 + t * (1.0 + 2.2 * aSeed.w * aSeed.w), z);
  p.xz += vec2(sin(swirl + t * 5.0), cos(swirl * 0.8 + t * 4.0)) * 0.34 * t * t;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vHeat = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.6) * step(aSeed.x, uAmount) * uOpen;
  gl_PointSize = clamp((0.024 + 0.03 * aSeed.z) * uPx / -mv.z, 1.2, 14.0);
  gl_Position = projectionMatrix * mv;
}
`;
const SPARK_FRAG = /* glsl */ `
precision highp float;
varying float vHeat;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(mix(vec3(1.6, 0.32, 0.05), vec3(5.0, 2.4, 0.8), vHeat) * vHeat * smoothstep(1.0, 0.1, d), 1.0);
}
`;

export const FINISH = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uVoid: { value: new THREE.Color() } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uFade; uniform vec3 uVoid;
vec3 film(vec3 x) { x *= 0.92; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = mix(uVoid, c, uFade);
  c = film(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  /* A little grain hides the steps that dark gradients show on 8-bit screens. */
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (g - 0.5) * 0.012, 1.0);
}`,
};

type Shared = Record<string, THREE.IUniform>;

export function makeSky(shared: Shared) {
  const uniforms = { ...shared, uWorld: { value: 1 }, uAspect: { value: 1 }, uHorizon: { value: 0.5 }, uVanish: { value: new THREE.Vector2(0.5, 0.5) } };
  const material = new THREE.ShaderMaterial({ vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`, fragmentShader: SKY_FRAG, uniforms, depthWrite: false, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** Small repeatable random numbers, so the scene looks the same on every visit. */
function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function makeGlow(shared: Shared, count: number, range: [number, number], size: number) {
  const rnd = random(11);
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.setIndex(quad.getIndex());
  g.setAttribute("position", quad.getAttribute("position"));
  const a = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) a.set([(i + 0.5) / count, size * (0.7 + 0.6 * rnd()), rnd(), rnd()], i * 4);
  g.setAttribute("aPuff", new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = count;
  const uniforms = { ...shared, uRange: { value: new THREE.Vector2(...range) }, uGlow: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, uniforms };
}

export function makeSparks(shared: Shared, count: number, range: [number, number]) {
  const rnd = random(23);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, rnd), 4));
  const uniforms = { ...shared, uRange: { value: new THREE.Vector2(...range) }, uPx: { value: 1000 }, uAmount: { value: 1 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  return { points, uniforms };
}
