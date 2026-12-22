import * as THREE from "three";

/** How a face is drawn. The shop shader branches on these. */
const MAT = { plain: 0, brick: 1, printed: 2, glass: 3, lamp: 4 } as const;
type Mat = (typeof MAT)[keyof typeof MAT];
type V3 = [number, number, number];
type Rect = [number, number, number, number];

/** Places in the painted sheet, in pixels: x, y, width, height. */
const SHEET = 1024;
const ART = {
  window: [0, 0, 620, 400],
  door: [640, 0, 220, 480],
  sign: [0, 420, 620, 120],
  banner: [640, 500, 260, 500],
  coupon: [0, 560, 600, 340],
} as const satisfies Record<string, Rect>;

const C = {
  wall: [0.17, 0.175, 0.195] as V3,
  trim: [0.07, 0.074, 0.085] as V3,
  roof: [0.045, 0.048, 0.056] as V3,
  ivory: [0.62, 0.60, 0.55] as V3,
  charcoal: [0.055, 0.058, 0.07] as V3,
  metal: [0.12, 0.125, 0.14] as V3,
  white: [1, 1, 1] as V3,
};

class Builder {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  u: number[] = [];
  m: number[] = [];

  /** Corners counter-clockwise from bottom left, as seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, color: V3, mat: Mat = MAT.plain, art?: Rect) {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    const [x, y, w, h] = art ?? [0, 0, 0, 0];
    const uv = [
      [x, y + h],
      [x + w, y + h],
      [x + w, y],
      [x, y],
    ].map(([s = 0, t = 0]) => [s / SHEET, 1 - t / SHEET]);
    const at = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.p.push(...(at[i] ?? a));
      this.n.push(n.x, n.y, n.z);
      this.c.push(...color);
      this.u.push(...(uv[i] ?? [0, 0]));
      this.m.push(mat);
    }
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: V3, mat: Mat = MAT.plain) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, mat);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, mat);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, mat);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, mat);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, mat);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, mat);
  }
  ball(x: number, y: number, z: number, r: number, color: V3) {
    const at = (i: number, j: number): V3 => {
      const a = (i / 10) * Math.PI * 2;
      const t = (j / 5) * Math.PI;
      return [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
    };
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 10; i++)
        for (const [p, q] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]] as const) {
          const n = at(p, q);
          this.p.push(x + n[0] * r, y + n[1] * r, z + n[2] * r);
          this.n.push(...n);
          this.c.push(...color);
          this.u.push(0, 0);
          this.m.push(MAT.plain);
        }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("aMat", new THREE.Float32BufferAttribute(this.m, 1));
    return g;
  }
}

/** A small corner shop, about 2.3 wide. Its front faces the camera, on +z. */
export function shopGeometry() {
  const b = new Builder();
  const F = 0.72;
  b.box(-1.14, 1.14, 0, 0.07, -0.74, F + 0.05, C.trim); // step
  b.box(-1.1, 1.1, 0.07, 1.42, -0.7, F, C.wall, MAT.brick);
  // Front: dark timber frame, one wide window, one door.
  b.box(-1.1, 1.1, 0.07, 0.3, F, F + 0.035, C.trim);
  for (const x of [-1.1, 0.4, 0.98]) b.box(x, x + 0.12, 0.07, 1.06, F, F + 0.055, C.trim);
  b.box(-1.1, 1.1, 1.0, 1.08, F, F + 0.055, C.trim);
  b.quad([-0.98, 0.3, F + 0.02], [0.4, 0.3, F + 0.02], [0.4, 1.0, F + 0.02], [-0.98, 1.0, F + 0.02], C.white, MAT.glass, ART.window);
  b.box(-0.98, 0.4, 0.28, 0.315, F, F + 0.08, C.trim);
  for (const x of [-0.53, -0.07]) b.box(x, x + 0.022, 0.3, 1.0, F + 0.01, F + 0.045, C.trim);
  b.quad([0.52, 0.07, F + 0.02], [0.98, 0.07, F + 0.02], [0.98, 1.0, F + 0.02], [0.52, 1.0, F + 0.02], C.white, MAT.glass, ART.door);
  // Sign board, lit from two small lamps.
  b.box(-1.12, 1.12, 1.2, 1.5, F - 0.02, F + 0.07, C.trim);
  b.quad([-0.62, 1.23, F + 0.075], [0.62, 1.23, F + 0.075], [0.62, 1.47, F + 0.075], [-0.62, 1.47, F + 0.075], C.white, MAT.glass, ART.sign);
  // Striped awning with a hanging edge.
  const N = 11;
  for (let i = 0; i < N; i++) {
    const x0 = -1.12 + (2.24 * i) / N;
    const x1 = -1.12 + (2.24 * (i + 1)) / N;
    const col = i % 2 ? C.charcoal : C.ivory;
    b.quad([x0, 0.93, F + 0.44], [x1, 0.93, F + 0.44], [x1, 1.2, F + 0.05], [x0, 1.2, F + 0.05], col);
    b.quad([x1, 0.925, F + 0.44], [x0, 0.925, F + 0.44], [x0, 1.195, F + 0.05], [x1, 1.195, F + 0.05], C.charcoal);
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const a = s / steps;
      const e = (s + 1) / steps;
      const drop = (t: number) => 0.93 - 0.055 - 0.045 * Math.sin(Math.PI * t);
      const xa = x0 + (x1 - x0) * a;
      const xe = x0 + (x1 - x0) * e;
      b.quad([xa, drop(a), F + 0.44], [xe, drop(e), F + 0.44], [xe, 0.93, F + 0.44], [xa, 0.93, F + 0.44], col);
    }
  }
  // Side windows, and a small one at the back.
  for (const s of [-1, 1] as const) {
    const x = s * 1.103;
    const za = s > 0 ? 0.42 : -0.42;
    b.quad([x, 0.5, za], [x, 0.5, -za], [x, 0.98, -za], [x, 0.98, za], C.white, MAT.glass, ART.window);
    b.box(Math.min(x, x + s * 0.05), Math.max(x, x + s * 0.05), 0.45, 0.5, -0.47, 0.47, C.trim);
    b.box(Math.min(x, x + s * 0.05), Math.max(x, x + s * 0.05), 0.98, 1.03, -0.47, 0.47, C.trim);
  }
  // Roof with a low wall around it, and the things roofs have.
  b.box(-1.16, 1.16, 1.42, 1.48, -0.76, F + 0.04, C.trim);
  b.box(-1.14, 1.14, 1.48, 1.6, -0.74, -0.66, C.wall, MAT.brick);
  b.box(-1.14, -1.06, 1.48, 1.6, -0.74, F, C.wall, MAT.brick);
  b.box(1.06, 1.14, 1.48, 1.6, -0.74, F, C.wall, MAT.brick);
  b.box(-0.78, -0.3, 1.48, 1.72, -0.45, -0.05, C.metal);
  b.box(-0.74, -0.34, 1.72, 1.735, -0.41, -0.09, C.roof);
  b.box(0.62, 0.82, 1.48, 1.98, -0.55, -0.35, C.wall, MAT.brick);
  b.box(0.59, 0.85, 1.98, 2.03, -0.58, -0.32, C.trim);
  b.box(0.3, 0.315, 1.48, 2.2, -0.3, -0.285, C.metal);
  b.box(0.2, 0.415, 2.08, 2.092, -0.3, -0.288, C.metal);
  b.box(0.24, 0.375, 1.98, 1.992, -0.3, -0.288, C.metal);
  // Two lamps over the sign.
  for (const x of [-0.75, 0.75]) {
    b.box(x - 0.012, x + 0.012, 1.5, 1.58, F, F + 0.02, C.metal);
    b.box(x - 0.012, x + 0.012, 1.565, 1.58, F, F + 0.17, C.metal);
    b.box(x - 0.045, x + 0.045, 1.52, 1.566, F + 0.12, F + 0.2, C.white, MAT.lamp);
  }
  // Brackets that hold the banner and the coupon.
  b.box(-1.8, -1.1, 1.665, 1.69, 0.607, 0.632, C.metal);
  b.box(-1.14, -1.1, 1.4, 1.74, 0.6, 0.64, C.metal);
  b.box(1.1, 1.6, 1.335, 1.358, 0.607, 0.632, C.metal);
  b.box(1.1, 1.135, 1.2, 1.4, 0.6, 0.64, C.metal);
  // Crates of fruit under the window.
  for (const [x, w] of [
    [-0.92, 0.3],
    [-0.56, 0.34],
  ] as const) {
    b.box(x, x + w, 0.0, 0.17, F + 0.12, F + 0.34, [0.16, 0.12, 0.085]);
    for (let i = 0; i < 6; i++) {
      const cx = x + 0.05 + (i % 3) * (w / 3);
      const cz = F + 0.16 + Math.floor(i / 3) * 0.1;
      b.ball(cx + 0.03, 0.185, cz + 0.03, 0.042, i % 4 ? [0.42, 0.17, 0.05] : [0.34, 0.24, 0.07]);
    }
  }
  return b.build();
}

/** The holiday banner: cloth with a wave in it, hung from a pole. Origin at the top center. */
export function bannerGeometry() {
  const b = new Builder();
  const W = 0.46;
  const H = 0.9;
  const N = 10;
  const wave = (t: number) => 0.035 * Math.sin(t * 5.2 + 0.4) * t;
  const [ax, ay, aw, ah] = ART.banner;
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    const art: Rect = [ax, ay + ah * t0, aw, ah / N];
    const back: Rect = [ax + aw, ay + ah * t0, -aw, ah / N];
    b.quad([-W / 2, -H * t1, wave(t1)], [W / 2, -H * t1, wave(t1)], [W / 2, -H * t0, wave(t0)], [-W / 2, -H * t0, wave(t0)], C.white, MAT.printed, art);
    b.quad([W / 2, -H * t1, wave(t1) - 0.006], [-W / 2, -H * t1, wave(t1) - 0.006], [-W / 2, -H * t0, wave(t0) - 0.006], [W / 2, -H * t0, wave(t0) - 0.006], C.white, MAT.printed, back);
  }
  b.box(-W / 2 - 0.05, W / 2 + 0.05, -0.005, 0.02, -0.014, 0.012, C.metal);
  return b.build();
}

/** The coupon: a thick paper ticket on a string. Origin at the string. */
export function couponGeometry() {
  const b = new Builder();
  const W = 0.62;
  const H = 0.36;
  const T = 0.012;
  const y = -0.12;
  b.quad([-W / 2, y - H, T], [W / 2, y - H, T], [W / 2, y, T], [-W / 2, y, T], C.white, MAT.printed, ART.coupon);
  const [ax, ay, aw, ah] = ART.coupon;
  b.quad([W / 2, y - H, -T], [-W / 2, y - H, -T], [-W / 2, y, -T], [W / 2, y, -T], C.white, MAT.printed, [ax + aw, ay, -aw, ah]);
  b.box(-0.005, 0.005, y, 0, -0.005, 0.005, C.ivory);
  return b.build();
}

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Everything printed or lit on the shop, painted once on one sheet. */
export function paintSheet(display: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SHEET;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no 2d canvas");
  c.clearRect(0, 0, SHEET, SHEET);

  // The window: a warm room with shelves of goods in front of the light.
  {
    const [x, y, w, h] = ART.window;
    const g = c.createRadialGradient(x + w * 0.45, y + h * 0.2, 20, x + w * 0.5, y + h * 0.4, w * 0.75);
    g.addColorStop(0, "#ffe9c2");
    g.addColorStop(0.45, "#f3b265");
    g.addColorStop(1, "#7a431c");
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const sy of [170, 285, 392]) {
      c.fillStyle = "rgb(38 20 10 / 0.9)";
      c.fillRect(x, y + sy, w, 8);
      let px = x + 10;
      while (px < x + w - 30) {
        const pw = 14 + rnd() * 30;
        const ph = 26 + rnd() * 52;
        c.fillStyle = `rgb(${40 + rnd() * 60} ${22 + rnd() * 26} ${12 + rnd() * 14} / ${0.72 + rnd() * 0.25})`;
        if (rnd() > 0.55) {
          rounded(c, px, y + sy - ph, pw, ph, 5);
          c.fill();
          c.fillRect(px + pw * 0.32, y + sy - ph - 12, pw * 0.36, 14);
        } else if (rnd() > 0.4) c.fillRect(px, y + sy - ph, pw, ph);
        else {
          c.beginPath();
          c.arc(px + pw / 2, y + sy - pw / 2, pw / 2, 0, 7);
          c.fill();
        }
        px += pw + 5 + rnd() * 18;
      }
    }
    for (const lx of [0.25, 0.7]) {
      const r = c.createRadialGradient(x + w * lx, y + 40, 2, x + w * lx, y + 40, 90);
      r.addColorStop(0, "rgb(255 250 232)");
      r.addColorStop(0.2, "rgb(255 236 200 / 0.8)");
      r.addColorStop(1, "rgb(255 220 160 / 0)");
      c.fillStyle = r;
      c.fillRect(x, y, w, 150);
    }
  }
  // The door, with a pane of light and an open card.
  {
    const [x, y, w, h] = ART.door;
    c.fillStyle = "#15120f";
    c.fillRect(x, y, w, h);
    const g = c.createLinearGradient(0, y, 0, y + h * 0.7);
    g.addColorStop(0, "#ffdca6");
    g.addColorStop(1, "#a05f2a");
    c.fillStyle = g;
    rounded(c, x + 34, y + 34, w - 68, h * 0.58, 8);
    c.fill();
    c.fillStyle = "#1d140d";
    rounded(c, x + 62, y + 130, w - 124, 54, 6);
    c.fill();
    c.fillStyle = "#ffe9c9";
    c.font = `700 30px ${display}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("OPEN", x + w / 2, y + 159);
    c.fillStyle = "#e7c89a";
    c.fillRect(x + w - 30, y + h * 0.5, 9, 60);
  }
  // The sign.
  {
    const [x, y, w, h] = ART.sign;
    c.fillStyle = "#0b0a0a";
    c.fillRect(x, y, w, h);
    c.fillStyle = "#ffe3bb";
    c.font = `800 104px ${display}`;
    c.letterSpacing = "26px";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("SHOP", x + w / 2 + 13, y + h / 2 + 6);
    c.letterSpacing = "0px";
  }
  // The banner: a tree and a star on cream cloth.
  {
    const [x, y, w, h] = ART.banner;
    c.fillStyle = "#e9e2d2";
    c.fillRect(x, y, w, h);
    c.fillStyle = "#2b3242";
    c.fillRect(x, y, w, 26);
    c.fillRect(x, y + h - 60, w, 60);
    const mid = x + w / 2;
    for (const [ty, tw, th] of [
      [120, 84, 96],
      [178, 122, 110],
      [246, 160, 126],
    ] as const) {
      c.beginPath();
      c.moveTo(mid, y + ty);
      c.lineTo(mid + tw / 2, y + ty + th);
      c.lineTo(mid - tw / 2, y + ty + th);
      c.fill();
    }
    c.fillRect(mid - 11, y + 370, 22, 40);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 11 : 27;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      c.lineTo(mid + r * Math.cos(a), y + 92 + r * Math.sin(a));
    }
    c.fillStyle = "#b9853c";
    c.fill();
  }
  // The coupon.
  {
    const [x, y, w, h] = ART.coupon;
    c.fillStyle = "#e9e2d2";
    rounded(c, x, y, w, h, 26);
    c.fill();
    c.globalCompositeOperation = "destination-out";
    for (const cx of [x, x + w]) {
      c.beginPath();
      c.arc(cx, y + h / 2, 44, 0, 7);
      c.fill();
    }
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = "#2b3242";
    c.lineWidth = 7;
    c.setLineDash([16, 14]);
    c.beginPath();
    c.moveTo(x + 178, y + 26);
    c.lineTo(x + 178, y + h - 26);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = "#2b3242";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 190px ${display}`;
    c.fillText("%", x + 372, y + h / 2 + 12);
    c.save();
    c.translate(x + 112, y + h / 2);
    c.rotate(-Math.PI / 2);
    c.font = `700 46px ${display}`;
    c.fillText("COUPON", 0, 4);
    c.restore();
  }

  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
