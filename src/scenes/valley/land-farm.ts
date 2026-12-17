import { Color } from "three";
import { blend, paint, type Mass, type Paint, type V3 } from "./land-kit";
import type { Palette } from "./palette";

/** Paints shared by farm buildings, vehicles and roadside things. */
export function paints(p: Palette) {
  return {
    wood: paint(p.timber, { vary: 0.14 }), woodDark: paint(blend(p.timber, p.bark, 0.6), { vary: 0.14 }), bark: paint(p.bark, { vary: 0.12 }), wall: paint(p.wall, { vary: 0.03 }), lime: paint(blend(p.wall, p.grassDry, 0.16), { vary: 0.05 }),
    brick: paint(p.brick, { vary: 0.16 }), tin: paint(p.roof, { metal: 0.8, vary: 0.07 }), rust: paint(blend(p.roofRed, p.roof, 0.35), { metal: 0.35, vary: 0.1 }), tile: paint(p.roofRed, { vary: 0.1 }), stone: paint(p.concrete, { vary: 0.07 }),
    steel: paint(p.steel, { metal: 1 }), dark: paint(p.trim, { mul: 0.6 }), black: paint("#17181a"), rubber: paint("#1f2022", { vary: 0.03 }), glass: paint(blend(p.glass, p.trim, 0.45), { metal: 0.9, glow: 1 }), pane: paint(blend(p.glass, p.trim, 0.5), { metal: 1 }), lamp: paint(p.windowGlow, { glow: 1.6 }),
    soil: paint(p.soil, { vary: 0.1 }), jute: paint(blend(p.cured, p.wall, 0.42), { vary: 0.08 }), rope: paint(blend(p.bark, p.wall, 0.3)), leaf: paint(p.cured, { vary: 0.22 }), green: paint(p.crop, { vary: 0.2 }), red: paint(blend(p.roofRed, "#c0281c", 0.45), { metal: 0.25, vary: 0.02 }), cream: paint(p.truck, { metal: 0.2, vary: 0.02 }), blue: paint(blend(p.accent, p.trim, 0.45)),
  };
}
export type Paints = ReturnType<typeof paints>;

/** Pitched roof running along Z, with overhang, barge boards and a ridge cap. */
export function gable(m: Mass, q: Paints, skin: Paint, w: number, l: number, y: number, rise: number, over = 0.35) {
  const half = w / 2 + over, a = Math.atan2(rise, w / 2), s = half / Math.cos(a), drop = (over * rise) / (w / 2);
  for (const d of [-1, 1]) {
    m.at([d * half / 2, y + (rise - drop) / 2 + 0.04, 0], [0, 0, -d * a], () => m.sheet(skin, s, l + over * 2, [0, 0, 0]));
    for (const z of [-1, 1]) m.box(q.woodDark, [s, 0.2, 0.07], [d * half / 2, y + (rise - drop) / 2 - 0.04, z * (l / 2 + over)], { rot: [0, 0, -d * a] });
  }
  m.box(skin, [0.34, 0.1, l + over * 2 + 0.05], [0, y + rise + 0.1, 0], { bevel: 0.04 });
}
/** Upright boards filling a wall between two heights, or up to a gable when `rise` is given. Wall lies in XY. */
export function boards(m: Mass, skin: Paint, w: number, y0: number, h: number, rise = 0, x0 = -w / 2, span = w, t = 0.08) {
  const n = Math.max(1, Math.round(w / 0.36)), s = w / n;
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * s, top = h + rise * (1 - Math.abs(x) / (span / 2)); m.box(skin, [s - 0.03, top - y0, t], [x, (y0 + top) / 2, 0]); }
}
/** Brick wall as courses of toned blocks, so it has grain up close without a texture. */
export function bricks(m: Mass, skin: Paint, w: number, y0: number, h: number, rise = 0, x0 = -w / 2, span = w) {
  const row = 0.2, len = 0.52, total = h + rise;
  for (let y = y0, j = 0; y < total - 0.01; y += row, j++) {
    const top = Math.min(total, y + row), lim = y >= h ? (span / 2) * (1 - (y + row * 0.5 - h) / rise) : 1e9, a = Math.max(x0, -lim), b = Math.min(x0 + w, lim);
    for (let x = a - (j % 2) * len * 0.5; x < b; x += len) { const l = Math.max(a, x), r = Math.min(b, x + len - 0.025); if (r - l > 0.02) m.quad(skin, [l, y + 0.02, 0.05], [r, y + 0.02, 0.05], [r, top, 0.05], [l, top, 0.05]); }
  }
  // Mortar behind the blocks.
  const back: Paint = { ...skin, c: skin.c.clone().multiplyScalar(0.72), vary: 0 };
  m.box(back, [w, h - y0, 0.09], [x0 + w / 2, (h + y0) / 2, 0]);
  if (rise && w === span) m.tri(back, [-w / 2, h, 0.045], [w / 2, h, 0.045], [0, h + rise, 0.045]);
}
export function windowAt(m: Mass, q: Paints, x: number, y: number, z: number, w: number, h: number, turn = 0) {
  m.at([x, y, z], [0, turn, 0], () => {
    m.box(q.glass, [w, h, 0.05], [0, 0, 0]); m.box(q.wall, [w + 0.2, 0.1, 0.16], [0, h / 2 + 0.03, 0.02]); m.box(q.stone, [w + 0.26, 0.09, 0.22], [0, -h / 2 - 0.03, 0.05]);
    for (const s of [-1, 1]) m.box(q.wall, [0.08, h, 0.12], [s * w / 2, 0, 0.02]); m.box(q.wall, [0.05, h, 0.1], [0, 0, 0.02]); m.box(q.wall, [w, 0.05, 0.1], [0, 0, 0.02]);
  });
}
/** Family house: plastered walls, tiled roof, veranda and chimney. Front faces +z. */
export function house(m: Mass, q: Paints, at: V3, turn: number, skin: Paint, detail = true) {
  m.at(at, [0, turn, 0], () => {
    const w = 6.2, d = 4.4, h = 2.1;
    m.box(q.stone, [w + 0.3, 0.24, d + 0.3], [0, 0.12, 0], { bevel: 0.04 }); m.box(skin, [w, h, d], [0, h / 2 + 0.2, 0]);
    m.at([0, 0, 0], [0, Math.PI / 2, 0], () => { gable(m, q, q.tile, d, w, h + 0.2, 1.35, 0.4); for (const s of [-1, 1]) { const z = (s * w) / 2; if (s > 0) m.tri(skin, [-d / 2, h + 0.2, z], [d / 2, h + 0.2, z], [0, h + 1.5, z]); else m.tri(skin, [d / 2, h + 0.2, z], [-d / 2, h + 0.2, z], [0, h + 1.5, z]); } });
    m.box(q.brick, [0.5, 1.2, 0.5], [1.7, h + 1.55, -0.5], { bevel: 0.03 }); m.box(q.stone, [0.62, 0.1, 0.62], [1.7, h + 2.18, -0.5]);
    if (!detail) { m.box(q.glass, [0.8, 0.8, 0.06], [-1.9, 1.35, d / 2 + 0.02]); m.box(q.glass, [0.8, 0.8, 0.06], [1.9, 1.35, d / 2 + 0.02]); m.box(q.woodDark, [0.7, 1.5, 0.06], [0, 0.95, d / 2 + 0.02]); return; }
    for (const x of [-2.1, 1.1, 2.3]) windowAt(m, q, x, 1.4, d / 2 + 0.03, 0.75, 0.85); for (const s of [-1, 1]) windowAt(m, q, (s * w) / 2 + s * 0.03, 1.4, 0.2, 0.9, 0.85, (s * Math.PI) / 2);
    m.box(q.blue, [0.75, 1.5, 0.08], [-0.6, 0.98, d / 2 + 0.03], { bevel: 0.02 }); m.box(q.wall, [0.95, 0.1, 0.12], [-0.6, 1.78, d / 2 + 0.03]);
    // Veranda.
    m.box(q.stone, [w - 0.2, 0.16, 1.6], [0, 0.1, d / 2 + 0.9], { bevel: 0.03 });
    m.at([0, 2.05, d / 2 + 0.95], [0.16, 0, 0], () => m.sheet(q.tin, w + 0.2, 2, [0, 0, 0]));
    for (const x of [-2.85, -1, 1, 2.85]) m.box(q.wood, [0.13, 1.75, 0.13], [x, 1.05, d / 2 + 1.6]); m.box(q.wood, [w - 0.3, 0.12, 0.1], [0, 1.86, d / 2 + 1.6]);
    m.box(q.wood, [1.3, 0.08, 0.4], [1.8, 0.55, d / 2 + 0.5]); for (const x of [1.3, 2.3]) m.box(q.wood, [0.08, 0.4, 0.36], [x, 0.35, d / 2 + 0.5]);
    // Water tank at the side.
    m.cyl(q.blue, 0.55, 0.62, 1, [-w / 2 - 1.1, 1.5, -0.9], undefined, 14); m.cyl(q.blue, 0.2, 0.58, 0.16, [-w / 2 - 1.1, 2.06, -0.9], undefined, 14); for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]] as const) m.box(q.woodDark, [0.12, 1, 0.12], [-w / 2 - 1.1 + x, 0.5, -0.9 + z]);
  });
}

export const BARN = { w: 6.4, d: 5.2, h: 4.5, rise: 1.9 } as const;
export type BarnSkin = "brick" | "timber" | "lime";
const wallOf = (m: Mass, q: Paints, skin: BarnSkin) => (w: number, y0: number, h: number, rise = 0, x0 = -w / 2, span = w) => (skin === "timber" ? boards(m, q.wood, w, y0, h, rise, x0, span) : bricks(m, skin === "brick" ? q.brick : q.lime, w, y0, h, rise, x0, span));
/** Flue-curing barn. The front wall is separate, so it can be cut open. Front faces +z. */
export function barn(m: Mass, q: Paints, at: V3, skin: BarnSkin) {
  m.at(at, undefined, () => {
    const { w, d, h, rise } = BARN, wall = wallOf(m, q, skin);
    m.box(q.stone, [w + 0.4, 0.3, d + 0.4], [0, 0.12, 0], { bevel: 0.05 });
    m.at([0, 0, -d / 2], [0, Math.PI, 0], () => wall(w, 0.25, h, rise)); for (const s of [-1, 1]) m.at([(s * w) / 2, 0, 0], [0, (s * Math.PI) / 2, 0], () => { wall(d, 0.25, h); for (const x of [-1.5, 0, 1.5]) vent(m, q, x, 0.65, 0.1, 0.55, 0.32); });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(q.woodDark, [0.2, h, 0.2], [(x * w) / 2, h / 2 + 0.1, (z * d) / 2], { bevel: 0.03 });
    gable(m, q, skin === "lime" ? q.rust : q.tin, w, d, h, rise, 0.45);
    // Ridge ventilator with louvres.
    m.box(q.woodDark, [0.95, 0.5, d * 0.62], [0, h + rise + 0.25, 0]); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.box(q.steel, [0.05, 0.09, d * 0.6], [s * 0.5, h + rise + 0.12 + i * 0.15, 0], { rot: [0, 0, s * 0.6] });
    m.at([0, h + rise + 0.62, 0], undefined, () => { for (const s of [-1, 1]) m.box(q.tin, [0.78, 0.05, d * 0.7], [s * 0.32, 0.02, 0], { rot: [0, 0, -s * 0.42] }); });
    // Lean-to over the furnace, with its flue, firewood and fire door.
    const x = w / 2 + 1.35;
    m.at([x - 0.05, 2.5, -0.2], [0, 0, -0.24], () => m.sheet(q.rust, 3, d - 0.4, [0, 0, 0])); for (const z of [-2.2, 0, 1.9]) m.box(q.woodDark, [0.16, 2.1, 0.16], [x + 1.2, 1.1, z - 0.2]);
    m.box(q.brick, [1.2, 1.25, 1.7], [w / 2 + 0.65, 0.65, 0.2], { bevel: 0.04 }); m.box(q.dark, [0.5, 0.5, 0.08], [w / 2 + 0.65, 0.65, 1.08], { bevel: 0.02 }); m.box(q.lamp, [0.34, 0.1, 0.04], [w / 2 + 0.65, 0.5, 1.13]);
    m.cyl(q.steel, 0.17, 0.17, 5.6, [w / 2 + 0.62, 3.9, -0.9], undefined, 12); m.cyl(q.steel, 0.02, 0.32, 0.22, [w / 2 + 0.62, 6.95, -0.9], undefined, 12); m.box(q.steel, [0.6, 0.06, 0.06], [w / 2 + 0.3, 4.2, -0.9]);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - (r % 2); i++) m.cyl(i % 3 ? q.bark : q.woodDark, 0.11, 0.12, 1.1, [w / 2 + 1.5 + (i + (r % 2) * 0.5) * 0.23 - 0.2, 0.15 + r * 0.2, -1.6], [Math.PI / 2, 0, 0], 7);
  });
}
function vent(m: Mass, q: Paints, x: number, y: number, z: number, w: number, h: number) { m.box(q.black, [w, h, 0.04], [x, y, z]); m.box(q.woodDark, [w + 0.14, 0.07, 0.1], [x, y + h / 2, z]); m.box(q.woodDark, [w + 0.1, 0.05, 0.13], [x, y - 0.02, z + 0.03], { rot: [0.5, 0, 0] }); }
/** The front wall. Closed it has a door; open, only a stub remains so the tiers show. */
export function barnFront(m: Mass, q: Paints, at: V3, skin: BarnSkin, open: boolean) {
  const { w, d, h, rise } = BARN;
  m.at([at[0], at[1], at[2] + d / 2], undefined, () => {
    const wall = wallOf(m, q, skin);
    if (!open) wall(w, 0.25, h, rise);
    else { wall(1.3, 0.25, h, 0, -w / 2); m.box(q.woodDark, [0.12, h, 0.16], [-w / 2 + 1.34, h / 2, 0]); m.box(q.woodDark, [w, 0.2, 0.18], [0, h, 0]); m.box(q.woodDark, [0.14, rise, 0.14], [0, h + rise / 2, 0]); for (const s of [-1, 1]) m.bar(q.woodDark, [s * 1.6, h, 0], [0, h + rise * 0.75, 0], 0.06); return; }
    m.box(q.woodDark, [1.9, 2.9, 0.1], [0, 1.65, 0.1], { bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.box(q.wood, [0.33, 2.7, 0.06], [-0.7 + i * 0.35, 1.62, 0.17]); for (const y of [0.65, 1.6, 2.6]) m.box(q.woodDark, [1.75, 0.14, 0.05], [0, y, 0.22]); m.bar(q.woodDark, [-0.75, 0.7, 0.22], [0.75, 2.55, 0.22], 0.05, 4);
    m.box(q.steel, [0.06, 0.34, 0.08], [0.62, 1.5, 0.28]); m.box(q.steel, [0.36, 0.07, 0.04], [-0.65, 2.62, 0.25]); m.box(q.steel, [0.36, 0.07, 0.04], [-0.65, 0.66, 0.25]);
    for (const s of [-1, 1]) vent(m, q, s * 2.2, 0.7, 0.1, 0.8, 0.36); m.box(q.black, [0.8, 0.7, 0.05], [0, h + 0.65, 0.09]); for (let i = 0; i < 4; i++) m.box(q.steel, [0.82, 0.05, 0.14], [0, h + 0.4 + i * 0.17, 0.13], { rot: [0.6, 0, 0] });
  });
}
/** What is inside an open barn: tier poles, floor and flue pipes. Leaf hangs from these heights. */
export const TIERS = [1.75, 2.75, 3.75, 4.75] as const;
export function barnInside(m: Mass, q: Paints, at: V3) {
  const { w, d } = BARN;
  m.at(at, undefined, () => {
    m.box(q.soil, [w - 0.2, 0.06, d - 0.2], [0, 0.3, 0]);
    for (const y of TIERS) for (const x of [-2.6, -0.9, 0.9, 2.6]) { const k = y > 4.5 ? 0.6 : 1; m.box(q.woodDark, [0.12, 0.12, d - 0.25], [x * k, y + 0.07, 0]); }
    for (const x of [-0.9, 0.9]) m.box(q.woodDark, [0.14, 4.4, 0.14], [x, 2.4, -d / 2 + 0.3]);
    for (const x of [-1.6, 1.6]) m.cyl(q.steel, 0.2, 0.2, d - 1, [x, 0.6, 0], [Math.PI / 2, 0, 0], 12); m.cyl(q.steel, 0.2, 0.2, 3.5, [0, 0.6, -d / 2 + 0.6], [0, 0, Math.PI / 2], 12);
  });
}

/** Wheel on the X axis: tyre, dished rim, hub and nuts. */
function wheel(m: Mass, q: Paints, x: number, y: number, z: number, r: number, w: number, hub: Paint) {
  const flat: V3 = [0, 0, Math.PI / 2], out = Math.sign(x) || 1;
  m.cyl(q.rubber, r, r, w * 0.8, [x, y, z], flat, 18); m.cyl(q.black, r * 0.94, r * 0.94, w, [x, y, z], flat, 18); m.cyl(hub, r * 0.6, r * 0.6, w * 1.06, [x, y, z], flat, 14); m.cyl(q.dark, r * 0.46, r * 0.46, w * 1.12, [x, y, z], flat, 12); m.cyl(hub, r * 0.2, r * 0.24, w * 1.32, [x, y, z], flat, 8);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.cyl(q.steel, 0.018, 0.018, 0.03, [x + out * w * 0.57, y + Math.sin(a) * r * 0.34, z + Math.cos(a) * r * 0.34], flat, 5); }
}
/** Tractor pulling a slatted trailer. Faces +z; the trailer is behind. */
export function tractor(m: Mass, q: Paints, at: V3, turn: number, body: Paint, load: "green" | "bales" | "none") {
  m.at(at, [0, turn, 0], () => {
    for (const s of [-1, 1]) { wheel(m, q, s * 0.66, 0.62, -0.5, 0.62, 0.36, q.cream); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; m.box(q.rubber, [0.34, 0.07, 0.12], [s * 0.66, 0.62 + Math.sin(a) * 0.63, -0.5 + Math.cos(a) * 0.63], { rot: [-a, 0, 0] }); } wheel(m, q, s * 0.55, 0.36, 1.15, 0.36, 0.24, q.cream); m.box(body, [0.42, 0.07, 1.2], [s * 0.66, 1.3, -0.5], { bevel: 0.03 }); m.box(body, [0.42, 0.4, 0.07], [s * 0.66, 1.13, 0.08], { rot: [-0.3, 0, 0] }); }
    m.box(q.dark, [0.42, 0.42, 1.9], [0, 0.66, 0.4], { bevel: 0.05 }); m.box(body, [0.62, 0.52, 1.35], [0, 1.08, 0.85], { bevel: 0.1 }); m.box(q.black, [0.5, 0.42, 0.06], [0, 1.02, 1.54]); for (const s of [-1, 1]) m.cyl(q.lamp, 0.07, 0.07, 0.06, [s * 0.2, 1.2, 1.57], [Math.PI / 2, 0, 0], 8);
    for (const s of [-1, 1]) m.box(q.black, [0.02, 0.2, 0.7], [s * 0.315, 1.05, 0.95]); m.cyl(q.steel, 0.045, 0.045, 0.9, [0.2, 1.75, 0.75], undefined, 8);
    m.box(q.black, [0.46, 0.1, 0.42], [0, 1.22, -0.55], { bevel: 0.04 }); m.box(q.black, [0.46, 0.42, 0.1], [0, 1.45, -0.76], { bevel: 0.04 }); m.bar(q.dark, [0, 1.25, 0.2], [0, 1.6, -0.08], 0.025); m.cyl(q.black, 0.2, 0.2, 0.03, [0, 1.62, -0.1], [-0.7, 0, 0], 14);
    for (const s of [-1, 1]) for (const z of [-0.95, 0.15]) m.box(q.dark, [0.06, 1.2, 0.06], [s * 0.46, 1.85, z]); m.box(body, [1.15, 0.08, 1.4], [0, 2.48, -0.4], { bevel: 0.03 });
    m.bar(q.dark, [0, 0.55, -1], [0, 0.6, -1.9], 0.05);
    // Nose weights, grille bars, bonnet lines, air intake and exhaust cap.
    for (let i = -2; i <= 2; i++) { m.box(q.dark, [0.09, 0.24, 0.16], [i * 0.11, 0.66, 1.56], { bevel: 0.02 }); m.box(q.steel, [0.46, 0.015, 0.02], [0, 1.02 + i * 0.07, 1.575]); }
    m.box(q.cream, [0.06, 0.02, 1.2], [0, 1.345, 0.85]); m.cyl(q.black, 0.06, 0.05, 0.34, [-0.2, 1.5, 0.95], undefined, 10); m.cyl(q.black, 0.085, 0.085, 0.08, [-0.2, 1.7, 0.95], undefined, 10); m.cyl(q.dark, 0.07, 0.07, 0.4, [0.2, 1.55, 0.75], undefined, 10); m.box(q.dark, [0.1, 0.015, 0.1], [0.2, 2.22, 0.73], { rot: [0.5, 0, 0] });
    // Cab: windscreen, dash, levers, beacon and work lights.
    m.box(q.dark, [0.6, 0.3, 0.16], [0, 1.4, 0.17], { bevel: 0.04 }); m.box(q.pane, [0.84, 0.5, 0.02], [0, 2.12, 0.16]); for (const x of [0.28, 0.35]) m.bar(q.steel, [x, 1.15, -0.2], [x, 1.46, -0.16], 0.012, 5); m.cyl(q.lamp, 0.06, 0.07, 0.12, [-0.4, 2.58, -0.85], undefined, 10);
    for (const s of [-1, 1]) {
      m.box(q.lamp, [0.14, 0.09, 0.04], [s * 0.42, 2.4, 0.32]); m.box(q.red, [0.12, 0.08, 0.04], [s * 0.66, 1.2, -1.12]); m.box(q.lamp, [0.07, 0.06, 0.05], [s * 0.82, 1.36, 0.05]);
      for (const y of [0.4, 0.62, 0.84]) m.box(q.steel, [0.2, 0.03, 0.2], [s * 0.42, y, 0.3 - y * 0.12]); m.bar(q.dark, [s * 0.44, 1.75, 0.18], [s * 0.72, 1.85, 0.28], 0.014, 5); m.box(q.black, [0.16, 0.24, 0.04], [s * 0.76, 1.9, 0.29], { bevel: 0.015 });
      m.bar(q.steel, [s * 0.28, 0.6, -0.9], [s * 0.2, 0.5, -1.55], 0.03); m.box(q.dark, [0.28, 0.05, 0.42], [s * 0.55, 0.78, 1.15], { bevel: 0.02 }); m.box(q.cream, [0.015, 0.05, 0.9], [s * 0.317, 1.24, 0.85]);
    }
    trailer(m, q, [0, 0, -3.5], load);
  });
}
function trailer(m: Mass, q: Paints, at: V3, load: "green" | "bales" | "none") {
  m.at(at, undefined, () => {
    for (const s of [-1, 1]) { wheel(m, q, s * 0.78, 0.42, -0.5, 0.42, 0.26, q.red); wheel(m, q, s * 0.78, 0.42, 0.5, 0.42, 0.26, q.red); } m.box(q.dark, [0.9, 0.12, 3], [0, 0.6, 0]); m.bar(q.dark, [-0.35, 0.6, 1.5], [0, 0.6, 2], 0.04); m.bar(q.dark, [0.35, 0.6, 1.5], [0, 0.6, 2], 0.04);
    for (let i = 0; i < 6; i++) m.box(q.wood, [0.3, 0.07, 3.2], [-0.78 + i * 0.312, 0.75, 0]);
    for (const s of [-1, 1]) { for (const y of [0.95, 1.2, 1.45]) m.box(q.wood, [0.05, 0.17, 3.2], [s * 0.94, y, 0]); for (const z of [-1.5, -0.5, 0.5, 1.5]) m.box(q.woodDark, [0.07, 0.9, 0.09], [s * 0.99, 1.12, z]); for (const y of [0.95, 1.2, 1.45]) m.box(q.wood, [1.85, 0.17, 0.05], [0, y, s * 1.6]); }
    // Springs, corner latches, ladder bars, reflectors and tail lights.
    for (const s of [-1, 1]) { m.box(q.steel, [0.06, 0.05, 1.5], [s * 0.5, 0.5, 0]); for (const z of [-1.6, 1.6]) m.box(q.steel, [0.06, 0.12, 0.08], [s * 0.96, 1.42, z]); for (const z of [-1.1, 0, 1.1]) m.box(q.lamp, [0.02, 0.06, 0.1], [s * 0.95, 0.7, z]); m.box(q.red, [0.2, 0.1, 0.04], [s * 0.72, 0.64, -1.63]); m.box(q.black, [0.28, 0.3, 0.03], [s * 0.78, 0.45, -1.05]); }
    m.box(q.cream, [0.34, 0.1, 0.02], [0, 0.64, -1.63]); m.cyl(q.steel, 0.03, 0.03, 0.5, [0.22, 0.4, 1.75], undefined, 8);
    if (load === "green") leafHeap(m, q.green, [0, 1.15, 0], [1.75, 0.65, 3], 90); if (load === "bales") for (const x of [-0.44, 0.44]) for (const z of [-1.05, 0, 1.05]) for (const y of [0, 1]) bale(m, q, [x, 1.05 + y * 0.56, z], 0);
  });
}
/** Loose leaf: many thin curled flakes over a mound. */
export function leafHeap(m: Mass, skin: Paint, at: V3, size: V3, n: number) {
  m.ball({ ...skin, c: skin.c.clone().multiplyScalar(0.7) }, [size[0] / 2, size[1], size[2] / 2], at, 10);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n), x = Math.cos(a) * d, z = Math.sin(a) * d, y = Math.sqrt(Math.max(0, 1 - d * d));
    m.box(skin, [0.24, 0.02, 0.42], [at[0] + x * size[0] * 0.5, at[1] + y * size[1] + 0.02, at[2] + z * size[2] * 0.5], { rot: [z * 0.9, a * 3, -x * 0.9] });
  }
}
/** Pressed leaf in a jute wrap with cord, the size a grower sells. */
export function bale(m: Mass, q: Paints, at: V3, turn: number) {
  m.at(at, [0, turn, 0], () => { m.box(q.jute, [0.82, 0.52, 0.98], [0, 0, 0], { bevel: 0.09 }); m.box(q.leaf, [0.6, 0.34, 1.02], [0, 0, 0]); for (const z of [-0.26, 0.26]) m.box(q.rope, [0.85, 0.55, 0.035], [0, 0, z]); });
}
export function crate(m: Mass, q: Paints, at: V3, turn: number, leaf: Paint | null) {
  m.at(at, [0, turn, 0], () => { for (const s of [-1, 1]) for (const y of [0.1, 0.27, 0.44]) { m.box(q.wood, [0.9, 0.13, 0.04], [0, y, s * 0.33]); m.box(q.wood, [0.04, 0.13, 0.66], [s * 0.45, y, 0]); } m.box(q.woodDark, [0.88, 0.04, 0.64], [0, 0.05, 0]); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(q.woodDark, [0.07, 0.52, 0.07], [x * 0.41, 0.26, z * 0.29]); if (leaf) for (let i = 0; i < 9; i++) m.box(leaf, [0.3, 0.03, 0.46], [-0.26 + (i % 3) * 0.26, 0.45 + (i % 4) * 0.03, -0.12 + Math.floor(i / 3) * 0.12], { rot: [0.2 - (i % 3) * 0.2, i, 0.15] }); });
}
/** A person at work, standing or leaning forward. About 1.15 units tall. */
export function worker(m: Mass, q: Paints, at: V3, turn: number, shirt: Paint, lean = 0.12) {
  const skin = paint("#8d5b3f"), hat = paint("#c9a868");
  m.at(at, [0, turn, 0], () => {
    for (const s of [-1, 1]) { m.box(q.blue, [0.13, 0.52, 0.15], [s * 0.08, 0.28, s * 0.04], { bevel: 0.04 }); m.box(q.black, [0.12, 0.07, 0.22], [s * 0.08, 0.035, s * 0.04 + 0.03], { bevel: 0.02 }); }
    m.at([0, 0.52, 0], [lean, 0, 0], () => { m.box(shirt, [0.34, 0.4, 0.2], [0, 0.2, 0], { bevel: 0.07 }); for (const s of [-1, 1]) { m.bar(shirt, [s * 0.18, 0.36, 0], [s * 0.21, 0.16, 0.12], 0.05); m.bar(skin, [s * 0.21, 0.16, 0.12], [s * 0.13, 0.12, 0.34], 0.037); } m.ball(skin, [0.1, 0.12, 0.11], [0, 0.53, 0.02], 8); m.cyl(hat, 0.23, 0.24, 0.02, [0, 0.6, 0.02], undefined, 14); m.cyl(hat, 0.09, 0.12, 0.1, [0, 0.65, 0.02], undefined, 10); });
  });
}

/** Open-sided buying station: tin roof on timber posts, floor scale, sorting table and stacked bales. */
export const STATION: V3 = [1, 0, 19];
export function station(m: Mass, q: Paints, at: V3) {
  m.at(at, undefined, () => {
    const w = 11, d = 6;
    m.box(q.stone, [w, 0.22, d], [0, 0.11, 0], { bevel: 0.05 });
    const y = (z: number) => 3.75 + z * 0.2;
    for (const x of [-5.1, -1.7, 1.7, 5.1]) { for (const z of [-2.6, 2.6]) { m.box(q.wood, [0.2, y(z) - 0.2, 0.2], [x, (y(z) + 0.2) / 2, z], { bevel: 0.03 }); m.box(q.stone, [0.36, 0.3, 0.36], [x, 0.32, z], { bevel: 0.04 }); m.bar(q.woodDark, [x, y(z) - 0.9, z], [x, y(z * 0.65) - 0.15, z * 0.65], 0.05, 4); } m.box(q.woodDark, [0.12, 0.2, d + 0.7], [x, 3.65, 0], { rot: [-0.197, 0, 0] }); }
    for (const z of [-2.6, 0, 2.6]) m.box(q.woodDark, [w + 0.4, 0.14, 0.12], [0, y(z) - 0.02, z]);
    m.at([0, 3.9, 0], [-0.197, 0, 0], () => m.sheet(q.tin, w + 1, d + 1.2, [0, 0, 0]));
    m.at([0, 0, -2.6], undefined, () => boards(m, q.wood, w - 0.2, 0.25, 1.5));
    // Floor scale with ramp, column and readout.
    m.box(q.steel, [2.1, 0.12, 1.9], [2.9, 0.28, 1.5], { bevel: 0.03 }); for (let i = 0; i < 7; i++) m.box(q.dark, [0.03, 0.02, 1.7], [2.05 + i * 0.28, 0.345, 1.5]); m.box(q.dark, [2, 0.05, 0.6], [2.9, 0.22, 2.72], { rot: [0.22, 0, 0] });
    m.cyl(q.steel, 0.05, 0.06, 1.5, [4.15, 1, 1], undefined, 10); m.box(q.dark, [0.55, 0.36, 0.14], [4.15, 1.85, 1], { bevel: 0.04, rot: [-0.25, 0, 0] }); m.box(q.lamp, [0.4, 0.18, 0.02], [4.15, 1.87, 1.09], { rot: [-0.25, 0, 0] });
    for (const [x, z, h] of [[2.5, 1.5, 0], [3.35, 1.45, 0], [2.95, 1.5, 1]] as const) bale(m, q, [x, 0.62 + h * 0.54, z], 0.04);
    // Sorting table, lit by three hanging lamps.
    m.box(q.wood, [4, 0.09, 1.25], [-2.6, 1, 1.1], { bevel: 0.02 }); for (const x of [-4.4, -2.6, -0.8]) for (const z of [0.6, 1.6]) m.box(q.woodDark, [0.1, 0.8, 0.1], [x, 0.6, z]); m.box(q.woodDark, [3.8, 0.07, 0.07], [-2.6, 0.5, 1.1]);
    for (const [x, c] of [[-4, q.leaf], [-3.05, { ...q.leaf, c: q.leaf.c.clone().lerp(new Color("#d9a441"), 0.45) }], [-2.1, { ...q.leaf, c: q.leaf.c.clone().multiplyScalar(0.62) }], [-1.1, q.leaf]] as const) leafHeap(m, c, [x, 1.05, 1.1], [0.75, 0.24, 0.85], 22);
    for (const x of [-4, -2.6, -1.2]) { m.box(q.black, [0.02, 1.1, 0.02], [x, 3.15, 1.1]); m.cyl(q.dark, 0.06, 0.24, 0.16, [x, 2.6, 1.1], undefined, 12); m.cyl(q.lamp, 0.17, 0.17, 0.02, [x, 2.51, 1.1], undefined, 10); }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < (i === 4 ? 1 : 3 - j); k++) bale(m, q, [-4.5 + i * 0.95, 0.5 + k * 0.54, -1.9 + j * 1.05], ((i * 7 + k * 3) % 5) * 0.02);
    for (const [x, t] of [[1.2, 0.1], [2.2, -0.06], [4.3, 0.2]] as const) { crate(m, q, [x, 0.22, -1.7], t, q.leaf); if (x < 4) crate(m, q, [x, 0.75, -1.7], -t, q.leaf); }
    worker(m, q, [-3.4, 0.22, 2.1], Math.PI, paint("#a8483a")); worker(m, q, [-1.6, 0.22, 2.1], Math.PI, paint("#d8d2c2")); worker(m, q, [-2.5, 0.22, 0.1], 0, paint("#4d6f8f")); worker(m, q, [4.6, 0.22, 1.8], -2, paint("#c9a23f"), 0);
  });
}
/** Flatbed truck, about ten metres long, facing +z. */
export function truck(m: Mass, q: Paints, loaded: boolean, body: Paint = q.cream) {
  const load = (at: V3) => { m.box(q.jute, [0.82, 0.5, 0.98], at, { bevel: 0.07 }); m.box(q.leaf, [0.84, 0.3, 0.7], at); for (const z of [-0.26, 0.26]) m.box(q.rope, [0.845, 0.52, 0.03], [at[0], at[1], at[2] + z]); };
  // Chassis, axles and wheels: twins at the back.
  for (const s of [-1, 1]) {
    wheel(m, q, s * 0.7, 0.36, 2.25, 0.36, 0.26, q.steel);
    for (const z of [-1.35, -2.2]) { wheel(m, q, s * 0.74, 0.36, z, 0.36, 0.21, q.steel); m.cyl(q.rubber, 0.35, 0.35, 0.2, [s * 0.5, 0.36, z], [0, 0, Math.PI / 2], 14); }
    m.box(q.dark, [0.12, 0.2, 5.6], [s * 0.35, 0.62, -0.3]); for (let i = 0; i < 5; i++) { const a = 0.3 + (i / 4) * 2.54; m.box(q.dark, [0.3, 0.04, 0.25], [s * 0.7, 0.36 + Math.sin(a) * 0.44, 2.25 + Math.cos(a) * 0.44], { rot: [Math.PI / 2 - a, 0, 0] }); }
    m.box(q.black, [0.4, 0.4, 0.03], [s * 0.64, 0.42, -2.68]); m.box(q.cream, [0.3, 0.05, 0.02], [s * 0.64, 0.3, -2.7]);
    for (const y of [0.42, 0.58]) m.box(q.steel, [0.03, 0.06, 1], [s * 0.86, y, -0.45]);
  }
  for (const z of [2.25, -1.35, -2.2]) m.cyl(q.dark, 0.07, 0.07, 1.2, [0, 0.36, z], [0, 0, Math.PI / 2], 8);
  m.cyl(q.steel, 0.22, 0.22, 0.9, [0.62, 0.5, 0.6], [Math.PI / 2, 0, 0], 16); for (const z of [0.32, 0.88]) m.cyl(q.dark, 0.23, 0.23, 0.05, [0.62, 0.5, z], [Math.PI / 2, 0, 0], 16); m.box(q.dark, [0.4, 0.36, 0.8], [-0.62, 0.5, 0.6], { bevel: 0.03 }); m.box(q.steel, [0.02, 0.05, 0.16], [-0.83, 0.56, 0.6]);
  // Cab: body, roof, glass, grille, bumper, plate and visor.
  m.box(body, [1.64, 1.25, 1.65], [0, 1.28, 2.25], { bevel: 0.1 }); m.box(body, [1.5, 0.3, 1.2], [0, 2, 2.05], { bevel: 0.12 }); m.box(q.black, [1.5, 0.6, 0.04], [0, 1.58, 3.07], { rot: [-0.05, 0, 0] }); m.box(q.pane, [1.42, 0.52, 0.05], [0, 1.58, 3.08], { rot: [-0.05, 0, 0] });
  m.box(q.black, [0.96, 0.32, 0.05], [0, 1.05, 3.09]); for (let i = 0; i < 4; i++) m.box(q.steel, [0.92, 0.025, 0.03], [0, 0.94 + i * 0.075, 3.125]); m.cyl(q.steel, 0.07, 0.07, 0.03, [0, 1.05, 3.14], [Math.PI / 2, 0, 0], 12);
  m.box(q.dark, [1.72, 0.26, 0.2], [0, 0.56, 3.08], { bevel: 0.05 }); m.box(q.cream, [0.36, 0.1, 0.02], [0, 0.56, 3.19]); m.box(q.pane, [1.5, 0.03, 0.24], [0, 1.94, 3.12], { rot: [0.35, 0, 0] });
  for (const x of [-0.55, -0.18, 0.18, 0.55]) m.box(q.lamp, [0.11, 0.05, 0.07], [x, 2.17, 2.5]);
  for (const s of [-1, 1]) {
    m.box(q.black, [0.32, 0.2, 0.06], [s * 0.62, 0.84, 3.08], { bevel: 0.02 }); m.box(q.lamp, [0.2, 0.13, 0.04], [s * 0.6, 0.84, 3.12]); m.box(q.red, [0.06, 0.13, 0.04], [s * 0.74, 0.84, 3.11]); m.box(q.black, [0.02, 0.44, 0.02], [s * 0.3, 1.5, 3.12], { rot: [-0.05, 0, s * 0.5] });
    m.box(q.black, [0.02, 0.54, 0.84], [s * 0.82, 1.55, 2.4]); m.box(q.pane, [0.03, 0.46, 0.75], [s * 0.83, 1.55, 2.4]); for (const z of [1.85, 2.9]) m.box(q.black, [0.012, 1.05, 0.014], [s * 0.822, 1.3, z]); m.box(q.steel, [0.03, 0.035, 0.15], [s * 0.835, 1.18, 2]);
    for (const y of [1.44, 1.78]) m.box(q.black, [0.2, 0.025, 0.03], [s * 0.9, y, 2.8]); m.box(q.black, [0.16, 0.34, 0.09], [s * 1, 1.62, 2.8], { bevel: 0.03 }); m.box(q.steel, [0.12, 0.28, 0.012], [s * 1, 1.62, 2.75]);
    for (const y of [0.36, 0.56]) m.box(q.steel, [0.12, 0.03, 0.28], [s * 0.76, y, 1.62]);
  }
  m.cyl(q.steel, 0.05, 0.05, 1.75, [0.7, 1.6, 1.34], undefined, 10); m.cyl(q.dark, 0.075, 0.075, 0.75, [0.7, 1.4, 1.34], undefined, 10);
  // Timber bed with headboard, stakes, rope hooks and the rear light bar.
  m.box(q.dark, [1.8, 0.1, 4.52], [0, 0.74, -0.95]); for (let i = 0; i < 6; i++) m.box(q.wood, [0.28, 0.07, 4.5], [-0.735 + i * 0.294, 0.83, -0.95]);
  for (let i = 0; i < 5; i++) m.box(q.wood, [1.7, 0.17, 0.06], [0, 0.97 + i * 0.2, 1.2]); for (const x of [-0.82, 0, 0.82]) m.box(q.dark, [0.07, 1.15, 0.07], [x, 1.35, 1.25]);
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { m.box(q.dark, [0.05, 0.6, 0.07], [s * 0.9, 1.12, 0.9 - i * 0.98]); m.box(q.steel, [0.05, 0.07, 0.04], [s * 0.92, 0.72, 0.45 - i * 0.85]); m.box(q.lamp, [0.02, 0.05, 0.12], [s * 0.91, 0.74, 0.9 - i * 0.98]); } m.box(q.black, [0.42, 0.14, 0.05], [s * 0.62, 0.6, -3.18]); m.box(q.red, [0.18, 0.1, 0.03], [s * 0.7, 0.6, -3.215]); m.box(q.lamp, [0.1, 0.1, 0.03], [s * 0.52, 0.6, -3.215]); }
  m.box(q.dark, [1.6, 0.12, 0.08], [0, 0.44, -3.14], { bevel: 0.02 }); m.box(q.cream, [0.34, 0.1, 0.02], [0, 0.6, -3.2]);
  if (!loaded) { for (const s of [-1, 1]) for (const y of [1, 1.25]) m.box(q.wood, [0.04, 0.16, 4.4], [s * 0.86, y, -0.95]); for (const y of [1, 1.25]) m.box(q.wood, [1.72, 0.16, 0.04], [0, y, -3.14]); return; }
  for (let y = 0; y < 3; y++) for (let i = 0; i < 4; i++) for (const x of [-0.42, 0.42]) if (y < 2 || (i > 0 && i < 4)) load([x, 1.14 + y * 0.53, 0.64 - i * 1.06 - (y === 2 ? 0.1 : 0)]);
  for (const z of [-0.2, -1.15, -2.2]) { m.box(q.rope, [1.76, 0.03, 0.06], [0, 2.49, z]); for (const s of [-1, 1]) m.box(q.rope, [0.03, 1.7, 0.06], [s * 0.88, 1.65, z]); }
}
