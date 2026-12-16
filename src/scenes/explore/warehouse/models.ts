import type { Mason } from "@/scenes/valley/build-mason";
import { forklift, pallet, worker } from "@/scenes/valley/build-props";
import { CASE, GAP, LEVEL, STACK_D } from "./layout";

/**
 * Models in the valley's own look (one shared surface shader), so the explorer reads as the same warehouse up close.
 * Every draw is a module-level function: useBuilt keeps the geometry against the function.
 */
const { w, h, d } = CASE, T = 0.014;

/** A closed case. Carton finish is white so the instance colour tints it kraft. */
export const caseBody = (k: Mason) => { k.box("blank", [w, h, d], [0, 0, 0], 0.012); };
/** Status band around the case, tinted per instance. */
export const caseBand = (k: Mason) => { k.box("tint", [w + 0.012, 0.085, d + 0.012], [0, 0.07, 0], 0); };
export const caseStraps = (k: Mason) => { for (const s of [-1, 1]) k.box("dark", [0.022, h + 0.008, d + 0.01], [s * w * 0.3, 0, 0], 0); };
/** One pallet under one column of cases. */
export const palletShape = (k: Mason) => { pallet(k, 0, 0, 0, w + GAP, STACK_D - 0.04); };

/** The open case: five walls, a cured-leaf mass and loose strips on top. The lid is separate so it can hinge. */
export const caseOpen = (k: Mason) => {
  k.box("blank", [w, T, d], [0, -h / 2 + T / 2, 0], 0).box("blank", [w, h, T], [0, 0, d / 2 - T / 2], 0.004).box("blank", [w, h, T], [0, 0, -d / 2 + T / 2], 0.004)
    .box("blank", [T, h, d], [w / 2 - T / 2, 0, 0], 0.004).box("blank", [T, h, d], [-w / 2 + T / 2, 0, 0], 0.004);
  const fill = h * 0.7;
  k.box("leafDeep", [w - 2 * T - 0.004, fill, d - 2 * T - 0.004], [0, -h / 2 + T + fill / 2, 0], 0.01);
  // Fixed scatter, so the same case always shows the same leaf.
  for (let i = 0; i < 46; i++) k.box(i % 3 ? "leaf" : "leafDeep", [0.15, 0.006, 0.05], [Math.sin(i * 12.9898) * (w / 2 - 0.07), -h / 2 + T + fill + 0.004 + (i % 4) * 0.007, Math.sin(i * 78.233) * (d / 2 - 0.06)], 0, [Math.sin(i * 3.1) * 0.25, i * 2.39, Math.cos(i * 1.7) * 0.25]);
};
/** Lid, drawn from its hinge on the back top edge. */
export const caseLid = (k: Mason) => { k.box("blank", [w + 0.01, T, d + 0.01], [0, T / 2, d / 2], 0.004).box("dark", [0.022, T + 0.004, d + 0.012], [-w * 0.3, T / 2, d / 2], 0).box("dark", [0.022, T + 0.004, d + 0.012], [w * 0.3, T / 2, d / 2], 0); };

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
      for (let l = 1; l <= levels; l++) {
        const y = l * LEVEL - 0.04;
        for (const z of [-D / 2, D / 2]) k.box("rackBeam", [W, 0.08, 0.045], [0, y, z], 0);
        for (let i = 0; i < cols * 3; i++) k.box("galv", [0.035, 0.02, D - 0.04], [-W / 2 + ((i + 0.5) / (cols * 3)) * W, y + 0.03, 0], 0);
      }
    };
    bays.set(key, draw);
  }
  return draw;
}

export const liftShape = (k: Mason) => { forklift(k, true); };
export const workerShape = (k: Mason) => { worker(k, 0, 0, 0); };
/** Hygrometer post: base, mast, sensor head with a small screen. */
export const hygrometer = (k: Mason) => {
  k.cyl("yellow", 0.16, 0.18, 0.06, [0, 0.03, 0], undefined, 12).cyl("galv", 0.03, 0.03, 1.9, [0, 1, 0], undefined, 8).box("white", [0.26, 0.36, 0.12], [0, 1.85, 0], 0.03)
    .box("screen", [0.18, 0.12, 0.01], [0, 1.91, 0.064], 0).cyl("white", 0.07, 0.07, 0.2, [0, 2.13, 0], undefined, 10).box("green", [0.05, 0.03, 0.01], [0, 1.76, 0.064], 0);
};
/** Aisle floor: walkway lines each side of the rack, drawn one unit long so they stretch with the row. */
export const walkway = (k: Mason) => { for (const s of [-1, 1]) k.box("paint", [1, 0.008, 0.05], [0, 0.004, s * (STACK_D / 2 + 0.26)], 0); k.box("floor", [1, 0.01, STACK_D + 0.8], [0, -0.004, 0], 0); };
