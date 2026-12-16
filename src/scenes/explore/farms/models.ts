import { BufferGeometry } from "three";
import { barn, bale, crate, gable, house, leafHeap, paints, worker, type BarnSkin } from "@/scenes/valley/land-farm";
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

/** The buying station all three clusters sell through, small: roof, scale, sorting table, bales. */
export function station(p: Palette): BufferGeometry {
  const m = new Mass(rng(9)), q = paints(p), w = 7, d = 4;
  m.box(q.stone, [w, 0.22, d], [0, 0.11, 0], { bevel: 0.05 });
  for (const x of [-3.2, 0, 3.2]) for (const z of [-1.7, 1.7]) m.box(q.wood, [0.2, 3.4, 0.2], [x, 1.8, z], { bevel: 0.03 });
  m.at([0, 3.55, 0], [-0.12, 0, 0], () => m.sheet(q.tin, w + 0.8, d + 1, [0, 0, 0]));
  m.box(q.steel, [1.6, 0.12, 1.5], [1.9, 0.28, 0.6], { bevel: 0.03 }); m.cyl(q.steel, 0.05, 0.06, 1.4, [2.9, 0.9, 0.2], undefined, 10); m.box(q.dark, [0.5, 0.34, 0.14], [2.9, 1.7, 0.2], { bevel: 0.04 }); m.box(q.lamp, [0.36, 0.16, 0.02], [2.9, 1.72, 0.28]);
  bale(m, q, [1.9, 0.62, 0.6], 0.05);
  m.box(q.wood, [2.6, 0.09, 1.1], [-1.6, 1, 0.6], { bevel: 0.02 }); for (const x of [-2.7, -0.5]) for (const z of [0.15, 1.05]) m.box(q.woodDark, [0.1, 0.8, 0.1], [x, 0.6, z]);
  leafHeap(m, q.leaf, [-2.2, 1.05, 0.6], [0.8, 0.24, 0.8], 16); leafHeap(m, q.leaf, [-1, 1.05, 0.6], [0.8, 0.24, 0.8], 16);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) bale(m, q, [-2.6 + i * 0.95, 0.5 + k * 0.54, -1.2], (i % 3) * 0.04);
  worker(m, q, [-1.6, 0.22, 1.5], Math.PI, paint("#4d6f8f"));
  return m.build();
}

/* ── A smallholding: one farmer's patch, curing shed and the grower at work. About 4 by 3.6 units. ── */
export const HOLDING = { scale: 0.115 } as const;
/** Plants on the two ridges, in holding units. */
export const HOLDING_PLANTS: V3[] = [0.6, 1.35].flatMap((z) => [-1.35, -0.45, 0.45, 1.35].map((x): V3 => [x, 0.2, z]));
export function holding(p: Palette): BufferGeometry {
  const m = new Mass(rng(31)), q = paints(p), soil = paint(blend(p.soil, p.grassDry, 0.12), { vary: 0.12 }), grass = paint(blend(p.grass, p.grassDry, 0.35), { vary: 0.1 });
  m.box(grass, [4, 0.2, 3.6], [0, 0.0, 0], { bevel: 0.08 });
  for (const z of [0.6, 1.35]) m.box(soil, [3.7, 0.2, 0.5], [0, 0.12, z], { bevel: 0.08 });
  // Curing shed: board walls, tin gable, a dark door and a flue.
  m.at([-0.9, 0, -0.85], undefined, () => {
    m.box(q.stone, [1.8, 0.12, 1.6], [0, 0.12, 0]);
    m.box(q.wood, [1.6, 1.3, 1.4], [0, 0.82, 0]); for (let i = 0; i < 5; i++) m.box(q.woodDark, [0.04, 1.3, 0.02], [-0.64 + i * 0.32, 0.82, 0.71]);
    m.box(q.dark, [0.42, 0.8, 0.04], [0.3, 0.58, 0.72]);
    gable(m, q, q.tin, 1.6, 1.4, 1.46, 0.55, 0.14);
    m.cyl(q.steel, 0.07, 0.07, 1.2, [0.62, 2, -0.4], undefined, 8);
  });
  crate(m, q, [0.5, 0.1, -1.1], 0.2, q.leaf);
  worker(m, q, [-0.1, 0.1, 1.0], 0.6, paint("#a8483a"), 0.4);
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

/* ── Where the leaf goes: a green-leaf crate, a processed-leaf carton, a blend drum ── */
export function lotCrate(p: Palette): BufferGeometry { const m = new Mass(rng(3)), q = paints(p); crate(m, q, [0, 0, 0], 0, q.leaf); return m.build(); }
export function carton(p: Palette): BufferGeometry {
  const m = new Mass(rng(4)), q = paints(p), board = paint(blend(p.cured, p.wall, 0.55), { vary: 0.04 }), tape = paint(blend(p.cured, p.wall, 0.25));
  m.box(board, [0.9, 0.7, 0.9], [0, 0.35, 0], { bevel: 0.03 }); m.box(tape, [0.92, 0.02, 0.14], [0, 0.705, 0]); m.box(tape, [0.14, 0.5, 0.92], [0, 0.45, 0]);
  m.box(q.wall, [0.3, 0.2, 0.01], [-0.22, 0.42, 0.455]);
  return m.build();
}
export function drum(p: Palette): BufferGeometry {
  const m = new Mass(rng(5)), q = paints(p), body = paint(p.accent, { metal: 0.3 });
  m.cyl(body, 0.42, 0.42, 1, [0, 0.5, 0], undefined, 24); for (const y of [0.04, 0.35, 0.65, 0.98]) m.cyl(q.steel, 0.44, 0.44, 0.05, [0, y, 0], undefined, 24);
  m.cyl(q.steel, 0.07, 0.07, 0.04, [0.2, 1.01, 0.1], undefined, 10);
  return m.build();
}
