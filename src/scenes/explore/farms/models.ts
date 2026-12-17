import { BufferGeometry } from "three";
import { barn, bale, boards, crate, gable, house, leafHeap, paints, station as buyingStation, worker, type BarnSkin } from "@/scenes/valley/land-farm";
import { Mass, blend, paint, rng, type V3 } from "@/scenes/valley/land-kit";
import type { Palette } from "@/scenes/valley/palette";

/*
 * Models for the farms explorer, built with the valley's own painter so they match it: one geometry, one draw call each.
 * All are drawn in valley units (about 1.5 m) around their origin, ground at y = 0, front +z, and scaled down on the podium.
 */

/* ── A cluster: its field of ridges, curing barn, farmhouse, crates and a worker ── */
export const YARD = { w: 16, d: 13.4, scale: 0.15 } as const;
/** Ridge rows across the field, where the plants stand. */
export const YARD_ROWS = Array.from({ length: 11 }, (_, i) => -7.4 + (i + 0.5) * 1.32);
export const YARD_FIELD = { z0: 0.7, z1: 6, step: 0.75 } as const;
export function yard(p: Palette, skin: BarnSkin, seed: number): BufferGeometry {
  const m = new Mass(rng(seed)), q = paints(p), soil = paint(blend(p.soil, p.grassDry, 0.12), { vary: 0.12 }), grass = paint(blend(p.grass, p.grassDry, 0.35), { vary: 0.1 });
  m.box(grass, [YARD.w, 0.3, YARD.d], [0, -0.1, 0], { bevel: 0.12 });
  m.box(soil, [YARD.w - 0.6, 0.06, YARD_FIELD.z1 - YARD_FIELD.z0 + 0.9], [0, 0.07, (YARD_FIELD.z0 + YARD_FIELD.z1) / 2]);
  for (const x of YARD_ROWS) m.box(soil, [0.55, 0.22, YARD_FIELD.z1 - YARD_FIELD.z0 + 0.6], [x, 0.14, (YARD_FIELD.z0 + YARD_FIELD.z1) / 2], { bevel: 0.09 });
  barn(m, q, [-4.4, 0, -3.4], skin);
  house(m, q, [5, 0, -3.9], 0, skin === "timber" ? q.lime : q.wall);
  for (const [x, z, t, h] of [[-6.6, 0.1, 0.1, 0], [-6.6, 0.1, -0.12, 0.54], [-5.5, 0.4, -0.2, 0], [2.4, -0.6, 0.3, 0]] as const) crate(m, q, [x, h, z], t, h ? q.leaf : q.green);
  for (const [x, z] of [[-3.3, 0.2], [-2.4, 0.3]] as const) bale(m, q, [x, 0.3, z], 0.1);
  worker(m, q, [1.2, 0, 2.6], 2.4, paint("#b9833f"), 0.35);
  // Post and wire along the front, the way the valley fences its fields.
  for (let i = 0; i <= 8; i++) m.box(q.wood, [0.13, 0.9, 0.13], [-7.6 + i * 1.9, 0.45, YARD.d / 2 - 0.25]);
  for (const y of [0.4, 0.75]) m.bar(q.steel, [-7.6, y, YARD.d / 2 - 0.25], [7.6, y, YARD.d / 2 - 0.25], 0.02, 3);
  return m.build();
}

/** The buying station all three clusters sell through: the valley's own, with its scale, sorting table and stacked bales. About 12 by 7 units. */
export function station(p: Palette): BufferGeometry { const m = new Mass(rng(9)); buyingStation(m, paints(p), [0, 0, 0]); return m.build(); }
/* ── A smallholding: one farmer's patch, curing shed with leaf hung to dry, and the grower at work. About 4 by 3.6 units. ── */
export const HOLDING = { w: 4, d: 3.6, scale: 0.135 } as const;
/** Plants on the two ridges, in holding units. */
export const HOLDING_PLANTS: V3[] = [0.55, 1.3].flatMap((z) => [-1.5, -0.75, 0, 0.75, 1.5].map((x): V3 => [x, 0.2, z]));
/** Where the farmer's bales stand, two wide, in holding units. */
export const HOLDING_BALES: V3[] = Array.from({ length: 8 }, (_, i): V3 => [0.8 + (i % 2) * 0.72, 0.37 + Math.floor(i / 4) * 0.44, -1.2 + (Math.floor(i / 2) % 2) * 0.86]);
export function holdingBale(p: Palette): BufferGeometry { const m = new Mass(rng(8)); bale(m, paints(p), [0, 0, 0], 0); return m.build(); }
export function holding(p: Palette): BufferGeometry {
  const m = new Mass(rng(31)), q = paints(p), soil = paint(blend(p.soil, p.grassDry, 0.12), { vary: 0.12 }), yardSoil = paint(blend(p.soil, p.grassDry, 0.45), { vary: 0.1 });
  m.box(yardSoil, [HOLDING.w, 0.2, HOLDING.d], [0, 0, 0], { bevel: 0.08 });
  for (const z of [0.55, 1.3]) m.box(soil, [3.8, 0.2, 0.5], [0, 0.12, z], { bevel: 0.08 });
  // Curing shed: board walls, tin roof with a ridge vent, and an open front where the leaf hangs on its poles.
  m.at([-0.8, 0, -0.95], undefined, () => {
    m.box(q.stone, [2.1, 0.14, 1.5], [0, 0.12, 0], { bevel: 0.03 });
    m.at([0, 0, -0.66], undefined, () => boards(m, q.wood, 1.9, 0.18, 1.4));
    for (const x of [-0.92, 0.92]) m.at([x, 0, 0], [0, Math.PI / 2, 0], () => boards(m, q.wood, 1.34, 0.18, 1.4));
    for (const x of [-0.92, 0, 0.92]) m.box(q.woodDark, [0.09, 1.45, 0.09], [x, 0.9, 0.66], { bevel: 0.01 });
    m.box(q.dark, [1.78, 1.3, 0.03], [0, 0.86, -0.6]);
    for (const y of [0.98, 1.42]) { m.bar(q.woodDark, [-0.9, y, 0.5], [0.9, y, 0.5], 0.025, 5); for (let i = 0; i < 9; i++) m.box(q.leaf, [0.15, 0.36, 0.05], [-0.76 + i * 0.19, y - 0.19, 0.5], { rot: [0, (i % 3) * 0.4 - 0.4, (i % 2) * 0.1 - 0.05] }); }
    gable(m, q, q.tin, 1.9, 1.5, 1.58, 0.6, 0.16);
    m.box(q.rust, [0.3, 0.16, 0.7], [0, 2.28, 0], { bevel: 0.03 });
    m.cyl(q.steel, 0.07, 0.07, 1.3, [-0.72, 2, -0.4], undefined, 8); m.cyl(q.steel, 0.12, 0.05, 0.09, [-0.72, 2.68, -0.4], undefined, 8);
  });
  // Firewood for the flue, a water barrel and the pallet the bales wait on.
  for (let i = 0; i < 6; i++) m.cyl(q.bark, 0.07, 0.07, 0.5, [-1.86 + (i % 2) * 0.14 + (i > 3 ? 0.07 : 0), 0.17 + Math.floor(i / 2) * 0.12, -0.5], [Math.PI / 2, 0, 0], 7);
  m.cyl(q.blue, 0.15, 0.15, 0.42, [0.42, 0.31, -0.35], undefined, 12);
  for (let i = 0; i < 4; i++) m.box(q.wood, [1.6, 0.05, 0.3], [1.16, 0.13, -1.36 + i * 0.4]);
  worker(m, q, [-0.38, 0.1, 0.94], 0.6, paint("#b4532f"), 0.4);
  // Low post and rail fence round the patch.
  for (const x of [-1.95, -0.65, 0.65, 1.95]) m.box(q.woodDark, [0.07, 0.5, 0.07], [x, 0.3, 1.74]);
  m.bar(q.wood, [-1.95, 0.42, 1.74], [1.95, 0.42, 1.74], 0.022, 4);
  return m.build();
}

/* ── A bale card: the grower's bales on a pallet, as sold at the station ── */
export const STACK = { scale: 0.34, layer: 0.54, base: 0.25 } as const;
export const stackLayers = (n: number) => Math.ceil(n / 4);
export function baleStack(p: Palette, n: number, seed: number): BufferGeometry {
  const m = new Mass(rng(seed)), q = paints(p);
  for (const x of [-0.8, 0, 0.8]) m.box(q.woodDark, [0.2, 0.14, 2.2], [x, 0.07, 0]);
  for (let i = 0; i < 7; i++) m.box(q.wood, [2, 0.06, 0.26], [0, 0.17, -0.96 + i * 0.32]);
  for (let k = 0; k < n; k++) {
    const s = k % 4, layer = Math.floor(k / 4);
    bale(m, q, [(s % 2 ? 0.44 : -0.44), STACK.base + 0.26 + layer * STACK.layer, Math.floor(s / 2) ? 0.51 : -0.51], (((k * 37) % 7) - 3) * 0.02);
  }
  return m.build();
}

/* ── Where the leaf goes: one small model per step of its journey, each about 5 units wide on a round base ── */
export const STEP_SCALE = 0.2;
const wallBoard = (p: Palette) => paint(blend(p.cured, p.wall, 0.55), { vary: 0.05 });
function cartonAt(m: Mass, p: Palette, at: V3) {
  const tape = paint(blend(p.cured, p.wall, 0.25));
  m.box(wallBoard(p), [0.86, 0.66, 0.86], [at[0], at[1] + 0.33, at[2]], { bevel: 0.03 }); m.box(tape, [0.88, 0.02, 0.14], [at[0], at[1] + 0.665, at[2]]); m.box(tape, [0.14, 0.4, 0.88], [at[0], at[1] + 0.44, at[2]]);
}
/** Green leaf waiting in open crates at the receiving store. */
export function greenLot(p: Palette): BufferGeometry {
  const m = new Mass(rng(3)), q = paints(p);
  for (let i = 0; i < 3; i++) for (let k = 0; k < (i === 1 ? 3 : 2); k++) crate(m, q, [-1.05 + i * 1.05, k * 0.53, -0.5], (i - 1) * 0.06, k === (i === 1 ? 2 : 1) ? q.leaf : null);
  crate(m, q, [-0.6, 0, 0.6], 0.2, q.leaf); crate(m, q, [0.65, 0, 0.55], -0.15, q.leaf);
  worker(m, q, [1.65, 0, 0.5], -1.2, paint("#4d6f8f"), 0.1);
  return m.build();
}
/** Threshing plant, small: hall with a sawtooth of roof lights, a dust cyclone and a duct, and a packed case at the door. */
export function mill(p: Palette): BufferGeometry {
  const m = new Mass(rng(6)), q = paints(p);
  m.box(q.stone, [4.2, 0.14, 2.9], [0, 0.07, 0], { bevel: 0.04 });
  m.box(q.wall, [2.9, 1.5, 2], [-0.4, 0.89, -0.2], { bevel: 0.03 }); m.box(q.brick, [2.94, 0.34, 2.04], [-0.4, 0.3, -0.2]);
  gable(m, q, q.tin, 2.9, 2, 1.62, 0.55, 0.14);
  m.box(q.dark, [0.8, 0.95, 0.06], [-0.9, 0.62, 0.81]); for (let i = 0; i < 5; i++) m.box(q.steel, [0.76, 0.02, 0.02], [-0.9, 0.28 + i * 0.18, 0.85]);
  for (const x of [0, 0.55]) m.box(q.lamp, [0.36, 0.3, 0.04], [x, 1.1, 0.81]);
  // Cyclone on legs, fed from the roof.
  for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) m.box(q.dark, [0.05, 1, 0.05], [1.65 + x, 0.6, -0.2 + z]);
  m.cyl(q.steel, 0.38, 0.38, 0.8, [1.65, 1.8, -0.2], undefined, 18); m.cyl(q.steel, 0.38, 0.09, 0.6, [1.65, 1.1, -0.2], undefined, 18); m.cyl(q.dark, 0.16, 0.16, 0.2, [1.65, 2.28, -0.2], undefined, 12);
  m.bar(q.steel, [0.3, 2, -0.2], [1.4, 2.05, -0.2], 0.1, 10);
  cartonAt(m, p, [0.5, 0.14, 1.05]);
  return m.build();
}
/** Ageing store: a bay of racking with packed cases, two levels high. */
export function ageingBay(p: Palette): BufferGeometry {
  const m = new Mass(rng(4)), q = paints(p), frame = paint(blend(p.accent, p.trim, 0.25), { metal: 0.3 }), beam = paint("#d9772b", { metal: 0.2 });
  for (const x of [-1.6, 0, 1.6]) for (const z of [-0.5, 0.5]) m.box(frame, [0.1, 2.5, 0.1], [x, 1.25, z]);
  for (const x of [-1.6, 0, 1.6]) for (const y of [0.5, 1.3, 2.1]) m.bar(frame, [x, y - 0.35, -0.5], [x, y + 0.3, 0.5], 0.03, 4);
  for (const y of [0.14, 1.28]) for (const z of [-0.5, 0.5]) m.box(beam, [3.3, 0.12, 0.07], [0, y, z]);
  for (const y of [0.2, 1.34]) for (const x of [-1.16, -0.4, 0.4, 1.16]) if (!(y > 1 && x > 1)) m.at([x, y, 0], undefined, () => { m.box(q.wood, [0.72, 0.08, 0.9], [0, 0.04, 0]); m.box(wallBoard(p), [0.66, 0.72, 0.82], [0, 0.44, 0], { bevel: 0.03 }); m.box(q.wall, [0.24, 0.16, 0.01], [0.12, 0.5, 0.415]); });
  worker(m, q, [0.9, 0, 1.3], 2.6, paint("#d8862b"), 0.05);
  return m.build();
}
/** Blending: drums of mixed leaf. */
export function blendDrums(p: Palette): BufferGeometry {
  const m = new Mass(rng(5)), q = paints(p), body = paint(p.accent, { metal: 0.3 });
  for (const [x, z, y] of [[-0.95, -0.3, 0], [0.05, -0.45, 0], [1.02, -0.25, 0], [-0.45, 0.6, 0], [0.55, 0.6, 0], [-0.45, -0.38, 1.02]] as const) {
    m.cyl(body, 0.44, 0.44, 1, [x, y + 0.5, z], undefined, 24); for (const h of [0.04, 0.35, 0.65, 0.98]) m.cyl(q.steel, 0.46, 0.46, 0.05, [x, y + h, z], undefined, 24);
    if (y || z > 0.5) leafHeap(m, q.leaf, [x, y + 1, z], [0.7, 0.16, 0.7], 10);
  }
  return m.build();
}
/** The round base each step stands on. */
export function stepBase(p: Palette): BufferGeometry { const m = new Mass(rng(2)), q = paints(p); m.cyl(q.stone, 2.75, 2.85, 0.16, [0, 0.02, 0], undefined, 48); return m.build(); }
