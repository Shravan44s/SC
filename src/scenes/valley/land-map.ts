import { stopOn } from "@/lib/features";
import { CanvasTexture, Color, SRGBColorSpace } from "three";
import { ROAD, SITE, groundY } from "./layout";
import { blend, clamp, rng, smooth } from "./land-kit";
import type { Palette } from "./palette";

/* ── River ───────────────────────────────────────────────── */
/** River centre at a few depths. It passes between the plant and the warehouse. */
const BENDS: [number, number][] = [[-520, -70], [-210, -34], [-170, -14], [-128, -30], [-84, -13], [-46, -13], [-24, -8.8], [0, -8.5], [22, -8.6], [36, -13], [56, -19], [76, -10], [100, -20], [150, -8], [420, 10]];
export function riverX(z: number) {
  let i = 1;
  while (i < BENDS.length - 1 && BENDS[i]![0] < z) i++;
  const [z0, x0] = BENDS[i - 1]!, [z1, x1] = BENDS[i]!;
  const a = BENDS[Math.max(0, i - 2)]!, b = BENDS[Math.min(BENDS.length - 1, i + 1)]!, h = z1 - z0, t = clamp((z - z0) / h);
  const m0 = ((x1 - a[1]) / (z1 - a[0] || 1)) * h, m1 = ((b[1] - x0) / (b[0] - z0 || 1)) * h;
  return (2 * t ** 3 - 3 * t * t + 1) * x0 + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * x1 + (t ** 3 - t * t) * m1;
}
export const RIVER_HALF = 2.9;
const R0 = -420, R1 = 400;
/** Water height at every unit of depth. It only ever falls on the way down the valley. */
const LEVEL = (() => { const l = new Float32Array(R1 - R0 + 1); let y = 1e9; for (let z = R0; z <= R1; z++) { y = Math.min(y, Math.min(hills(riverX(z) - 4, z), hills(riverX(z) + 4, z)) - 0.75); l[z - R0] = y; } return l; })();
export const waterY = (z: number) => LEVEL[Math.round(clamp(z, R0, R1) - R0)]!;
const riverSlope = (z: number) => Math.hypot(1, (riverX(z + 1) - riverX(z - 1)) / 2);
export const riverGap = (x: number, z: number) => Math.abs(x - riverX(z)) / riverSlope(z);

/* ── Ground ──────────────────────────────────────────────── */
/** Further ranges behind the working valley, so the skyline is never flat. */
function hills(x: number, z: number) {
  const far = smooth(-150, -330, z) * (34 + 22 * Math.sin(x * 0.013 + 0.6) + 14 * Math.sin(x * 0.031 + z * 0.01)) + smooth(190, 420, Math.abs(x - 12)) * (20 + 13 * Math.sin(z * 0.02 + x * 0.007));
  return groundY(x, z) + Math.max(0, far);
}
export function landY(x: number, z: number) {
  let y = hills(x, z);
  const rx = riverX(z);
  // Level the verges where the road climbs out of the valley.
  if (Math.abs(x - 12) > 130) { const gap = roadGap(x, z); if (gap < 14) { const bed = hills(x, roadZ(x)) - 0.3 * smooth(130, 150, Math.abs(x - 12)); y = bed + (y - bed) * smooth(4.4, 14, gap); } }
  if (Math.abs(x - rx) > 40) return y;
  const d = Math.abs(x - rx) / riverSlope(z), w = waterY(z), cut = Math.max(0, y - w), bank = RIVER_HALF + 1.9 + cut * 0.55;
  if (d >= bank) return y;
  return d < RIVER_HALF ? w - 0.25 - 0.9 * (1 - (d / RIVER_HALF) ** 2) : w - 0.25 + (y - w + 0.25) * smooth(RIVER_HALF, bank, d);
}

/* ── Road ────────────────────────────────────────────────── */
export interface RoadPoint { x: number; y: number; z: number; /** Unit direction of travel, west to east. */ dx: number; dz: number; s: number }
/** The shared road, evenly sampled, carried on past both ends so trucks come and go over the horizon. */
export const ROAD_POINTS: RoadPoint[] = (() => {
  const mid = ROAD.getSpacedPoints(220), a = mid[0]!, b = mid[mid.length - 1]!, ta = ROAD.getTangent(0), tb = ROAD.getTangent(1), pts: { x: number; z: number }[] = [];
  for (let i = 60; i > 0; i--) pts.push({ x: a.x - ta.x * i * 2, z: a.z - ta.z * i * 2 + (i / 60) ** 2 * 34 });
  mid.forEach((p) => pts.push({ x: p.x, z: p.z }));
  for (let i = 1; i <= 60; i++) pts.push({ x: b.x + tb.x * i * 2, z: b.z + tb.z * i * 2 + (i / 60) ** 2 * 60 });
  let s = 0;
  return pts.map((p, i) => {
    const q = pts[Math.max(0, i - 1)]!, n = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(n.x - q.x, n.z - q.z);
    if (i) s += Math.hypot(p.x - q.x, p.z - q.z);
    return { x: p.x, y: Math.max(groundY(p.x, p.z), hills(p.x, p.z)) + 0.06, z: p.z, dx: (n.x - q.x) / l, dz: (n.z - q.z) / l, s };
  });
})();
export const ROAD_LENGTH = ROAD_POINTS[ROAD_POINTS.length - 1]!.s;
/** Writes the point `s` units along the road into `out`. */
export function roadAt(s: number, out: RoadPoint) {
  let lo = 0, hi = ROAD_POINTS.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ROAD_POINTS[m]!.s <= s) lo = m; else hi = m; }
  const a = ROAD_POINTS[lo]!, b = ROAD_POINTS[hi]!, k = clamp((s - a.s) / (b.s - a.s || 1));
  out.x = a.x + (b.x - a.x) * k; out.y = a.y + (b.y - a.y) * k; out.z = a.z + (b.z - a.z) * k; out.dx = a.dx + (b.dx - a.dx) * k; out.dz = a.dz + (b.dz - a.dz) * k; out.s = s;
  return out;
}
const ROAD_Z = (() => { const l = new Float32Array(601); let i = 0; for (let x = -280; x <= 320; x++) { while (i < ROAD_POINTS.length - 2 && ROAD_POINTS[i + 1]!.x < x) i++; const a = ROAD_POINTS[i]!, b = ROAD_POINTS[i + 1]!; l[x + 280] = a.z + (b.z - a.z) * clamp((x - a.x) / (b.x - a.x || 1)); } return l; })();
export const roadZ = (x: number) => { const k = clamp(x, -280, 319) + 280, i = Math.floor(k); return ROAD_Z[i]! + (ROAD_Z[i + 1]! - ROAD_Z[i]!) * (k - i); };
export const roadS = (x: number) => ROAD_POINTS.find((p) => p.x >= x)?.s ?? ROAD_LENGTH;
/** Distance to the road centre, close enough for planting and painting. */
export const roadGap = (x: number, z: number) => Math.abs(z - roadZ(x)) / Math.hypot(1, roadZ(x + 1) - roadZ(x - 1)) * (Math.abs(x) < 300 ? 1 : 9);

/* ── Fields ──────────────────────────────────────────────── */
export type Crop = "tobacco" | "maize" | "stubble" | "ploughed" | "pasture" | "young";
export interface Field { /** Corners in order: back left, back right, front right, front left. */ pts: [[number, number], [number, number], [number, number], [number, number]]; crop: Crop; /** Rows run away from the viewer, or across. */ along: boolean; seed: number }
export const FIELDS: Field[] = (() => {
  const r = rng(77), out: Field[] = [], kinds: Crop[] = ["tobacco", "maize", "tobacco", "stubble", "ploughed", "young", "tobacco", "pasture"];
  let k = 2;
  const band = (x0: number, x1: number, back: (x: number) => number, front: (x: number) => number, keep: number, wide: number) => {
    for (let x = x0; x < x1;) {
      const w = wide * (0.7 + r() * 0.75), gap = 2.2 + r() * 2; let a = x, b = Math.min(x1, x + w);
      const zm = (back((a + b) / 2) + front((a + b) / 2)) / 2, near = (z: number) => riverX(z), lo = Math.min(near(back(a)), near(zm), near(front(a))) - 9, hi = Math.max(near(back(a)), near(zm), near(front(a))) + 9;
      x += w + gap;
      if (a < hi && b > lo) { if (lo - a > 9) b = lo; else if (b - hi > 9) a = hi; else continue; }
      const crop = kinds[k++ % kinds.length]!;
      if (r() > keep || b - a < 8) continue;
      const j = () => (r() - 0.5) * 2.4;
      out.push({ pts: [[a + j(), back(a) + j()], [b + j(), back(b) + j()], [b + j(), front(b) + j()], [a + j(), front(a) + j()]], crop, along: r() > 0.35, seed: Math.floor(r() * 1e6) });
    }
  };
  band(-170, 188, (x) => roadZ(x) + 9, (x) => Math.max(roadZ(x) + 26, 60 + Math.sin(x * 0.05) * 4), 0.97, 25);
  band(-176, 196, (x) => 64 + Math.sin(x * 0.05) * 4, () => 96, 0.94, 32);
  band(-120, 150, () => 100, () => 134, 0.9, 36);
  band(-176, 190, () => -60, () => -34, 0.97, 24);
  band(-190, 200, () => -92, () => -64, 0.78, 30);
  band(-190, 200, () => -128, () => -97, 0.6, 34);
  band(-186, -124, () => -30, () => 24, 0.95, 24);
  band(134, 196, () => -30, () => 2, 0.95, 24);
  return out;
})();
/** One byte per 2-unit square: which squares a field touches. Planting asks this thousands of times. */
const TAKEN = (() => { const t = new Uint8Array(220 * 160); for (const f of FIELDS) { const xs = f.pts.map((p) => p[0]), zs = f.pts.map((p) => p[1]); for (let z = Math.floor((Math.min(...zs) + 160) / 2); z <= (Math.max(...zs) + 160) / 2; z++) for (let x = Math.floor((Math.min(...xs) + 210) / 2); x <= (Math.max(...xs) + 210) / 2; x++) if (x >= 0 && x < 220 && z >= 0 && z < 160) t[z * 220 + x] = 1; } return t; })();
const taken = (x: number, z: number) => { const i = Math.floor((x + 210) / 2), j = Math.floor((z + 160) / 2); return i >= 0 && i < 220 && j >= 0 && j < 160 && TAKEN[j * 220 + i] === 1; };
const YARDS = Object.values(SITE);
/** True where nothing else stands: clear of sites, road, river and fields. */
export function free(x: number, z: number, m = 1.5, /** Room kept in front of the sites, so nothing blocks the view. */ tall = true) {
  if (taken(x, z)) return false;
  for (const s of YARDS) { if (Math.abs(x - s.x) < s.hw + m && Math.abs(z - s.z) < s.hd + m) return false; if (tall && Math.abs(x - s.x - 6) < s.hw + 12 && z > s.z && z < 66) return false; }
  return roadGap(x, z) > 4.2 + m && riverGap(x, z) > RIVER_HALF + 1 + m * 0.5;
}

/* ── Painted ground ──────────────────────────────────────── */
/** Area the painted map covers: x0, z0, width, depth. */
export const MAP = [-196, -140, 408, 286] as const;
export function fieldColors(p: Palette, crop: Crop): { base: Color; row: Color; step: number } {
  switch (crop) {
    case "tobacco": return { base: blend(p.soil, p.crop, 0.45), row: blend(p.crop, p.cropLight, 0.25), step: 1.5 };
    case "maize": return { base: blend(p.crop, p.forest, 0.35), row: blend(p.cropLight, p.grassDry, 0.35), step: 1 };
    case "stubble": return { base: blend(p.grassDry, p.wall, 0.14), row: blend(p.grassDry, p.soil, 0.35), step: 2.2 };
    case "ploughed": return { base: blend(p.soil, p.grassDry, 0.12), row: blend(p.soil, "#1c130d", 0.35), step: 1.2 };
    case "young": return { base: blend(p.soil, p.grassDry, 0.25), row: blend(p.cropLight, p.grass, 0.2), step: 1.4 };
    case "pasture": return { base: blend(p.grass, p.cropLight, 0.4), row: blend(p.grass, p.grassDry, 0.5), step: 4 };
  }
}
/** Grass, fields, yards, banks and verges seen from above. */
export function paintGround(p: Palette, scale = 512 / MAP[2]) {
  const [x0, z0, w, d] = MAP, c = document.createElement("canvas"), r = rng(4); c.width = Math.round(w * scale); c.height = Math.round(d * scale);
  const g = c.getContext("2d")!; g.scale(scale, scale); g.translate(-x0, -z0); g.lineJoin = g.lineCap = "round";
  const css = (k: Color, a = 1) => { const [R, G, B] = [k.clone().convertLinearToSRGB()].flatMap((q) => [q.r * 255, q.g * 255, q.b * 255]); return `rgba(${R! | 0},${G! | 0},${B! | 0},${a})`; };
  const spot = (x: number, z: number, s: number, k: Color, a: number) => { const l = g.createRadialGradient(x, z, 0, x, z, s); l.addColorStop(0, css(k, a)); l.addColorStop(1, css(k, 0)); g.fillStyle = l; g.fillRect(x - s, z - s, s * 2, s * 2); };
  const grass = new Color(p.grass), dry = new Color(p.grassDry), lush = blend(p.grass, p.forest, 0.5), soil = new Color(p.soil), yard = new Color(p.yard);
  g.fillStyle = css(grass); g.fillRect(x0, z0, w, d);
  for (let i = 0; i < 130; i++) spot(x0 + r() * w, z0 + r() * d, 8 + r() * 24, r() > 0.5 ? dry : lush, 0.3 + r() * 0.3);
  // Hill tracks that join the outlying farms, and the greener hollows between them.
  const track = (pts: [number, number][]) => { for (const [lw, a] of [[3.4, 0.25], [1.9, 0.8]] as const) { g.strokeStyle = css(blend(p.soil, p.grassDry, 0.5), a); g.lineWidth = lw; g.beginPath(); pts.forEach(([x, z]) => g.lineTo(x, z)); g.stroke(); } g.strokeStyle = css(blend(p.grass, p.grassDry, 0.4), 0.6); g.lineWidth = 0.45; g.beginPath(); pts.forEach(([x, z]) => g.lineTo(x, z)); g.stroke(); };
  track([[-196, -58], [-150, -62], [-100, -61.5], [-60, -62], [-22, -61]]); track([[-2, -61.5], [50, -62], [100, -61.5], [150, -62], [212, -56]]); track([[-122, -64], [-123, -34], [-122, 10], [-121, 34]]); track([[98, -62], [95.5, -30], [93, -6], [93, 20]]); track([[40, -62], [39, -30], [39, 14]]); track([[-2, -62], [4, -96], [30, -132]]); track([[60, 62], [61, 30], [60, 12]]); track([[-48, 61], [-49, 22]]); track([[-150, 62], [-60, 61], [-24, 62]]); track([[-6, 62], [60, 61.5], [190, 62]]);
  for (let i = 0; i < 900; i++) spot(x0 + r() * w, z0 + r() * d, 0.8 + r() * 2.6, r() > 0.45 ? lush : r() > 0.5 ? dry : soil, 0.25 + r() * 0.3);
  const poly = (f: Field) => { g.beginPath(); f.pts.forEach(([x, z]) => g.lineTo(x, z)); g.closePath(); };
  for (const f of FIELDS) {
    const q = fieldColors(p, f.crop), fr = rng(f.seed), [a, b, cc, e] = f.pts, n = Math.round((f.along ? Math.hypot(b[0] - a[0], b[1] - a[1]) : Math.hypot(e[0] - a[0], e[1] - a[1])) / q.step);
    poly(f); g.strokeStyle = css(blend(p.grassDry, p.soil, 0.45), 0.55); g.lineWidth = 1.5; g.stroke(); g.fillStyle = css(q.base); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 5; i++) spot(a[0] + fr() * (b[0] - a[0]), a[1] + fr() * (e[1] - a[1]), 4 + fr() * 8, fr() > 0.5 ? q.row : soil, 0.28);
    g.lineCap = "butt";
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, m = (u: readonly [number, number], v: readonly [number, number]) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k] as const, [s, t] = f.along ? [m(a, b), m(e, cc)] : [m(a, e), m(b, cc)];
      g.strokeStyle = css(q.row, 0.55 + fr() * 0.35); g.lineWidth = q.step * (f.crop === "pasture" ? 0.4 : 0.55); g.beginPath(); g.moveTo(...s); g.lineTo(...t); g.stroke();
    }
    g.restore(); g.lineCap = "round";
  }
  // River banks: damp grass outside, mud by the water.
  const river = (lw: number, k: Color, a: number) => { g.strokeStyle = css(k, a); g.lineWidth = lw; g.beginPath(); for (let z = z0 - 4; z < z0 + d + 4; z += 2) g.lineTo(riverX(z), z); g.stroke(); };
  river(17, lush, 0.3); river(13.5, lush, 0.4); river(10, blend(p.soil, p.grassDry, 0.5), 0.75); river(7, blend(p.soil, p.forest, 0.45), 1);
  // Yards: compacted gravel with broken edges.
  for (const k of (["plant", "warehouse", "factory", "markets"] as const).filter(stopOn)) {
    const s = SITE[k];
    for (let i = 0; i < 90; i++) { const t = r() * 4, u = r() * 2 - 1, [ex, ez] = t < 1 ? [u, -1] : t < 2 ? [u, 1] : t < 3 ? [-1, u] : [1, u]; spot(s.x + ex * (s.hw - 0.6), s.z + ez * (s.hd - 0.6), 1.6 + r() * 2, r() > 0.35 ? yard : soil, 0.5); }
    g.fillStyle = css(yard); g.beginPath(); g.roundRect(s.x - s.hw + 0.6, s.z - s.hd + 0.6, s.hw * 2 - 1.2, s.hd * 2 - 1.2, 2); g.fill();
    for (let i = 0; i < 26; i++) spot(s.x + (r() * 2 - 1) * (s.hw - 4), s.z + (r() * 2 - 1) * (s.hd - 4), 2 + r() * 4, r() > 0.5 ? blend(p.yard, p.soil, 0.5) : blend(p.yard, p.wall, 0.6), 0.3);
  }
  // Farm lanes and yards: bare earth, worn unevenly.
  const f = SITE.farms, earth = blend(p.soil, p.grassDry, 0.42);
  for (let i = 0; i < 26; i++) spot(f.x - 28 + (i % 13) * 4.5, f.z + 14 + Math.floor(i / 13) * 8 + r() * 4, 7, earth, 0.28);
  const lane = (pts: [number, number][], lw: number) => { for (const [k, a] of [[1.5, 0.3], [1, 0.85]] as const) { g.strokeStyle = css(earth, a); g.lineWidth = lw * k; g.beginPath(); pts.forEach(([x, z]) => g.lineTo(f.x + x, f.z + z)); g.stroke(); } g.strokeStyle = css(blend(p.grass, p.grassDry, 0.5), 0.5); g.lineWidth = lw * 0.16; g.beginPath(); pts.forEach(([x, z]) => g.lineTo(f.x + x, f.z + z)); g.stroke(); };
  lane([[-28, 25], [-10, 26], [6, 25], [13, 18.5], [27, 12.5]], 2.6); lane([[-10.5, 26], [-10.5, -25]], 1.9); lane([[10.5, 22], [10.5, -25]], 1.9); lane([[1, 31], [1, 22]], 4);
  for (const [x, z, s] of [[-24, 17, 8], [-15, 16, 7], [1, 19, 10], [-4, -19, 8], [5, -20, 7], [17, 10, 8], [26, 6, 6]] as const) for (let i = 0; i < 5; i++) spot(f.x + x + (r() - 0.5) * s, f.z + z + (r() - 0.5) * s * 0.6, s * (0.55 + r() * 0.5), earth, 0.75);
  // Verges and the way into each yard.
  const verge = (lw: number, k: Color, a: number) => { g.strokeStyle = css(k, a); g.lineWidth = lw; g.beginPath(); ROAD_POINTS.forEach((q) => { if (Math.abs(q.x - riverX(q.z)) > 7) g.lineTo(q.x, q.z); else { g.stroke(); g.beginPath(); } }); g.stroke(); };
  verge(11, dry, 0.3); verge(8.5, blend(p.grassDry, p.soil, 0.3), 0.5); verge(6.6, blend(p.yard, p.soil, 0.4), 0.9);
  for (const k in SITE) { const s = SITE[k as keyof typeof SITE]; g.strokeStyle = css(k === "farms" ? earth : blend(p.yard, p.soil, 0.25), 0.9); g.lineWidth = 6.5; g.beginPath(); g.moveTo(s.x + (k === "farms" ? 1 : 0), s.z + s.hd - 1); g.lineTo(s.x + (k === "farms" ? 1 : 0), roadZ(s.x)); g.stroke(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}
