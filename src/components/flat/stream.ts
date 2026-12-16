import type { JourneyStage } from "@/lib/contracts";
import { STOPS, type Stop } from "@/lib/places";

export type Pt = readonly [number, number];
export interface Layout { w: number; h: number; at: Record<Stop, Pt>; /** Where the stream starts, in front of the barns. */ start: Pt; /** Which way each loss falls. */ drop: Record<Stop, Pt>; bends: [Pt, Pt, Pt, Pt]; tags: Record<Stop, Pt> }
/** Two drawings of the same valley. The one that comes out larger in the free area is used. */
export const WIDE: Layout = {
  w: 1330, h: 720, start: [112, 552], at: { farms: [180, 450], plant: [428, 255], warehouse: [676, 500], factory: [930, 258], markets: [1165, 480] },
  bends: [[330, 428], [560, 385], [822, 400], [1030, 392]], drop: { farms: [-10, 120], plant: [0, 130], warehouse: [0, 115], factory: [0, 130], markets: [0, 0] }, tags: { farms: [-10, -108], plant: [10, -92], warehouse: [10, -96], factory: [-10, -118], markets: [20, -124] },
};
export const TALL: Layout = {
  w: 620, h: 990, start: [110, 305], at: { farms: [178, 210], plant: [435, 370], warehouse: [180, 540], factory: [435, 705], markets: [190, 885] },
  bends: [[310, 302], [310, 468], [310, 632], [300, 805]], drop: { farms: [-60, 95], plant: [40, 112], warehouse: [-50, 108], factory: [50, 118], markets: [0, 0] }, tags: WIDE.tags,
};
const WIDTH = 58;

/** Leaf left of every 100 kg bought, after each stop. The factory covers blending and making. */
export function leafLeft(stages: JourneyStage[] | null): Record<Stop, number> | null {
  const of = (n: JourneyStage["name"]) => stages?.find((s) => s.name === n)?.remainingPer100;
  const farms = of("Buying"), plant = of("Threshing"), warehouse = of("Storage"), factory = of("Manufacturing");
  return farms === undefined || plant === undefined || warehouse === undefined || factory === undefined ? null : { farms, plant, warehouse, factory, markets: factory };
}
export interface Stream { ribbon: string; edge: string; spine: string; /** Spine as far as each stop. */ upTo: Record<Stop, string>; mids: { at: Pt; after: Stop }[]; drops: { stop: Stop; d: string; width: number; end: Pt; pct: number }[] }

/** A smooth band through every stop whose width is the share of leaf left. */
export function buildStream(l: Layout, left: Record<Stop, number> | null): Stream {
  const knots: Pt[] = [l.start, ...STOPS.flatMap((s, i) => (i === 0 ? [[l.at.farms[0] + 70, l.at.farms[1] + 85] as const, l.bends[0]] : i < 4 ? [[l.at[s][0], l.at[s][1] + 12] as const, l.bends[i as 1 | 2 | 3]] : [[l.at.markets[0] - 86, l.at.markets[1] + 14] as const]))];
  const get = (i: number) => knots[Math.max(0, Math.min(knots.length - 1, i))]!, STEP = 18, mid: Pt[] = [];
  for (let i = 0; i < knots.length - 1; i++) for (let k = 0; k < STEP; k++) {
    const t = k / STEP, [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)], f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
    mid.push([f(0), f(1)]);
  }
  mid.push(get(knots.length - 1));
  // Knot index of each stop along the spine.
  const knot: Record<Stop, number> = { farms: 1, plant: 3, warehouse: 5, factory: 7, markets: 9 }, rest = left ?? { farms: 100, plant: 100, warehouse: 100, factory: 100, markets: 100 };
  const widthAt = (i: number) => { let w = 100; for (const s of STOPS) { const at = knot[s] * STEP, t = Math.max(0, Math.min(1, (i - at + 7) / 14)); w += (rest[s] - w) * t * t * (3 - 2 * t); } return (w / 100) * WIDTH; };
  const top: string[] = [], low: string[] = [];
  mid.forEach(([x, y], i) => {
    const a = mid[Math.max(0, i - 1)]!, b = mid[Math.min(mid.length - 1, i + 1)]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, w = widthAt(i) / 2;
    top.push(`${(x - nx * w).toFixed(1)} ${(y - ny * w).toFixed(1)}`); low.push(`${(x + nx * w).toFixed(1)} ${(y + ny * w).toFixed(1)}`);
  });
  const path = (n: number) => `M${mid.slice(0, n + 1).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  let before = 100;
  const drops = STOPS.slice(0, 4).map((stop) => {
    const now = rest[stop], lost = before - now, [x, y] = l.at[stop], [dx, dy] = l.drop[stop], from = stop === "farms" ? 60 : 20;
    const out = { stop, width: (lost / 100) * WIDTH, pct: (lost / before) * 100, end: [x + dx, y + dy] as const, d: `M${x + dx * 0.4} ${y + from}C${x + dx * 0.4} ${y + dy * 0.7} ${x + dx} ${y + dy * 0.6} ${x + dx} ${y + dy}` };
    before = now;
    return out;
  });
  return { ribbon: `M${top.join("L")}L${low.reverse().join("L")}Z`, edge: `M${top.join("L")}`, spine: path(mid.length - 1), upTo: Object.fromEntries(STOPS.map((s) => [s, path(knot[s] * STEP)])) as Record<Stop, string>, mids: ([0, -8, 8, 0] as const).map((k, i) => ({ at: mid[(i * 2 + 2) * STEP + k]!, after: STOPS[i]! })), drops };
}
