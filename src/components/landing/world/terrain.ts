import * as THREE from "three";
import { FAULT, LIGHT, NOISE } from "./glsl";

/** The part of the world the baked maps cover, in scene units. */
const AREA = { x0: -30, x1: 30, z0: -72, z1: 16 };
/** Size of one tile of the fine detail map. */
const TILE = 5;

const QUAD = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const HEIGHT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec4 uArea;
${NOISE}
${FAULT}
void main() {
  vec2 p = mix(uArea.xz, uArea.yw, vUv);
  float dc = abs(p.x - crackX(p.y));
  vec2 q = p + 0.22 * vec2(fbm(p * 0.6, 4096.0), fbm(p * 0.6 + 31.0, 4096.0));
  /* Broken plates at three sizes. Each one is flat and tilted, so light catches some and not others. */
  vec2 big = shard(q * vec2(0.52, 0.66) + 60.0, 4096.0), mid = shard(q * 1.35 + 90.0, 4096.0), small = shard(q * 3.4 + 20.0, 4096.0);
  float h = 0.30 * big.x + 0.105 * mid.x + 0.030 * small.x + 0.018 * fbm(q * 3.0, 4096.0);
  h -= 0.07 * (1.0 - smoothstep(0.0, 0.07, big.y)) + 0.025 * (1.0 - smoothstep(0.0, 0.08, mid.y));
  /* A valley: the ground climbs into broken hills on both sides, and far away behind the shop. */
  float side = smoothstep(3.5, 22.0, abs(p.x) + 0.10 * max(0.0, -p.y - 8.0));
  float far = smoothstep(-20.0, -62.0, p.y) * smoothstep(0.6, 9.0, dc);
  float r = 0.5 + 0.5 * fbm(p * 0.075 + 5.0, 4096.0);
  vec2 block = shard(q * 0.17 + 30.0, 4096.0), cliff = shard(q * 0.40 + 11.0, 4096.0);
  h += (side * 3.6 + far * 3.4) * (r * r * 1.7 + 0.42 * block.x + 0.17 * cliff.x);
  /* The ground lifts a little toward the fault, as if pushed up from below. */
  h += 0.10 * exp(-dc * 1.1) * (0.6 + 0.4 * vnoise(p * 1.1, 4096.0));
  /* A level place for the shop. */
  float flat_ = smoothstep(1.7, 3.4, length(p * vec2(0.95, 1.15)));
  h *= mix(0.08, 1.0, flat_);
  /* Thin cracks between plates, only near the fault. */
  float fis = (1.0 - smoothstep(0.0, 0.055, big.y)) * smoothstep(-0.15, 0.4, vnoise(p * 0.7 + 3.0, 4096.0));
  fis += 0.5 * (1.0 - smoothstep(0.0, 0.05, mid.y)) * smoothstep(0.1, 0.5, vnoise(p * 1.3 + 13.0, 4096.0));
  gl_FragColor = vec4(h, fis * exp(-dc * 0.75) * flat_, big.y, 1.0);
}
`;

const NORMAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uMap; uniform vec2 uTexel; uniform vec2 uWorld; uniform float uAo, uSteep;
float H(vec2 o) { return texture2D(uMap, vUv + o * uTexel).r; }
void main() {
  float c = H(vec2(0));
  vec2 g = vec2(H(vec2(1, 0)) - H(vec2(-1, 0)), H(vec2(0, 1)) - H(vec2(0, -1))) / (2.0 * uWorld);
  /* Hard steps would turn into bright hairlines. */
  g *= min(1.0, uSteep / max(length(g), 1e-4));
  /* Ambient occlusion: how much higher the ground around this point is, at three distances. */
  float occ = 0.0;
  for (int r = 0; r < 3; r++) {
    float d = r == 0 ? 3.0 : r == 1 ? 8.0 : 20.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785 + float(r) * 0.4;
      vec2 o = vec2(cos(a), sin(a)) * d;
      occ += clamp((H(o) - c) / (length(o * uWorld)) , 0.0, 1.2);
    }
  }
  gl_FragColor = vec4(-g, clamp(1.0 - occ / 24.0 * uAo, 0.05, 1.0), texture2D(uMap, vUv).g);
}
`;

const DETAIL = /* glsl */ `
precision highp float;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = vUv;
  vec2 q = p;
  vec2 a = shard(q * 11.0, 11.0), b = shard(q * 31.0, 31.0);
  gl_FragColor = vec4(0.055 * a.x + 0.018 * b.x + 0.007 * fbm(p * 40.0, 40.0), 0.0, 0.0, 1.0);
}
`;

const VERT = /* glsl */ `
attribute vec3 aGrid;  // side, distance from the edge, how far down the wall
uniform sampler2D uHeight; uniform vec4 uArea; uniform float uSoft;
varying vec3 vP; varying vec2 vRest; varying float vWall; varying float vFog;
${FAULT}
void main() {
  float side = aGrid.x, d = aGrid.y, w = aGrid.z, z = position.z;
  vec2 rest = vec2(crackX(z) + side * d, z);
  /* A softened height: the mesh is coarser than the map, and hard steps would come out as saw teeth. */
  float top = textureLod(uHeight, (rest - uArea.xz) / (uArea.yw - uArea.xz), uSoft).r;
  float depth = 1.05 * uOpen;
  vec3 p = vec3(rest.x, top, z);
  p = slip(p, side == 0.0 ? 1.0 : side, 0.0);
  /* The walls lean in as they go down, and meet at the bottom. */
  float lean = 1.0 - w * (0.45 + 0.4 * w) + 0.10 * sin(w * 9.0 + z * 5.0) * w * (1.0 - w);
  if (side == 0.0) p.x = crackX(z);
  else if (w > 0.0) p.x = crackX(z) + side * gapAt(z) * 0.5 * lean;
  p.y = mix(p.y, -depth, w);
  vP = p; vRest = rest; vWall = w;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vFog = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uRelief, uDetail; uniform vec4 uArea; uniform float uReach; uniform vec3 uFogColor;
varying vec3 vP; varying vec2 vRest; varying float vWall; varying float vFog;
${FAULT}
${LIGHT}
void main() {
  /* The world falls away around the shop when the story starts. */
  float away = length(vRest * vec2(1.0, 1.0)) + 1.3 * (n3(vec3(vRest * 1.4, 2.0)) - 0.5) * min(1.0, uReach * 0.1);
  if (away > uReach) discard;
  float edge = smoothstep(uReach, uReach * 0.55, away);

  vec4 rel = texture2D(uRelief, (vRest - uArea.xz) / (uArea.yw - uArea.xz));
  vec2 g = rel.xy;
  float near = exp(-vFog * 0.055);
  g += texture2D(uDetail, vRest / ${TILE.toFixed(1)}).xy * 0.9 * near;
  g += texture2D(uDetail, vRest.yx / ${(TILE * 0.27).toFixed(2)} + 0.37).xy * 0.35 * near * near;
  vec3 n = normalize(vec3(g.x, 1.0, g.y));
  float ao = rel.z;
  float dc = abs(vRest.x - crackX(vRest.y));

  if (vWall > 0.0) {
    vec3 wn = normalize(cross(dFdx(vP), dFdy(vP)));
    n = normalize(mix(n, wn * sign(dot(wn, uEye - vP)), smoothstep(0.0, 0.12, vWall)));
  }
  /* Close to the edge the rock is darker, as if scorched. */
  float scorch = 1.0 - 0.55 * exp(-dc * 5.0) * uOpen;
  float grain = n3(vec3(vRest * 3.0, 0.0));
  vec3 alb = mix(vec3(0.013, 0.014, 0.017), vec3(0.036, 0.038, 0.045), grain) * scorch;
  float rough = mix(0.24, 0.48, n3(vec3(vRest * 0.9, 7.0)));
  float contact = 1.0;
  { /* Soft darkness where the shop touches the ground. */
    vec2 q = abs(vRest) - vec2(1.16, 0.74);
    contact = mix(0.22, 1.0, smoothstep(-0.05, 0.75, length(max(q, 0.0))));
  }
  vec3 c = lit(vP, n, alb, rough, ao * contact, shopShadow(vP, uKey));
  /* Darker away from the fault, so the eye stays on it. */
  c *= mix(1.0, 0.42, smoothstep(3.0, 15.0, dc));

  /* The shop window throws light on the ground in front of it. */
  vec2 win = vRest - vec2(-0.3, 0.9);
  c += vec3(1.0, 0.62, 0.32) * alb * 5.0 * uLamp * smoothstep(-0.2, 0.25, win.y) * exp(-dot(win * vec2(0.9, 0.62), win * vec2(0.9, 0.62)));

  /* Inside the fault: hot at the bottom, moving slowly along its length. */
  if (vWall > 0.0) {
  float flow = n3(vec3(vP.x * 4.0, vP.z * 1.5 - uTime * 0.22, uTime * 0.10)) * 0.6 + n3(vec3(vP.x * 9.0, vP.z * 4.2 - uTime * 0.45, 3.0)) * 0.4;
  float hot = pow(vWall, 1.35) * (0.62 + 0.75 * flow);
  vec3 lava = heat(clamp(hot, 0.0, 1.0)) * smoothstep(0.02, 0.5, vWall);
  c += lava * smoothstep(0.0, 0.3, uOpen) * (1.0 - uCalm);
  }
  /* Healed: one thin quiet line. */
  float seam = exp(-dc * dc * 900.0) + 0.10 * exp(-dc * 9.0);
  c += COOL * seam * uCalm * (1.0 - uOpen) * (0.55 + 0.25 * sin(uTime * 0.7 - vRest.y * 0.5));

  if (rel.w > 0.01) c += heat(clamp(rel.w * 1.15 * (0.65 + 0.35 * n3(vec3(vRest * 1.2, uTime * 0.25))), 0.0, 0.9)) * rel.w * uOpen * (1.0 - uCalm) * 0.95;

  /* Fog, warm where it hangs over the fault. */
  float f = 1.0 - exp(-pow(vFog * 0.026, 1.6));
  float overFault = exp(-abs(vP.x - crackX(vP.z)) * 0.32) * exp(-max(vP.y, 0.0) * 0.45);
  vec3 fog = uFogColor + seamColor() * overFault * 0.085 * seamPower();
  c = mix(c, fog, f);
  gl_FragColor = vec4(c * edge, 1.0);
}
`;

function bake(renderer: THREE.WebGLRenderer, w: number, h: number, frag: string, uniforms: Record<string, THREE.IUniform>, tile: boolean) {
  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  const material = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return target;
}

/** Rows and columns are dense near the fault and the shop, and stretch out toward the hills. */
function grid(cols: number, rows: number) {
  const across: [number, number, number][] = [];
  const WALL = 7;
  for (const side of [-1, 1] as const) {
    const half: [number, number, number][] = [];
    for (let i = 0; i <= cols; i++) half.push([side, 29 * Math.pow(i / cols, 2.7), 0]);
    const wall: [number, number, number][] = [];
    for (let i = 1; i < WALL; i++) wall.push([side, 0, i / WALL]);
    if (side < 0) across.push(...half.reverse(), ...wall, [0, 0, 1]);
    else across.push(...wall.reverse(), ...half);
  }
  const zs: number[] = [];
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    zs.push(15 - 27 * t - 59 * Math.pow(t, 3.2));
  }
  const n = across.length;
  const position = new Float32Array(n * rows * 3);
  const aGrid = new Float32Array(n * rows * 3);
  const index = new Uint32Array((n - 1) * (rows - 1) * 6);
  let k = 0;
  zs.forEach((z, r) =>
    across.forEach((a, c) => {
      const at = (r * n + c) * 3;
      position[at + 2] = z;
      aGrid.set(a, at);
      if (r < rows - 1 && c < n - 1) {
        const i = r * n + c;
        index.set([i, i + 1, i + n, i + 1, i + n + 1, i + n], k);
        k += 6;
      }
    }),
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("aGrid", new THREE.BufferAttribute(aGrid, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export function makeTerrain(renderer: THREE.WebGLRenderer, shared: Record<string, THREE.IUniform>, high: boolean) {
  const area = new THREE.Vector4(AREA.x0, AREA.x1, AREA.z0, AREA.z1);
  const size = high ? 2048 : 1536;
  const none = { uOpen: { value: 0 }, uCalm: { value: 0 }, uTime: { value: 0 } };
  const height = bake(renderer, size, size, HEIGHT, { uArea: { value: area }, ...none }, false);
  const texel = new THREE.Vector2(1 / size, 1 / size);
  const relief = bake(renderer, size, size, NORMAL, { uMap: { value: height.texture }, uTexel: { value: texel }, uWorld: { value: new THREE.Vector2((AREA.x1 - AREA.x0) / size, (AREA.z1 - AREA.z0) / size) }, uAo: { value: 2.6 }, uSteep: { value: 1.7 } }, false);
  const fine = bake(renderer, 1024, 1024, DETAIL, {}, true);
  const detail = bake(renderer, 1024, 1024, NORMAL, { uMap: { value: fine.texture }, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, uWorld: { value: new THREE.Vector2(TILE / 1024, TILE / 1024) }, uAo: { value: 1 }, uSteep: { value: 0.55 } }, true);
  fine.dispose();

  const uniforms = {
    ...shared,
    uArea: { value: area },
    uHeight: { value: height.texture },
    uRelief: { value: relief.texture },
    uDetail: { value: detail.texture },
    uReach: { value: 90 },
    uLamp: { value: 1 },
    uSoft: { value: high ? 2.6 : 2 },
    uFogColor: { value: new THREE.Color(0.0065, 0.0078, 0.0112) },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG.replace("uniform float uReach;", "uniform float uReach; uniform float uLamp;"), uniforms });
  const mesh = new THREE.Mesh(high ? grid(110, 520) : grid(64, 300), material);
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    dispose() {
      height.dispose();
      relief.dispose();
      detail.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
