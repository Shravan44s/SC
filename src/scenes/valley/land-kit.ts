import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, Matrix4, Quaternion, SphereGeometry, Vector3 } from "three";

/** Small repeatable random source, so the valley looks the same on every visit. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export type V3 = readonly [number, number, number];
/** Surface: colour, then how metallic and how strongly it lights up at night. */
export interface Paint { c: Color; metal: number; glow: number; vary: number }
export const paint = (c: string | Color, o: { metal?: number; glow?: number; vary?: number; mul?: number } = {}): Paint => ({ c: new Color(c).multiplyScalar(o.mul ?? 1), metal: o.metal ?? 0, glow: o.glow ?? 0, vary: o.vary ?? 0.06 });

/* Chamfered box, worked out once: each corner point is a sign triple plus the face it lies on. */
type P = [number, number, number, number];
const BOX: { pts: P[]; n: V3 }[] = (() => {
  const out: { pts: P[]; n: V3 }[] = [], s = [-1, 1];
  const face = (pts: P[], n: V3) => {
    const p = (q: P) => new Vector3(...([0, 1, 2].map((i) => q[i]! * (i === q[3] ? 1 : 0.8)) as [number, number, number]));
    const a = p(pts[0]!), c = p(pts[1]!).sub(a).cross(p(pts[2]!).sub(a));
    const o = c.dot(new Vector3(...n)) < 0 ? [...pts].reverse() : pts, l = Math.hypot(...n);
    for (let i = 2; i < o.length; i++) out.push({ pts: [o[0]!, o[i - 1]!, o[i]!], n: [n[0] / l, n[1] / l, n[2] / l] });
  };
  const at = (axis: number, v: number, b: number, vb: number, c: number, vc: number, on: number): P => { const q: P = [0, 0, 0, on]; q[axis] = v; q[b] = vb; q[c] = vc; return q; };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const v of s) {
      const n: [number, number, number] = [0, 0, 0]; n[a] = v;
      face([at(a, v, b, -1, c, -1, a), at(a, v, b, 1, c, -1, a), at(a, v, b, 1, c, 1, a), at(a, v, b, -1, c, 1, a)], n);
      for (const w of s) { const m: [number, number, number] = [0, 0, 0]; m[a] = v; m[b] = w; face([at(a, v, b, w, c, -1, a), at(a, v, b, w, c, 1, a), at(a, v, b, w, c, 1, b), at(a, v, b, w, c, -1, b)], m); }
    }
  }
  for (const x of s) for (const y of s) for (const z of s) face([[x, y, z, 0], [x, y, z, 1], [x, y, z, 2]], [x, y, z]);
  return out;
})();

const tmp = new Matrix4(), mat = new Matrix4(), quat = new Quaternion(), eul = new Euler(), vp = new Vector3(), vs = new Vector3(), c0 = new Color();
const shapes = new Map<string, BufferGeometry>();
const shape = (key: string, make: () => BufferGeometry) => { let g = shapes.get(key); if (!g) { const raw = make(); g = raw.index ? raw.toNonIndexed() : raw; shapes.set(key, g); } return g; };

/** Collects any number of painted parts into one geometry: one draw call for a whole farmyard. */
export class Mass {
  private data = new Float32Array(13 * 12000);
  private n = 0;
  private base = new Matrix4();
  private e = this.base.elements;
  constructor(private rand: () => number, /** Darken the foot of walls, where dirt and shade gather. */ public dirt = true, /** Drop bevels, round parts and tiny pieces, for a model seen from far away. */ private plain = false) {}

  private put(x: number, y: number, z: number, nx: number, ny: number, nz: number, p: Paint, k: number) {
    if ((this.n + 1) * 13 > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; }
    const e = this.e, d = this.data, o = this.n++ * 13;
    const wy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    const X = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, Z = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    let NX = e[0]! * nx + e[4]! * ny + e[8]! * nz, NY = e[1]! * nx + e[5]! * ny + e[9]! * nz, NZ = e[2]! * nx + e[6]! * ny + e[10]! * nz;
    const l = Math.sqrt(NX * NX + NY * NY + NZ * NZ) || 1; NX /= l; NY /= l; NZ /= l;
    const s = this.dirt && wy < 1 ? k * (0.74 + 0.26 * Math.max(0, wy)) : k, ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    d[o] = X; d[o + 1] = wy; d[o + 2] = Z; d[o + 3] = NX; d[o + 4] = NY; d[o + 5] = NZ;
    d[o + 6] = p.c.r * s; d[o + 7] = p.c.g * s; d[o + 8] = p.c.b * s;
    if (ay > ax && ay > az) { d[o + 9] = X * 0.3; d[o + 10] = Z * 0.3; } else if (ax > az) { d[o + 9] = Z * 0.3; d[o + 10] = wy * 0.3; } else { d[o + 9] = X * 0.3; d[o + 10] = wy * 0.3; }
    d[o + 11] = p.metal; d[o + 12] = p.glow;
  }
  private shade(p: Paint) { return 1 + (this.rand() - 0.5) * 2 * p.vary; }
  private local(pos: V3, rot?: V3, scale?: V3) {
    tmp.copy(this.base);
    this.base.multiply(mat.compose(vp.set(...pos), quat.setFromEuler(eul.set(...(rot ?? [0, 0, 0]))), vs.set(...(scale ?? [1, 1, 1]))));
    return tmp.clone();
  }
  box(p: Paint, size: V3, pos: V3, o: { rot?: V3; bevel?: number } = {}): this {
    if (this.plain && Math.max(...size) < 0.4) return this;
    const saved = this.local(pos, o.rot), k = this.shade(p), [a, b, c] = [size[0] / 2, size[1] / 2, size[2] / 2], r = this.plain ? 0 : Math.min(o.bevel ?? 0, a * 0.8, b * 0.8, c * 0.8);
    // Plain boxes use only the six faces, which come out full size when the bevel is zero.
    for (const f of BOX) {
      if (r === 0 && Math.abs(f.n[0]) + Math.abs(f.n[1]) + Math.abs(f.n[2]) > 1.01) continue;
      for (const q of f.pts) this.put(q[0] * (q[3] === 0 ? a : a - r), q[1] * (q[3] === 1 ? b : b - r), q[2] * (q[3] === 2 ? c : c - r), f.n[0], f.n[1], f.n[2], p, k);
    }
    this.base.copy(saved); return this;
  }
  /** Any three.js shape. */
  geo(p: Paint, g: BufferGeometry, pos: V3, rot?: V3, scale?: V3): this {
    const saved = this.local(pos, rot, scale), k = this.shade(p), a = g.getAttribute("position"), n = g.getAttribute("normal");
    const [sx, sy, sz] = scale ?? [1, 1, 1];
    for (let i = 0; i < a.count; i++) this.put(a.getX(i), a.getY(i), a.getZ(i), n.getX(i) / (sx * sx), n.getY(i) / (sy * sy), n.getZ(i) / (sz * sz), p, k);
    this.base.copy(saved); return this;
  }
  /** Cylinder along Y unless rotated. */
  cyl(p: Paint, r0: number, r1: number, h: number, pos: V3, rot?: V3, seg = 10): this { if (this.plain) { if (Math.max(h, r1 * 2) < 0.4) return this; seg = Math.min(seg, 7); } return this.geo(p, shape(`c${(r0 / r1).toFixed(3)},${seg}`, () => new CylinderGeometry(r0 / r1, 1, 1, seg)), pos, rot, [r1, h, r1]); }
  ball(p: Paint, size: V3, pos: V3, seg = 8): this { return this.geo(p, shape(`s${seg}`, () => new SphereGeometry(1, seg, Math.ceil(seg * 0.7))), pos, undefined, size); }
  /** Flat panel through four corners, counter-clockwise from the visible side. */
  quad(p: Paint, a: V3, b: V3, c: V3, d: V3, k = this.shade(p), kc = k): this {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    this.put(a[0], a[1], a[2], nx, ny, nz, p, k); this.put(b[0], b[1], b[2], nx, ny, nz, p, k); this.put(c[0], c[1], c[2], nx, ny, nz, p, kc);
    if (d !== c) { this.put(a[0], a[1], a[2], nx, ny, nz, p, k); this.put(c[0], c[1], c[2], nx, ny, nz, p, kc); this.put(d[0], d[1], d[2], nx, ny, nz, p, kc); }
    return this;
  }
  tri(p: Paint, a: V3, b: V3, c: V3): this { return this.quad(p, a, b, c, c); }
  /** A round bar between two points. */
  bar(p: Paint, a: V3, b: V3, r: number, seg = 6): this {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = d.length();
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
    return this.cyl(p, r, r, h, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], seg);
  }
  /** Ribbed metal sheet lying in XZ: ribs run along Z. Includes the plain underside. */
  sheet(p: Paint, w: number, l: number, pos: V3, rot?: V3, pitch = 0.32): this {
    return this.at(pos, rot, () => {
      const n = Math.max(2, Math.round(w / (this.plain ? pitch * 2 : pitch))), s = w / n, h = 0.07;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + i * s, k = this.shade(p);
        this.quad(p, [x, 0, l / 2], [x + s * 0.5, h, l / 2], [x + s * 0.5, h, -l / 2], [x, 0, -l / 2], k);
        this.quad(p, [x + s * 0.5, h, l / 2], [x + s, 0, l / 2], [x + s, 0, -l / 2], [x + s * 0.5, h, -l / 2], k * 0.97);
      }
      this.box(p, [w, 0.05, l], [0, -0.03, 0]);
    });
  }
  /** Runs `draw` with everything inside moved and turned. */
  at(pos: V3, rot: V3 | undefined, draw: () => void): this { const saved = this.local(pos, rot); draw(); this.base.copy(saved); return this; }

  build(): BufferGeometry {
    const n = this.n, d = this.data, g = new BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), fx = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 13, a = i * 3, b = i * 2;
      pos[a] = d[o]!; pos[a + 1] = d[o + 1]!; pos[a + 2] = d[o + 2]!; nor[a] = d[o + 3]!; nor[a + 1] = d[o + 4]!; nor[a + 2] = d[o + 5]!;
      col[a] = d[o + 6]!; col[a + 1] = d[o + 7]!; col[a + 2] = d[o + 8]!; uv[b] = d[o + 9]!; uv[b + 1] = d[o + 10]!; fx[b] = d[o + 11]!; fx[b + 1] = d[o + 12]!;
    }
    this.data = new Float32Array(0);
    g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setAttribute("color", new BufferAttribute(col, 3));
    g.setAttribute("uv", new BufferAttribute(uv, 2)); g.setAttribute("aFx", new BufferAttribute(fx, 2));
    g.computeBoundingSphere();
    return g;
  }
}
export const blend = (a: string | Color, b: string | Color, k: number) => c0.set(a).clone().lerp(new Color(b), k);
