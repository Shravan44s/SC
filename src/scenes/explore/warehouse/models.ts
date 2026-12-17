import type { Mason } from "@/scenes/valley/build-mason";
import { forklift, pallet, worker } from "@/scenes/valley/build-props";
import { CASE, GAP, LEVEL, STACK_D } from "./layout";

/**
 * Models in the valley's own look (one shared surface shader), so the explorer reads as the same warehouse up close.
 * Every draw is a module-level function: useBuilt keeps the geometry against the function.
 */
const { w, h, d } = CASE, T = 0.014;

/** A closed case, with a hand slot in each end. Carton finish is white so the instance colour tints it kraft. */
export const caseBody = (k: Mason) => {
  k.box("blank", [w, h, d], [0, 0, 0], 0.012);
  for (const s of [-1, 1]) k.box("dark", [0.003, 0.028, 0.1], [s * (w / 2 + 0.0005), -0.03, 0], 0);
};
/** Status band around the case, tinted per instance. */
export const caseBand = (k: Mason) => { k.box("tint", [w + 0.012, 0.085, d + 0.012], [0, 0.07, 0], 0); };
export const caseStraps = (k: Mason) => { for (const s of [-1, 1]) k.box("dark", [0.022, h + 0.008, d + 0.01], [s * w * 0.3, 0, 0], 0); };
/** One pallet under one column of cases. */
export const palletShape = (k: Mason) => { pallet(k, 0, 0, 0, w + GAP, STACK_D - 0.04); };

/** The open case's board: floor, four double-thickness walls, corner posts and hand slots. Tinted kraft per instance, so nothing else goes in here. */
export const caseOpen = (k: Mason) => {
  k.box("board", [w, T, d], [0, -h / 2 + T / 2, 0], 0).box("board", [w, h, T], [0, 0, d / 2 - T / 2], 0.003).box("board", [w, h, T], [0, 0, -d / 2 + T / 2], 0.003)
    .box("board", [T, h, d], [w / 2 - T / 2, 0, 0], 0.003).box("board", [T, h, d], [-w / 2 + T / 2, 0, 0], 0.003);
  // Angle board on the four corners, and the glued side seam.
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("board", [0.036, h - 0.012, 0.004], [x * (w / 2 - 0.016), 0, z * (d / 2 + 0.002)], 0).box("board", [0.004, h - 0.012, 0.036], [x * (w / 2 + 0.002), 0, z * (d / 2 - 0.016)], 0);
  k.box("board", [0.003, h, 0.05], [-w / 2 - 0.0015, 0, -d / 2 + 0.07], 0);
};
/** The status band as a frame around the walls, so it never covers the leaf. */
export const caseBandOpen = (k: Mason) => {
  for (const s of [-1, 1]) k.box("tint", [w + 0.014, BAND, 0.004], [0, BAND_Y, s * (d / 2 + 0.006)], 0).box("tint", [0.004, BAND, d + 0.014], [s * (w / 2 + 0.006), BAND_Y, 0], 0);
};
/** Where the case label sits on the front, clear of the straps and the band. */
export const TAG = { w: 0.208, h: 0.15, x: 0, y: -0.072, z: d / 2 + 0.005 } as const;
const BAND = 0.05, BAND_Y = 0.112;
/** Everything in and on the open case that keeps its own colour: cured strips, the folded liner, cut straps with buckles, hand slots and the label. */
export const caseInside = (k: Mason) => {
  const fill = h * 0.82, top = -h / 2 + T + fill, r = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  k.box("leafDeep", [w - 2 * T - 0.004, fill, d - 2 * T - 0.004], [0, -h / 2 + T + fill / 2, 0], 0.01);
  // Threshed strips in a loose mound. The scatter is fixed, so the same case always shows the same leaf.
  const mats = ["leafGold", "leaf", "leafRust", "leafGold", "leaf", "leafDeep"] as const;
  for (let i = 0; i < 150; i++) {
    const x = (r(i + 1) - 0.5) * (w - 0.12), z = (r(i + 301) - 0.5) * (d - 0.12), mound = 0.042 * (1 - (x / (w / 2)) ** 2) * (1 - (z / (d / 2)) ** 2);
    const len = 0.045 + r(i + 601) * 0.06;
    k.scrap(mats[i % mats.length]!, len, len * (0.38 + r(i + 901) * 0.3), [x, top + 0.003 + mound * (0.35 + 0.65 * (i / 150)), z], [(r(i + 77) - 0.5) * 0.7, r(i + 411) * 6.28, (r(i + 733) - 0.5) * 0.7], 0.05 + r(i + 55) * 0.16, (r(i + 91) - 0.4) * 0.3, i);
    // A few pieces keep their vein.
    if (i % 9 === 0) k.box("stem", [len * 0.9, 0.0025, 0.003], [x, top + 0.011 + mound, z], 0, [0, r(i + 411) * 6.28, 0]);
  }
  // Liner folded over the rim.
  for (const s of [-1, 1]) k.box("liner", [w - 0.05, 0.05, 0.002], [0, h / 2 - 0.022, s * (d / 2 - T - 0.002)], 0, [s * -0.05, 0, 0]).box("liner", [0.002, 0.05, d - 0.05], [s * (w / 2 - T - 0.002), h / 2 - 0.022, 0], 0, [0, 0, s * 0.05])
    .box("liner", [w - 0.04, 0.003, T + 0.006], [0, h / 2 + 0.002, s * (d / 2 - T / 2)], 0).box("liner", [T + 0.006, 0.003, d - 0.04], [s * (w / 2 - T / 2), h / 2 + 0.002, 0], 0)
    .box("dark", [0.003, 0.03, 0.1], [s * (w / 2 + 0.001), -0.04, 0], 0);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) k.box("dark", [0.02, h - 0.03, 0.003], [x * w * 0.32, -0.012, z * (d / 2 + 0.0095)], 0);
    k.box("steel", [0.03, 0.026, 0.006], [x * w * 0.32, 0.03, d / 2 + 0.011], 0.002).box("dark", [0.02, 0.003, d], [x * w * 0.32, -h / 2 - 0.001, 0], 0);
  }
  // Label plate with a printed code. The words are drawn over it by the scene.
  k.box("white", [TAG.w, TAG.h, 0.002], [TAG.x, TAG.y, TAG.z - 0.002], 0);
  for (let i = 0, x = -TAG.w / 2 + 0.014; x < TAG.w / 2 - 0.016; i++) { const b = 0.0012 + r(i + 17) * 0.003; k.box("dark", [b, 0.022, 0.001], [x + b / 2, TAG.y - TAG.h / 2 + 0.018, TAG.z - 0.0006], 0); x += b + 0.0016 + r(i + 43) * 0.003; }
};
/** Lid, drawn from its hinge on the back top edge, with a shallow lip on the three free sides. */
export const caseLid = (k: Mason) => {
  k.box("board", [w + 0.016, T, d + 0.016], [0, T / 2, d / 2], 0.004).box("board", [w + 0.016, 0.045, 0.006], [0, -0.016, d + 0.011], 0);
  for (const s of [-1, 1]) k.box("board", [0.006, 0.045, d + 0.01], [s * (w / 2 + 0.011), -0.016, d / 2 + 0.004], 0).box("dark", [0.02, 0.003, d + 0.018], [s * w * 0.32, T + 0.001, d / 2], 0);
  k.box("board", [0.06, 0.002, d + 0.012], [0, T + 0.001, d / 2], 0);
};
/** Low inspection stand the open case rests on. Its top is at 0.11. */
export const stand = (k: Mason) => {
  k.box("machine", [1.62, 0.05, 1.56], [0, 0.085, 0], 0.015).box("rubber", [1.46, 0.006, 1.4], [0, 0.108, 0], 0).box("trim", [1.5, 0.05, 1.44], [0, 0.04, 0], 0.01);
  for (const s of [-1, 1]) k.box("hazard", [1.6, 0.034, 0.004], [0, 0.085, s * 0.782], 0).box("hazard", [0.004, 0.034, 1.54], [s * 0.812, 0.085, 0], 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl("rubber", 0.07, 0.08, 0.03, [x * 0.66, 0.015, z * 0.63], undefined, 12);
};
/** Moisture probe standing in the leaf, with its lead running to the moisture tube. In scene units around the podium. */
export const probe = (k: Mason) => {
  k.cyl("steel", 0.012, 0.006, 0.42, [-0.3, 1.12, 1.62], undefined, 10).cyl("dark", 0.034, 0.03, 0.17, [-0.3, 1.4, 1.62], undefined, 14).cyl("yellow", 0.037, 0.037, 0.03, [-0.3, 1.34, 1.62], undefined, 14).box("screen", [0.03, 0.06, 0.004], [-0.3, 1.41, 1.653], 0);
  k.pipe("rubber", 0.013, [[-0.3, 1.48, 1.62], [-0.36, 1.55, 1.64], [-0.55, 1.47, 1.68], [-0.82, 1.14, 1.75], [-0.93, 0.6, 1.8], [-0.96, 0.05, 1.8], [-1.4, 0.016, 1.72], [-2.1, 0.016, 1.66], [-2.6, 0.016, 1.6], [-2.75, 0.03, 1.48]], 8);
};

/** Pallet racking for one lot: four uprights, a beam pair under every level above the floor, decking and side bracing. */
const bays = new Map<string, (k: Mason) => void>();
export function bayShape(cols: number, levels: number) {
  const key = `${cols}x${levels}`;
  let draw = bays.get(key);
  if (!draw) {
    const W = cols * (w + GAP) + 0.14, D = STACK_D + 0.04, H = levels * LEVEL + 0.06;
    draw = (k: Mason) => {
      for (const x of [-W / 2, W / 2]) {
        for (const z of [-D / 2, D / 2]) k.box("rackBlue", [0.05, H, 0.05], [x, H / 2, z], 0).box("yellow", [0.1, 0.02, 0.1], [x, 0.01, z], 0).box("yellow", [0.07, 0.22, 0.07], [x, 0.13, z], 0);
        for (let i = 0; i < Math.max(2, levels * 2); i++) k.box("rackBlue", [0.022, 0.022, D * 1.12], [x, 0.22 + i * (H - 0.3) / Math.max(2, levels * 2), 0], 0, [i % 2 ? 0.5 : -0.5, 0, 0]);
      }
      // Punched uprights, floor bolts and a guard on the aisle side.
      for (const x of [-W / 2, W / 2]) {
        for (const z of [-D / 2, D / 2]) { for (let y = 0.3; y < H - 0.04; y += 0.09) k.box("dark", [0.012, 0.03, 0.002], [x, y, z + Math.sign(z) * 0.0255], 0); for (const s of [-1, 1]) k.cyl("steel", 0.008, 0.008, 0.012, [x + s * 0.038, 0.025, z], undefined, 6); }
        k.box("hazard", [0.085, 0.2, 0.03], [x, 0.12, D / 2 + 0.055], 0.008);
      }
      for (let l = 1; l <= levels; l++) {
        const y = l * LEVEL - 0.04;
        for (const z of [-D / 2, D / 2]) { k.box("rackBeam", [W, 0.08, 0.045], [0, y, z], 0).box("rackBeam", [W, 0.012, 0.052], [0, y + 0.036, z], 0); for (const s of [-1, 1]) k.box("rackBeam", [0.03, 0.13, 0.054], [s * (W / 2 - 0.02), y, z], 0).box("steel", [0.012, 0.02, 0.058], [s * (W / 2 - 0.02), y + 0.035, z], 0); }
        for (let i = 0; i < cols * 3; i++) k.box("galv", [0.035, 0.02, D - 0.04], [-W / 2 + ((i + 0.5) / (cols * 3)) * W, y + 0.03, 0], 0);
      }
    };
    bays.set(key, draw);
  }
  return draw;
}

export const liftShape = (k: Mason) => { forklift(k, true); };
export const workerShape = (k: Mason) => { worker(k, 0, 0, 0, 0, false, true); };
/** Hygrometer post: base, mast, sensor head with a small screen. */
export const hygrometer = (k: Mason) => {
  k.cyl("yellow", 0.16, 0.18, 0.06, [0, 0.03, 0], undefined, 12).cyl("galv", 0.03, 0.03, 1.9, [0, 1, 0], undefined, 8).box("white", [0.26, 0.36, 0.12], [0, 1.85, 0], 0.03)
    .box("screen", [0.18, 0.12, 0.01], [0, 1.91, 0.064], 0).cyl("white", 0.07, 0.07, 0.2, [0, 2.13, 0], undefined, 10).box("green", [0.05, 0.03, 0.01], [0, 1.76, 0.064], 0);
};
/** Aisle floor: walkway lines each side of the rack, drawn one unit long so they stretch with the row. */
export const walkway = (k: Mason) => { for (const s of [-1, 1]) k.box("paint", [1, 0.008, 0.05], [0, 0.004, s * (STACK_D / 2 + 0.26)], 0); k.box("floor", [1, 0.01, STACK_D + 0.8], [0, -0.004, 0], 0); };
