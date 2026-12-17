import { CatmullRomCurve3, Vector3 } from "three";
import { stopOn, type Stop } from "@/lib/features";
import type { View } from "@/scenes/shared/scene-canvas";

/** One unit is about a metre and a half. Sites sit on flat pads along one road, west to east. */
export const SITE: Record<Stop, { x: number; z: number; /** Flat pad, half width and half depth. */ hw: number; hd: number }> = {
  farms: { x: -86, z: 4, hw: 32, hd: 27 }, plant: { x: -30, z: -10, hw: 16, hd: 13 }, warehouse: { x: 16, z: 8, hw: 19, hd: 14 }, factory: { x: 66, z: -12, hw: 22, hd: 16 }, 
  // With the factory off, the markets move up into its place, so the road has no empty yard.
  markets: stopOn("factory") ? { x: 112, z: 8, hw: 15, hd: 12 } : { x: 66, z: -8, hw: 15, hd: 12 },
};
/** With the eastern stops off, the view moves in on the ones that are left. */
const WEST = !stopOn("factory") && !stopOn("markets"), NO_FACTORY = !stopOn("factory");
export const VALLEY: View = WEST ? { position: [-34, 62, 118], target: [-34, 0, -2] } : NO_FACTORY ? { position: [-9, 76, 149], target: [-10, 0, -4] } : { position: [14, 88, 176], target: [12, 0, -6] };
/** On portrait phones: looking down the valley from the farm end, so the stops stack up the screen. */
export const VALLEY_TALL: View = WEST ? { position: [-150, 100, 34], target: [-26, 0, 2] } : NO_FACTORY ? { position: [-160, 104, 50], target: [-12, 0, 0] } : { position: [-168, 92, 92], target: [6, 0, -2] };
/** Camera offsets from each site's origin. */
const OFFSET: Record<Stop, { position: [number, number, number]; target: [number, number, number] }> = {
  farms: { position: [20, 30, 52], target: [0, 0, 0] }, plant: { position: [13, 21, 29], target: [0, 1, 0] }, warehouse: { position: [15, 25, 34], target: [1, 0, 1] },
  factory: { position: [24, 26, 44], target: [0, 3, 0] }, markets: { position: [15, 18, 30], target: [0, 2, 0] },
};
export function stopView(s: Stop): View {
  const { x, z } = SITE[s], o = OFFSET[s];
  return { position: [x + o.position[0], o.position[1], z + o.position[2]], target: [x + o.target[0], o.target[1], z + o.target[2]] };
}
/** The haul road runs in front of every site. Trucks and the lit trail follow it. y is always 0.06 above the ground. */
export const ROAD = new CatmullRomCurve3([[-150, 40], [-112, 36], [-78, 35], [-50, 18], [-30, 8], [-12, 14], [2, 27], [20, 28], [40, 17], [54, 8], [74, 10], [92, 22], [112, 26], [140, 20], [170, 4]].map(([x, z]) => new Vector3(x, 0.06, z)), false, "catmullrom", 0.4);
/** Ground height. Flat across the working valley, rolling hills behind and at the edges. */
export function groundY(x: number, z: number): number {
  const back = Math.max(0, -z - 34) / 60, side = Math.max(0, Math.abs(x - 12) - 150) / 60, front = Math.max(0, z - 62) / 80;
  const rise = Math.min(1, back) ** 1.6 * 30 + Math.min(1.2, side) ** 1.5 * 14 + Math.min(1, front) ** 2 * -5;
  const roll = (Math.sin(x * 0.041 + 1.3) * Math.cos(z * 0.052) * 0.5 + Math.sin(x * 0.017 - z * 0.023) * 0.5 + 0.3) * Math.min(1, back * 1.5 + side) * 11;
  return rise + roll;
}
/** Where entering a stop ends: pushed right up to the site, because its interior opens over the last stretch. */
export function diveView(s: Stop): View {
  const v = stopView(s), near = (i: 0 | 1 | 2) => v.target[i] + (v.position[i] - v.target[i]) * 0.72;
  return { position: [near(0), near(1), near(2)], target: v.target };
}
