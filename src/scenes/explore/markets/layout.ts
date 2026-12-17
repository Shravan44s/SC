import { Euler, Quaternion } from "three";
import { spot, type Shot, type V3 } from "../kit";

/**
 * Packaging structure, fixed: 24 cases a pallet, 50 outers a case, 10 packs an outer, 20 sticks a pack.
 * Each container is modelled at its own size and drawn scaled inside its parent, so a flight from slot to
 * podium is one uniform scale and the box you picked is the box that arrives.
 */
export const PER = { cases: 24, outers: 50, packs: 10, sticks: 20 } as const;
export const STICKS = { pack: PER.sticks, outer: PER.packs * PER.sticks, case: PER.outers * PER.packs * PER.sticks, pallet: PER.cases * PER.outers * PER.packs * PER.sticks };
export const WALL = 0.04;

/** A pack standing up. The lid hinge sits PACK_BODY up from the bottom. */
export const PACK: V3 = [0.56, 0.88, 0.23];
export const PACK_BODY = 0.62;
/** Outer: 10 packs lying flat, 5 across and 2 high. */
export const OUTER: V3 = [2.84, 0.5, 0.92];
export const PACK_LIE: V3 = [-Math.PI / 2, 0, 0];
export const PACK_QUAT = new Quaternion().setFromEuler(new Euler(...PACK_LIE));
export const PACK_SLOTS: V3[] = Array.from({ length: PER.packs }, (_, i) => [-1.12 + (i % 5) * 0.56, -0.095 + Math.floor(i / 5) * 0.23, 0] as const);

/** Outers sit in the case 2 across, 5 deep and 5 high. */
export const OUTER_IN_CASE = 0.45;
const OI: V3 = [OUTER[0] * OUTER_IN_CASE, OUTER[1] * OUTER_IN_CASE, OUTER[2] * OUTER_IN_CASE];
export const CASE: V3 = [OI[0] * 2 + 2 * WALL + 0.02, OI[1] * 5 + WALL + 0.03, OI[2] * 5 + 2 * WALL + 0.02];
// Top layer first, so the outers you can see and pick are the low numbers.
export const OUTER_SLOTS: V3[] = Array.from({ length: PER.outers }, (_, i) => {
  const layer = 4 - Math.floor(i / 10), col = Math.floor((i % 10) / 5), row = i % 5;
  return [(col - 0.5) * OI[0], -CASE[1] / 2 + WALL + OI[1] / 2 + layer * OI[1], (row - 2) * OI[2]] as const;
});

/** Cases sit on the pallet 3 across, 2 deep, in layers. Up to 5 layers when a SKU shipped more than plan. */
export const CASE_ON_PALLET = 0.36;
export const PALLET: V3 = [3.0, 0.28, 1.62];
export const CASE_LAYER = CASE[1] * CASE_ON_PALLET;
export const MAX_CASES = 30;
export const CASE_SLOTS: V3[] = Array.from({ length: MAX_CASES }, (_, i) => {
  const layer = Math.floor(i / 6), cx = i % 3, cz = Math.floor((i % 6) / 3);
  return [(cx - 1) * CASE[0] * CASE_ON_PALLET * 1.01, PALLET[1] + CASE_LAYER / 2 + layer * CASE_LAYER, (cz - 0.5) * CASE[2] * CASE_ON_PALLET * 1.01] as const;
});

/** Cigarettes stand in the pack in rows of 7, 6 and 7. */
export const CIG_R = 0.038;
export const CIG_SLOTS: V3[] = ([[-0.07, 7], [0, 6], [0.07, 7]] as const).flatMap(([z, n]) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * 0.076, -0.02, z] as const));
/** The hero model lies along +X, 2.5 long; standing in the pack it is turned up and shrunk to a pack stick. */
export const CIG_QUAT = new Quaternion().setFromEuler(new Euler(0, 0, Math.PI / 2));
export const HERO_IN_PACK = 0.32;

/** Region level: one pallet per SKU in a row, drawn at half size. */
export const LINEUP_SCALE = 0.5;
export const LINEUP_GAP = 3.7;

/* Where each level's item stands, and where its container hides once a deeper level takes the podium. */
export const PALLET_SPOT = spot([0, 0, 0]);
export const PALLET_PARK = spot([0, -6, 0]);
export const CASE_SPOT = spot([0, CASE[1] / 2 + 0.02, 0.3]);
export const CASE_PARK = spot([0, -5, 0.3]);
export const OUTER_SPOT = spot([0, 1.2, 1.3], [0.5, 0, 0]);
export const OUTER_PARK = spot([0, -3.4, 1.2], [0.5, 0, 0]);
export const PACK_SPOT = spot([0, 1.5, 2.2], [0.08, -0.25, 0], 1.9);
export const PACK_PARK = spot([0, -3, 2.2], [0.08, -0.25, 0], 1.9);
export const HERO_SPOT = spot([0, 1.9, 2.9], [0, 0, 0], 0.9);

/** One camera per level: Markets, Region, SKU, Case, Outer, Pack, Cigarette. */
export const SHOTS: Shot[] = [
  { pos: [0, 5.6, 12.6], target: [0, 0.9, 0.2], box: [[-4.7, 0, -1.6], [4.7, 2.2, 2.4]] },
  { pos: [0, 4.8, 11.8], target: [0, 0.6, 0] },
  { pos: [5.4, 5, 7.8], target: [0, 0.9, 0], box: [[-1.6, 0, -0.9], [1.6, 2.5, 0.9]] },
  { pos: [0, 4.6, 7.8], target: [0, 0.6, 0.3], box: [[-2.1, 0, -1.6], [2.1, 2.1, 2.5]] },
  { pos: [0, 4, 7.4], target: [0, 1.2, 1.3], box: [[-1.7, 0.8, 0.5], [1.7, 2.5, 1.9]] },
  { pos: [0.4, 2.9, 7], target: [0, 1.5, 2.2], box: [[-0.9, 0.5, 1.8], [0.9, 2.7, 2.6]] },
  { pos: [0, 2.5, 8.2], target: [0, 1.95, 2.9], box: [[-2.3, 1.1, 2.6], [1.9, 3, 3.2]] },
];
