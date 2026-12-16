/**
 * Built models for the plant explorer, drawn with the valley's mason so they share its surfaces (kraft, leaf, steel).
 * Each draw is a module function: useBuilt keeps the geometry against it, once per theme.
 */
import type { Mason } from "@/scenes/valley/build-mason";
import { FLAT, belt, forklift, pallet, worker } from "@/scenes/valley/build-props";
import { CARTON, PALLET } from "./data";

/** One case of packed strip: kraft, two straps and a tag. Base at y = 0. */
export function carton(k: Mason) {
  const { w, h } = CARTON;
  k.box("carton", [w, h, w], [0, h / 2, 0], 0.025);
  for (const s of [-0.22, 0.22]) k.box("dark", [0.03, h + 0.008, w + 0.008], [s, h / 2, 0], 0);
  k.box("white", [0.2, 0.11, 0.006], [0.04, h * 0.52, w / 2 + 0.004], 0).box("dark", [0.14, 0.012, 0.004], [0.04, h * 0.6, w / 2 + 0.008], 0).box("dark", [0.09, 0.012, 0.004], [0.015, h * 0.46, w / 2 + 0.008], 0);
}
/** The pallet every stack stands on. Top at y = PALLET. */
export function palletBase(k: Mason) { pallet(k, 0, 0, 0, 0.9, 0.88); k.box("pallet", [0.9, 0.012, 0.88], [0, PALLET - 0.006, 0], 0); }

/** Dispatch bay dressing around the lot rows: lane paint, the press that packs the cases, a loaded forklift, people. */
export function dispatch(k: Mason) {
  for (const z of [-2.05, 2.05]) k.box("hazard", [7.4, 0.008, 0.08], [0, 0.004, z], 0);
  for (const x of [-3.7, 3.7]) k.box("paint", [0.06, 0.008, 4.1], [x, 0.004, 0], 0);
  // Press: base, four posts, crown and the ram that squeezes strip into a case.
  k.at([-2.9, 0, -2.75], 0.2, (t) => {
    t.box("machine", [1.3, 0.22, 1.1], [0, 0.11, 0], 0.03).box("dark", [1.0, 0.04, 0.9], [0, 0.24, 0], 0.01);
    for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]] as const) t.box("steel", [0.1, 2.1, 0.1], [x, 1.1, z], 0.01);
    t.box("accent", [1.35, 0.26, 1.15], [0, 2.2, 0], 0.03).cyl("galv", 0.13, 0.13, 0.7, [0, 1.75, 0], undefined, 12).box("steel", [0.95, 0.08, 0.82], [0, 1.38, 0], 0.01);
    t.box("carton", [0.8, 0.5, 0.8], [0, 0.51, 0], 0.02).box("leaf", [0.76, 0.25, 0.76], [0, 0.88, 0], 0.05);
    t.box("machine", [0.3, 0.9, 0.2], [0.85, 0.45, 0.5], 0.03).box("screen", [0.2, 0.14, 0.01], [0.85, 0.75, 0.605], 0);
  });
  belt(k, -4.7, -3.6, 0.55, -2.75, 0.6);
  k.at([2.9, 0, -2.75], Math.PI * 0.6, (t) => forklift(t, true));
  worker(k, -1.9, 0, -2.6, 0.6);
  worker(k, 4.1, 0, 1.4, -2.2);
}

/* ── Stage props: a small sign of what each stage does, at the foot of its column ── */
function bale(k: Mason, y = 0) { k.box("leaf", [0.42, 0.24, 0.32], [0, y + 0.12, 0], 0.05); for (const s of [-0.11, 0.11]) k.box("kraft", [0.03, 0.25, 0.33], [s, y + 0.12, 0], 0.02); }
export const STAGE_PROPS: Record<string, (k: Mason) => void> = {
  // A bale on the reception scale.
  Buying: (k) => { k.box("steel", [0.56, 0.05, 0.44], [0, 0.025, 0], 0.01).box("machine", [0.06, 0.4, 0.06], [-0.3, 0.2, -0.18], 0.01).box("screen", [0.16, 0.1, 0.02], [-0.3, 0.42, -0.16], 0.01); bale(k, 0.05); },
  // Threshing drum on its frame with a stem chute.
  Threshing: (k) => { k.box("machine", [0.56, 0.22, 0.36], [0, 0.11, 0], 0.03).cyl("steel", 0.13, 0.13, 0.42, [0, 0.3, 0], FLAT, 14).box("galv", [0.14, 0.14, 0.14], [0.3, 0.07, 0.1], 0.01).box("stem", [0.12, 0.04, 0.1], [0.38, 0.02, 0.2], 0.01); },
  // A packed case on a pallet, as stored.
  Storage: (k) => { pallet(k, 0, 0, 0, 0.5, 0.44); k.box("carton", [0.44, 0.3, 0.4], [0, 0.26, 0], 0.02); },
  // A blending silo on legs.
  Blending: (k) => { for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) k.box("steel", [0.03, 0.2, 0.03], [x, 0.1, z], 0); k.cyl("galv", 0.03, 0.18, 0.12, [0, 0.26, 0], undefined, 14).cyl("galv", 0.18, 0.18, 0.32, [0, 0.48, 0], undefined, 14).cyl("trim", 0.19, 0.19, 0.03, [0, 0.65, 0], undefined, 14); },
  // A short belt into a maker.
  Manufacturing: (k) => { belt(k, -0.3, 0.12, 0.16, 0, 0.18); k.box("machine", [0.24, 0.34, 0.3], [0.24, 0.17, 0], 0.03).box("screen", [0.12, 0.07, 0.01], [0.24, 0.26, 0.155], 0); },
};
/** The plinth each waterfall column stands on. Top at y = 0.06. */
export function plinth(k: Mason) { k.box("steel", [1.0, 0.06, 1.0], [0, 0.03, 0], 0.012).box("dark", [0.94, 0.012, 0.94], [0, 0.062, 0], 0); }
/** Weighbridge deck under each half of a split stage, with its readout post. */
export function deck(k: Mason) {
  k.box("steel", [1.05, 0.07, 1.05], [0, 0.035, 0], 0.012).box("hazard", [1.05, 0.012, 0.05], [0, 0.072, 0.5], 0);
  k.box("machine", [0.06, 0.5, 0.06], [-0.46, 0.32, 0.46], 0.01).box("screen", [0.2, 0.12, 0.02], [-0.46, 0.56, 0.48], 0.01);
}
/** A broken-off stem, for the pile beside a loss. */
export function stem(k: Mason) { k.cyl("stem", 0.016, 0.022, 0.24, [0, 0, 0], [0, 0, Math.PI / 2], 6); }
/** Sand and fines. */
export function grit(k: Mason) { k.ball("leafDeep", 0.03, [0, 0, 0], 0.7, false, 6); }
