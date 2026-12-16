import type { LotAgeing } from "@/lib/contracts";

/** Floor plan and stacking, in the warehouse site's own coordinates. One case stands for about 200 kg of current stock. */
export const CASE = { w: 0.62, h: 0.5, d: 0.6 } as const;
export const RACK = { wide: 3, deep: 2, levels: 4, bayW: 2.16, levelH: 0.74, depth: 1.42, pitch: 2.95 } as const;
export const KG_PER_CASE = 200;
export interface Hall { name: string; x: number; z: number; w: number; d: number; bays: number; aisles: number }
/** The shell. Front wall at z1, dock doors in it. */
export const SHELL = { x0: -14.5, x1: 14.5, z0: -13.2, z1: 8.4, eave: 4.9, ridge: 7 } as const;
export const DOCKS = [-11, -6] as const;
export const HALLS: Hall[] = [
  { name: "Warehouse A", x: -2.9, z: -6.7, w: 22.6, d: 12.6, bays: 10, aisles: 4 },
  { name: "Warehouse B", x: 6, z: 4.6, w: 16.2, d: 7.4, bays: 7, aisles: 2 },
  { name: "Receiving store", x: -8.4, z: 4.6, w: 11, d: 7.4, bays: 0, aisles: 0 },
];
/** Aisle 1 is nearest the viewer. */
export const rackZ = (h: Hall, aisle: number) => h.z + h.d / 2 - 1.75 - (aisle - 1) * RACK.pitch;

export interface PlacedLot { id: string; shape: "case" | "bale"; cases: [number, number, number][]; centre: [number, number, number]; size: [number, number, number] }

/** Stable positions: lots seen once keep their place when a filter removes others. */
const known = new Map<string, LotAgeing>();
export function placeLots(lots: LotAgeing[]): Map<string, PlacedLot> {
  for (const l of lots) known.set(l.id, l);
  const out = new Map<string, PlacedLot>();
  const inStock = [...known.values()].filter((l) => l.currentKg > 0);
  const put = (l: LotAgeing, shape: PlacedLot["shape"], cases: [number, number, number][]) => {
    const lo = [0, 1, 2].map((k) => Math.min(...cases.map((c) => c[k]!))), hi = [0, 1, 2].map((k) => Math.max(...cases.map((c) => c[k]!)));
    out.set(l.id, { id: l.id, shape, cases, centre: [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2], size: [hi[0]! - lo[0]! + CASE.w + 0.1, hi[1]! - lo[1]! + CASE.h + 0.1, hi[2]! - lo[2]! + CASE.d + 0.1] });
  };
  for (const h of HALLS.filter((x) => x.bays)) for (let aisle = 1; aisle <= h.aisles; aisle++) {
    let bay = 0;
    for (const l of inStock.filter((x) => x.warehouse === h.name && x.aisle === aisle).sort((a, b) => a.bay - b.bay || a.id.localeCompare(b.id))) {
      const n = Math.max(1, Math.round(l.currentKg / KG_PER_CASE));
      const bays = Math.ceil(n / (RACK.wide * RACK.deep * RACK.levels));
      const z0 = rackZ(h, aisle), left = h.x - (h.bays * RACK.bayW) / 2;
      const cases: [number, number, number][] = [];
      // Fill level by level across the lot's bays, so a part-full lot reads as a lower stack.
      for (let i = 0; i < n; i++) {
        const perLevel = bays * RACK.wide * RACK.deep, level = Math.floor(i / perLevel), k = i % perLevel;
        const deep = k % RACK.deep, across = Math.floor(k / RACK.deep), b = Math.floor(across / RACK.wide), c = across % RACK.wide;
        cases.push([left + (bay + b + 0.5) * RACK.bayW + (c - 1) * (CASE.w + 0.04), 0.24 + level * RACK.levelH + CASE.h / 2, z0 + (deep ? -0.33 : 0.33)]);
      }
      put(l, "case", cases);
      bay += bays;
    }
  }
  const r = HALLS[2]!;
  inStock.filter((l) => l.warehouse === r.name).sort((a, b) => a.id.localeCompare(b.id)).forEach((l, i) => {
    const n = Math.max(1, Math.round(l.currentKg / KG_PER_CASE)), cx = r.x + (i % 2 ? 2.45 : -2.45), cz = r.z + (Math.floor(i / 2) % 2 ? -1.95 : 1.15);
    // Five by four to a layer, on pallets.
    put(l, "bale", Array.from({ length: n }, (_, k) => {
      const layer = Math.floor(k / 20), c = k % 5, d = Math.floor((k % 20) / 5);
      return [cx + (c - 2) * 0.64, 0.24 + layer * 0.43 + 0.22, cz + (d - 1.5) * 0.6] as [number, number, number];
    }));
  });
  return out;
}
