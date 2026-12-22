/**
 * Shader code shared by everything in the landing scene. The one rule that holds it together:
 * the ground, the slabs, the shop and the lava all bend along the same line, `cutX`, so when the
 * fault closes the two halves meet exactly.
 */

export const NOISE = /* glsl */ `
float h11(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
vec2 h22(vec2 p, float per) {
  p = mod(p, per);
  vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.xx + a.yz) * a.zy);
}
float h21(vec2 p, float per) { return h22(p, per).x; }
float vnoise(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h21(i, per), h21(i + vec2(1, 0), per), f.x), mix(h21(i + vec2(0, 1), per), h21(i + vec2(1, 1), per), f.x), f.y) * 2.0 - 1.0;
}
float fbm(vec2 p, float per) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p, per); p *= 2.0; per *= 2.0; a *= 0.5; }
  return s;
}
float ridged(vec2 p) {
  float a = 0.5, s = 0.0, w = 1.0;
  for (int i = 0; i < 6; i++) {
    float n = 1.0 - abs(vnoise(p, 4096.0));
    n *= n * w; w = clamp(n * 1.8, 0.0, 1.0);
    s += a * n; p = p * 2.03 + 7.1; a *= 0.5;
  }
  return s;
}
/* A plate of rock per cell, each tilted its own way: x is height, y is the distance to the next plate. */
vec2 shard(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0), rel = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 r = g + 0.1 + 0.8 * h22(i + g, per) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; rel = r; } else if (d < d2) d2 = d;
  }
  vec2 t = h22(id + 17.0, per) - 0.5;
  return vec2((h21(id + 41.0, per) - 0.5) * 0.9 - dot(rel, t) * 1.5, sqrt(d2) - sqrt(d1));
}
`;

export const FAULT = /* glsl */ `
uniform float uOpen;   // 0 shut, 1 fully open
uniform float uCalm;   // 0 ember, 1 healed light
uniform float uTime;

float jh(float n) { return fract(sin(n * 91.7 + 4.1) * 4375.85) * 2.0 - 1.0; }
float jag(float t) { float i = floor(t), f = fract(t); return mix(jh(i), jh(i + 1.0), f); }
/* Behind the shop the fault swings out to the right and back, so it can be seen running to the hills. */
float bend(float z) {
  float b = max(0.0, -z - 1.6);
  return 2.9 * smoothstep(0.0, 8.0, b) - 4.9 * smoothstep(6.0, 27.0, b) + 4.0 * smoothstep(24.0, 48.0, b) + 0.5 * smoothstep(1.8, 7.0, z);
}
float crackX(float z) {
  float a = abs(z);
  float wide = smoothstep(2.0, 16.0, a);
  return 0.17 * jag(z * 0.9 + 2.3) + 0.06 * jag(z * 3.3 + 9.0) + wide * (0.45 * jag(z * 0.42 + 1.0)) + bend(z);
}
float cutX(float y, float z) {
  return crackX(z) + 0.15 * jag(y * 2.7 + 5.2) * smoothstep(0.0, 0.3, abs(y));
}
float gapAt(float z) {
  float g = 0.4 + 0.12 * jag(z * 1.7 + 3.0) + 0.30 * smoothstep(2.0, 9.0, abs(z)) + 0.35 * smoothstep(-6.0, -20.0, z);
  return max(0.012, g * uOpen);
}
/* Moves one side of the world. The right side steps up, like the mark in the logo. */
vec3 slip(vec3 p, float side, float lean) {
  float a = side * -0.055 * uOpen * lean;
  p.xy = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  p.x += side * gapAt(p.z) * 0.5;
  p.y += (side > 0.0 ? 0.24 : -0.05) * uOpen;
  p.z += side * -0.07 * uOpen;
  return p;
}
vec3 heat(float t) {
  vec3 c = mix(vec3(0.05, 0.004, 0.0), vec3(0.75, 0.085, 0.012), smoothstep(0.0, 0.42, t));
  c = mix(c, vec3(2.6, 0.72, 0.16), smoothstep(0.35, 0.72, t));
  return mix(c, vec3(6.2, 3.3, 1.35), smoothstep(0.7, 1.0, t));
}
const vec3 EMBER = vec3(1.0, 0.30, 0.075);
const vec3 COOL = vec3(0.42, 0.95, 0.78);
vec3 seamColor() { return mix(EMBER, COOL, uCalm); }
float seamPower() { return max(uOpen, uCalm * 0.11); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0));
  vec4 lo = fract(sin(a) * 43758.5453), hi = fract(sin(a + 1.0) * 43758.5453);
  vec4 m = mix(lo, hi, f.x);
  return mix(mix(m.x, m.y, f.y), mix(m.z, m.w, f.y), f.z);
}
`;

export const LIGHT = /* glsl */ `
uniform vec3 uKey;    // direction to the cool key light, behind and to the left
uniform vec3 uEye;    // camera, in the space of this object
uniform float uDawn;  // lifts the cool light once everything is healed

float ggx(float nh, float r) { float a = r * r; a *= a; float d = nh * nh * (a - 1.0) + 1.0; return a / (3.1416 * d * d + 1e-5); }

/* The shop as a box between a point and the light. The penumbra grows with distance. */
float shopShadow(vec3 p, vec3 l) {
  vec3 c = vec3(0.0, 0.72, 0.0), b = vec3(1.18, 0.74, 0.74);
  vec3 ro = p - c, m = 1.0 / l, n = m * ro, k = abs(m) * b;
  vec3 t1 = -n - k, t2 = -n + k;
  float tN = max(max(t1.x, t1.y), t1.z), tF = min(min(t2.x, t2.y), t2.z);
  float mid = max((tN + tF) * 0.5, 0.0);
  vec3 q = abs(ro + l * mid) - b;
  float sd = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
  float w = 0.03 + 0.16 * mid;
  return smoothstep(-w, w, sd);
}

vec3 lit(vec3 p, vec3 n, vec3 alb, float rough, float ao, float shade) {
  vec3 v = normalize(uEye - p);
  float nl = max(dot(n, uKey), 0.0);
  vec3 h = normalize(uKey + v);
  float fr = 0.045 + 0.955 * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  vec3 keyC = mix(vec3(0.50, 0.63, 0.95), vec3(0.72, 0.88, 1.0), uDawn) * (2.3 + 1.1 * uDawn);
  vec3 c = keyC * nl * shade * (alb + fr * ggx(max(dot(n, h), 0.0), rough) * 0.42);
  /* A weak light from the front so nothing is a black hole, and a sky that fills from above. */
  float front = max(dot(n, normalize(vec3(0.35, 0.45, 0.9))), 0.0);
  c += alb * (vec3(0.16, 0.18, 0.23) * front + vec3(0.10, 0.125, 0.18) * (0.5 + 0.5 * n.y)) * ao * (1.0 + 0.9 * uDawn);
  /* The rim the sky puts on edges that turn away. */
  float rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += vec3(0.05, 0.065, 0.1) * rim * ao;

  /* The fault is a line of light just above the ground. */
  float zc = p.z;
  vec3 L = vec3(crackX(zc), min(0.12, p.y * 0.35 + 0.1), zc) - p;
  float d = length(L.xy); L.z += 0.25;
  vec3 ld = normalize(L);
  float wrap = max((dot(n, ld) + 0.35) / 1.35, 0.0);
  float fall = 1.0 / (0.10 + d * d * 1.5) * exp(-d * 0.35);
  float s = seamPower();
  float flick = 0.94 + 0.06 * sin(uTime * 2.1 + p.z * 1.7) * (1.0 - uCalm);
  float nh = max(dot(n, normalize(ld + v)), 0.0);
  c += seamColor() * s * flick * fall * wrap * (alb * 1.7 + 0.055 * ggx(nh, max(rough, 0.3))) * mix(ao, 1.0, 0.4);
  return c;
}
`;
