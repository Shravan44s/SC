import type { V3 } from "../kit";
import type { Aisle } from "./aisles";

/** One case is a tonne of current stock here: the store's real 200 kg cases would make the bigger lots unreadable stacks. */
export const KG_CASE = 1000;
export const CASE = { w: 0.42, h: 0.34, d: 0.4 } as const;
export const GAP = 0.03;
/** Height of the pallet each rack level stands on (the valley pallet model). */
export const PALLET = 0.106;
/** One rack level: pallet, a layer of cases, and clearance under the next beam. */
export const LEVEL = PALLET + CASE.h + 0.1;
export const STACK_D = 2 * (CASE.d + GAP) + 0.04;

export interface Stack { n: number; cols: number; levels: number; cases: V3[]; pallets: V3[]; w: number; h: number; d: number }
/** A lot as one rack bay: a pallet per column on each level, cases two deep, at most four levels. Bigger lots read wider and taller. */
export function stackOf(kg: number): Stack {
  const n = Math.max(1, Math.round(kg / KG_CASE)), cols = Math.ceil(n / 8), per = cols * 2, levels = Math.ceil(n / per), cases: V3[] = [], pallets: V3[] = [];
  const x = (c: number) => (c - (cols - 1) / 2) * (CASE.w + GAP);
  for (let i = 0; i < n; i++) {
    const level = Math.floor(i / per), k = i % per, c = Math.floor(k / 2), d = k % 2;
    cases.push([x(c), level * LEVEL + PALLET + CASE.h / 2, (d - 0.5) * (CASE.d + GAP)]);
  }
  for (let l = 0; l < levels; l++) for (let c = 0; c < cols; c++) if (l * per + c * 2 < n) pallets.push([x(c), l * LEVEL, 0]);
  return { n, cols, levels, cases, pallets, w: cols * (CASE.w + GAP) + 0.12, h: levels * LEVEL, d: STACK_D };
}

/** Lot centres along a rack row, the row centred on x = 0. */
export function rowOf(stacks: Stack[], gap: number) {
  const width = stacks.reduce((a, s) => a + s.w, 0) + gap * Math.max(0, stacks.length - 1);
  let x = -width / 2;
  return { width, xs: stacks.map((s) => { const c = x + s.w / 2; x += s.w + gap; return c; }) };
}

export const ROW_SCALE = 0.5;
const PITCH = 1.3;
/**
 * The overview: one rack row per aisle, a column per store. The store with most aisles takes the left column, the rest
 * share the right one. Returns each row's slot and a floor sign per store.
 */
export function yardOf(aisles: Aisle[]) {
  const stores = new Map<string, Aisle[]>();
  for (const a of aisles) stores.set(a.warehouse, [...(stores.get(a.warehouse) ?? []), a]);
  const groups = [...stores.values()].sort((a, b) => b.length - a.length);
  const columns = groups.length > 1 ? [{ x: -2.5, groups: groups.slice(0, 1) }, { x: 2.3, groups: groups.slice(1) }] : [{ x: 0, groups }];
  const slots = new Map<string, V3>(), signs: { text: string; pos: V3 }[] = [];
  for (const col of columns) {
    const rows = col.groups.reduce((a, g) => a + g.length, 0), depth = (rows - 1) * PITCH + (col.groups.length - 1) * 0.7;
    let z = -depth / 2;
    for (const g of col.groups) {
      for (const a of g) { slots.set(a.id, [col.x, 0, z]); z += PITCH; }
      signs.push({ text: g[0]!.warehouse, pos: [col.x, 0.01, z - PITCH + 0.62] });
      z += 0.7;
    }
  }
  return { slots, signs };
}
