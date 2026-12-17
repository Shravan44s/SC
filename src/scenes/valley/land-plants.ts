import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import type { V3 } from "./land-kit";
import { blend, rng } from "./land-kit";
import { CELL, type Cell } from "./land-material";
import type { Palette } from "./palette";

/** Collects leaf cards and stems into one geometry. Cells index the shared leaf sheet. */
class Leaves {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private t: number[] = [];
  vert(x: number, y: number, z: number, n: V3, c: Color, k: number, cell: Cell, u: number, v: number) {
    const [cx, cy] = CELL[cell];
    this.p.push(x, y, z); this.n.push(...n); this.c.push(c.r * k, c.g * k, c.b * k); this.t.push((cx + 0.02 + u * 0.96) / 4, (cy + 0.02 + v * 0.96) / 2);
  }
  /** A square card of leaves. Its normals point away from the crown centre, so the crown is lit as one round mass. */
  card(at: Vector3, size: number, face: Vector3, spin: number, centre: Vector3, c: Color, k: number, cell: Cell, lift = 0.35) {
    k *= 1.75; // The leaf sheet is mid grey, so lift it back to the palette colour.
    const u = new Vector3(0, 1, 0).cross(face); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize().applyAxisAngle(face, spin);
    const w = new Vector3().crossVectors(face, u).multiplyScalar(size / 2); u.multiplyScalar(size / 2);
    const q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
      const v = at.clone().addScaledVector(u, a).addScaledVector(w, b), n = v.clone().sub(centre).normalize(); n.y += lift; n.normalize();
      return { v, n: [n.x, n.y, n.z] as V3, s: [(a + 1) / 2, (b + 1) / 2] as const };
    });
    for (const i of [0, 1, 2, 0, 2, 3]) { const e = q[i]!; this.vert(e.v.x, e.v.y, e.v.z, e.n, c, k, cell, e.s[0], e.s[1]); }
  }
  stem(a: V3, b: V3, r0: number, r1: number, c: Color, seg = 5, k0 = 1, k1 = 1) {
    for (let i = 0; i < seg; i++) {
      const p = (i / seg) * 6.2832, q = ((i + 1) / seg) * 6.2832;
      const at = (o: V3, r: number, t: number, k: number, u: number, v: number) => this.vert(o[0] + Math.cos(t) * r, o[1], o[2] + Math.sin(t) * r, [Math.cos(t), 0.15, Math.sin(t)], c, k, "solid", u, v);
      at(a, r0, p, k0, 0, 1); at(b, r1, p, k1, 0, 0); at(b, r1, q, k1, 1, 0); at(a, r0, p, k0, 0, 1); at(b, r1, q, k1, 1, 0); at(a, r0, q, k0, 1, 1);
    }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(this.t), 2));
    g.computeBoundingSphere(); return g;
  }
  /** Cards spread over a rounded blob. Lower and inner ones are darker. */
  blob(r: () => number, at: V3, size: V3, cards: number, card: number, c: Color, cell: Cell, crown: Vector3) {
    for (let i = 0; i < cards; i++) {
      const y = 1 - (2 * (i + 0.5)) / cards, a = i * 2.39996 + r(), s = Math.sqrt(1 - y * y), d = new Vector3(Math.cos(a) * s, y, Math.sin(a) * s), k = 0.62 + r() * 0.3;
      const v = new Vector3(at[0] + d.x * size[0] * k, at[1] + d.y * size[1] * k, at[2] + d.z * size[2] * k);
      const face = d.clone().add(new Vector3(r() - 0.5, r() - 0.2, r() - 0.5)).normalize();
      this.card(v, card * (0.8 + r() * 0.45), face, r() * 6.28, crown, c, (0.58 + 0.47 * (y * 0.5 + 0.5)) * (0.8 + r() * 0.4), cell, 0.75);
    }
  }
}

/** All tree shapes stand on y = 0 at their natural height, in units. */
export function broadleaf(p: Palette) {
  const r = rng(3), l = new Leaves(), c = blend(p.forest, p.crop, 0.42), bark = new Color(p.bark), crown = new Vector3(0, 3.1, 0);
  l.stem([0, -0.3, 0], [0.1, 1.9, 0], 0.26, 0.18, bark, 4, 0.6, 0.8);
  for (const [x, y, z, s] of [[1.1, 3.1, 0.5, 1.5], [-0.9, 3, 0.8, 1.5], [-0.2, 3.2, -1.1, 1.5], [0.1, 4.2, 0, 1.55]] as const) { l.stem([0.08, 1.6, 0], [x * 0.8, y, z * 0.8], 0.1, 0.05, bark, 2, 0.6, 0.5); l.blob(r, [x, y, z], [s, s * 0.8, s], 5, 2.5, c, "clump", crown); }
  return l.build();
}
export function gum(p: Palette) {
  const r = rng(8), l = new Leaves(), c = blend(blend(p.forest, p.crop, 0.35), p.grassDry, 0.2), bark = blend(p.bark, p.wall, 0.5), crown = new Vector3(0, 3.6, 0);
  l.stem([0, -0.3, 0], [0.12, 4.6, 0.05], 0.2, 0.14, bark, 4, 0.75); l.stem([0.12, 4.6, 0.05], [0, 9.4, 0], 0.14, 0.04, bark, 3);
  for (const [x, y, z, s, h] of [[0.75, 4.9, 0.2, 0.95, 0.9], [-0.7, 5.8, 0.5, 1, 1], [0.35, 6.7, -0.7, 1.05, 1.1], [-0.35, 7.8, -0.15, 1.05, 1.1], [0.25, 8.7, 0.25, 0.85, 1], [0, 9.7, 0, 0.6, 0.9]] as const) l.blob(r, [x, y, z], [s, h, s], 4, 2, c, "gum", crown);
  return l.build();
}
/** Brazilian pine: a bare trunk with a wide crown of upturned arms, each ending in a tuft. */
export function araucaria(p: Palette) {
  const r = rng(13), l = new Leaves(), c = blend(p.forest, p.crop, 0.14), bark = new Color(p.bark);
  l.stem([0, -0.3, 0], [0, 8.6, 0], 0.27, 0.12, bark, 4, 0.65);
  for (const [y, n, reach, up, s] of [[6.6, 7, 2.5, 1.2, 1.75], [7.6, 5, 1.8, 1, 1.7]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + y + r() * 0.3, x = Math.cos(a), z = Math.sin(a), d = reach * (0.85 + r() * 0.25), tip = new Vector3(x * d, y + up, z * d), centre = new Vector3(0, y - 1.5, 0);
    l.stem([0, y, 0], [tip.x, tip.y, tip.z], 0.08, 0.05, bark, 2, 0.7);
    l.card(tip, s * 1.15, new Vector3(x * 0.35, 1, z * 0.35).normalize(), r() * 6, centre, c, 0.95 + r() * 0.2, "needles", 0.7);
    l.card(tip.clone().add(new Vector3(0, -0.06, 0)), s, new Vector3(x, 0.25, z).normalize(), r() * 6, centre, c, 0.72, "needles");
  }
  l.card(new Vector3(0, 9, 0), 1.8, new Vector3(0, 1, 0), 0, new Vector3(0, 6, 0), c, 1.05, "needles", 0.7); l.card(new Vector3(0, 9, 0), 1.5, new Vector3(1, 0.1, 0.2).normalize(), 1, new Vector3(0, 7, 0), c, 0.9, "needles");
  return l.build();
}
/** Cheap tree for the far hills: one full crown, no trunk. */
export function farTree(p: Palette) {
  const r = rng(31), l = new Leaves(), c = blend(p.forest, p.crop, 0.28);
  l.blob(r, [0, 2.2, 0], [1.9, 2.1, 1.9], 6, 3.9, c, "clump", new Vector3(0, 1.4, 0));
  return l.build();
}
export function bush(p: Palette) { const r = rng(41), l = new Leaves(); l.blob(r, [0, 0.45, 0], [0.7, 0.45, 0.7], 5, 1.25, blend(p.forest, p.crop, 0.5), "clump", new Vector3(0, 0, 0)); return l.build(); }
/** Upright cards of blades crossed at the foot: dark at the root, pale at the tip. */
function blades(c: Color, half: number, high: number, turns: number[], k: number) {
  const l = new Leaves(), n: V3 = [0, 1, 0];
  for (const a of turns) { const x = Math.cos(a) * half, z = Math.sin(a) * half, q = [[-x, 0, -z, 0, 1], [x, 0, z, 1, 1], [x, high, z, 1, 0], [-x, high, -z, 0, 0]] as const; for (const i of [0, 1, 2, 0, 2, 3]) { const v = q[i]!; l.vert(v[0], v[1], v[2], n, c, (v[1] ? 2 : 1.15) * k, "tuft", v[3], v[4]); } }
  return l;
}
export const tuft = (p: Palette) => blades(blend(p.grass, p.grassDry, 0.35), 0.4, 0.55, [0.2, 1.8], 1).build();
/** A clump of meadow grass, wider than it is tall. */
export const meadow = (p: Palette) => blades(blend(p.grass, p.cropLight, 0.35), 0.62, 0.62, [0.1, 1.15, 2.2], 1).build();
export const reed = (p: Palette) => blades(blend(p.cropLight, p.grassDry, 0.4), 0.42, 1.5, [0.3, 1.9], 0.95).build();
/** A low patch of wild flowers, tinted per copy. */
export function bloom() {
  const l = new Leaves(), n: V3 = [0, 1, 0], c = new Color("#ffffff"), s = 0.42, q = [[-s, 0.34, s, 0, 1], [s, 0.34, s, 1, 1], [s, 0.46, -s, 1, 0], [-s, 0.46, -s, 0, 0]] as const;
  for (const i of [0, 1, 2, 0, 2, 3]) { const v = q[i]!; l.vert(v[0], v[1], v[2], n, c, 1.3, "flower", v[3], v[4]); }
  return l.build();
}

/** A stretch of crop row, two and a half units long and one tall, for fields seen from a distance. */
export function cropRow() {
  const r = rng(71), l = new Leaves(), c = new Color("#ffffff");
  for (let i = 0; i < 3; i++) { const a = (i % 2 ? 0.5 : -0.5) + (r() - 0.5) * 0.5; l.card(new Vector3((r() - 0.5) * 0.25, 0.42 + r() * 0.2, -0.82 + i * 0.82), 1.3 + r() * 0.2, new Vector3(Math.cos(i * 2.2), 0.8, Math.sin(i * 2.2) * 0.5).normalize(), a * 3, new Vector3(0, -0.4, -0.82 + i * 0.82), c, 0.8 + r() * 0.4, "clump", 0.5); }
  return l.build();
}

/** One curved leaf growing out along angle `a`, as a strip that folds at the midrib. */
function blade(l: Leaves, a: number, from: V3, len: number, width: number, rise: number, droop: number, segs: number, fold: number, c: Color, k: number, cell: Cell) {
  const x = Math.cos(a), z = Math.sin(a), rows: { m: V3; s: V3; e: V3; n: V3; v: number }[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, d = len * t * (1 - droop * 0.18 * t), y = from[1] + rise * t - droop * t * t * len, w = (width / 2) * (1 - 0.15 * t), up = fold * width * 0.28;
    const slope = rise - 2 * droop * t * len, n = new Vector3(-x * slope * 0.8, 1, -z * slope * 0.8).normalize();
    rows.push({ m: [from[0] + x * d, y, from[2] + z * d], s: [from[0] + x * d - z * w, y + up, from[2] + z * d + x * w], e: [from[0] + x * d + z * w, y + up, from[2] + z * d - x * w], n: [n.x, n.y, n.z], v: t });
  }
  for (let i = 0; i < segs; i++) {
    const p = rows[i]!, q = rows[i + 1]!, kp = k * (0.72 + 0.34 * p.v), kq = k * (0.72 + 0.34 * q.v);
    const side = (A: V3, B: V3, ua: number, ub: number, C: V3, D: V3) => { l.vert(...A, p.n, c, kp, cell, ua, p.v); l.vert(...B, p.n, c, kp, cell, ub, p.v); l.vert(...C, q.n, c, kq, cell, ub, q.v); l.vert(...A, p.n, c, kp, cell, ua, p.v); l.vert(...C, q.n, c, kq, cell, ub, q.v); l.vert(...D, q.n, c, kq, cell, ua, q.v); };
    if (fold) { side(p.s, p.m, 0, 0.5, q.m, q.s); side(p.m, p.e, 0.5, 1, q.e, q.m); } else side(p.s, p.e, 0, 1, q.e, q.s);
  }
}
/** Tobacco about one unit tall: broad leaves in a spiral, the lowest ones ripening to yellow. */
export function tobacco(p: Palette, rich: boolean, flower: boolean) {
  const r = rng(flower ? 53 : 51), l = new Leaves(), n = rich ? 10 : 5, stalk = blend(p.cropLight, p.grassDry, 0.4), ripe = blend(p.cropLight, p.cured, 0.28), young = new Color(p.cropLight), deep = new Color(p.crop);
  if (rich) l.stem([0, 0, 0], [0.02, 1.02, 0], 0.035, 0.02, stalk, 2, 0.5, 1);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), c = t < 0.2 ? ripe.clone().lerp(deep, t * 4) : deep.clone().lerp(young, (t - 0.2) * 0.9);
    blade(l, i * 2.4 + r() * 0.4, [0, 0.14 + t * 0.82, 0], (0.82 - t * 0.4) * (0.92 + r() * 0.16), (0.5 - t * 0.2) * (rich ? 1.1 : 1.5), 0.16 + t * 0.26, 0.85 - t * 0.35, rich && i < 3 ? 3 : 2, rich && i < 7 ? 1 : 0, c, 0.74 + t * 0.6, "tobacco");
  }
  if (flower) {
    const c = blend("#f3a9b8", p.wall, p.night ? 0.1 : 0.2), top = new Vector3(0.02, 1.2, 0);
    l.stem([0.02, 1, 0], [0.02, 1.18, 0], 0.018, 0.015, stalk, 2);
    for (let i = 0; i < (rich ? 3 : 1); i++) l.card(top.clone().add(new Vector3((r() - 0.5) * 0.12, r() * 0.08, (r() - 0.5) * 0.12)), rich ? 0.3 : 0.42, new Vector3(Math.cos(i * 1.9), i % 2 ? 1 : 0.5, Math.sin(i * 1.9)).normalize(), i, new Vector3(0, 1, 0), c, 0.72, "flower", 0.6);
  }
  return l.build();
}
/** A bunch of cured leaves tied at the top, hanging down. Origin is the tie. */
export function hangingHand(p: Palette) {
  const r = rng(61), l = new Leaves();
  for (let i = 0; i < 5; i++) blade(l, i * 1.257 + r() * 0.4, [0, 0, 0], 0.2 + r() * 0.1, 0.4, -0.42 - r() * 0.34, 0.6, 2, 0, blend(p.cured, p.curedDeep, r() * 0.8), 0.95 + r() * 0.3, "cured");
  return l.build();
}
