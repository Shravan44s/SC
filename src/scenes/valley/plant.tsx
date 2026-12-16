"use client";
import { useMemo, useRef } from "react";
import type { Group, MeshLambertMaterial } from "three";
import { Label } from "@/scenes/shared/label";
import { useMotion } from "@/scenes/shared/scene-canvas";
import { pct } from "@/lib/format";
import type { Mason } from "./build-mason";
import { Built, Flow, Lid, Signs, Steam, useBuilt, useSurface, type Sign } from "./build-parts";
import { FLAT, airUnit, belt, bollard, boxTruck, canopy, cyclone, dockDoor, forklift, gutter, lampPost, pallet, roofVent, silo, worker } from "./build-props";
import { usePalette } from "./palette";
import type { StopProps } from "./types";

/** The shed. The line runs along the back from left to right, then returns along the front. */
const X0 = -11.4, X1 = 10.4, Z0 = -10, Z1 = 3.2, EAVE = 5, RIDGE = 7.4, W = X1 - X0, D = Z1 - Z0, CX = (X0 + X1) / 2, CZ = (Z0 + Z1) / 2, LOW = 0.95;
const BACK = -7, FRONT = -0.6, F = 0.1;

function base(k: Mason) {
  k.box("concrete", [W + 0.5, 0.12, D + 0.5], [CX, 0.02, CZ], 0.02).box("floor", [W - 0.1, 0.06, D - 0.1], [CX, 0.07, CZ], 0);
  for (const [size, pos, turn] of [[W, [CX, 0, Z0], 0], [D, [X0, 0, CZ], Math.PI / 2]] as const) k.at([pos[0], 0, pos[2]], turn, (t) => {
    t.box("concrete", [size, LOW, 0.3], [0, LOW / 2, 0], 0.02).box("sheetAlt", [size, EAVE - LOW, 0.16], [0, (EAVE + LOW) / 2, 0], 0).box("trim", [size, 0.16, 0.24], [0, EAVE, 0], 0.02);
    const n = Math.round(size / 3.6);
    for (let i = 0; i < n; i++) for (const s of [1, -1]) t.panes(2.4, 0.9, [((i + 0.5) / n - 0.5) * size, 3.8, 0.09 * s], 5, 1, s > 0 ? 0 : Math.PI);
    for (let i = 0; i <= n; i++) t.box("rackBeam", [0.16, EAVE, 0.22], [(i / n - 0.5) * (size - 0.2), EAVE / 2, 0.16], 0.01);
  });
  // Low near walls with a gap for the dock door.
  const wall = (a: number, b: number) => k.box("concrete", [b - a, LOW, 0.3], [(a + b) / 2, LOW / 2, Z1], 0.02);
  wall(X0, -9.6); wall(-7.2, 4.7); wall(6.9, X1);
  k.box("concrete", [0.3, LOW, D], [X1, LOW / 2, CZ], 0.02);

  // Green leaf arriving, front left.
  for (const [x, z] of [[-9.6, 5], [-8.3, 5.2], [-7, 4.9], [-9.4, 6.3]] as const) { pallet(k, x, 0, z, 1.05, 0.9); bale(k, x, 0.12, z, x * 3); if (x < -8) bale(k, x + 0.04, 0.62, z, x * 5); }
  k.at([-5, 0, 6.2], 2.7, (t) => forklift(t));
  // Dock with a truck taking packed cases.
  k.box("concrete", [3.6, 0.5, 1.5], [5.8, 0.25, Z1 + 0.9], 0.03).box("hazard", [3.6, 0.12, 0.03], [5.8, 0.42, Z1 + 1.66], 0).box("steel", [1.8, 0.04, 1.2], [5.8, 0.52, Z1 + 1.1], 0);
  for (let i = 0; i < 3; i++) k.box("concrete", [0.8, 0.16 * (3 - i), 0.3], [3.6, 0.08 * (3 - i), Z1 + 0.5 + i * 0.3], 0);
  k.at([5.8, 0, Z1 + 4.5], -Math.PI / 2, (t) => boxTruck(t, "red"));
  for (const x of [4.2, 7.4]) bollard(k, x, Z1 + 2.2);

  // Dust extraction on the right: cyclones, fan, stack, ducts from the shed.
  for (const z of [-7.4, -5.2, -3]) { cyclone(k, 13.2, z, 0.85, 7); k.pipe("duct", 0.3, [[X1 - 0.2, 6.1, z], [12.4, 6.1, z]], 12); }
  k.pipe("duct", 0.36, [[13.2, 8.1, -7.4], [13.2, 8.1, -0.9], [13.2, 0.9, -0.9], [13.2, 0.9, 0.2]], 14);
  for (const z of [-7.4, -5.2, -3]) k.cyl("duct", 0.2, 0.2, 0.5, [13.2, 7.75, z], undefined, 12);
  k.cyl("machineTint", 0.8, 0.8, 0.55, [13.2, 0.95, 0.5], FLAT, 22).box("machineTint", [0.6, 0.5, 0.7], [12.4, 0.5, 1], 0.05).cyl("galv", 0.36, 0.42, 8.6, [13.2, 4.7, 1.35], undefined, 18).cyl("galv", 0.5, 0.5, 0.08, [13.2, 5, 1.35], undefined, 18);
  k.box("concrete", [3.4, 0.14, 11.4], [13.1, 0.05, -3.4], 0.02);
  k.box("dark", [1.5, 0.9, 1.5], [13.2, 0.5, -8.9], 0.05).box("leafDeep", [1.3, 0.1, 1.3], [13.2, 0.95, -8.9], 0.02);

  // Stem silos on the left, fed by a pipe bridge.
  silo(k, -14, -8, 1.4, 6.2); silo(k, -14, -4.6, 1.4, 6.2);
  k.pipe("steel", 0.13, [[X0, 5.9, -7.4], [-12.6, 7.9, -7.4], [-14, 7.9, -8]], 8).pipe("steel", 0.13, [[-14, 7.8, -7.9], [-14, 7.8, -4.6]], 8);
  // Boiler for the steam lines.
  k.box("brick", [2.6, 2.5, 3.2], [-13.9, 1.25, 0.2], 0).box("roof", [2.9, 0.16, 3.5], [-13.9, 2.58, 0.2], 0.03).cyl("brick", 0.36, 0.52, 8.4, [-14.3, 4.2, -0.7], undefined, 18).cyl("trim", 0.42, 0.42, 0.2, [-14.3, 8.4, -0.7], undefined, 18).box("doorBlue", [1.3, 1.8, 0.06], [-13.9, 0.92, 1.84], 0).pipe("steel", 0.1, [[-12.6, 2, 0.6], [-12, 2, 0.6], [-12, 3.1, 0.6], [X0, 3.1, 0.6]], 8);
  lampPost(k, -1.4, Z1 + 6.6, 4.8, Math.PI); lampPost(k, 13.6, 6, 4.8, -Math.PI / 2);
  worker(k, -3.4, 0, 5.3, 2.5); worker(k, 2.2, 0, 4.4, 0.6);
}
/** Hessian-wrapped bale of cured leaf, resting at height `y`. */
function bale(k: Mason, x: number, y: number, z: number, turn: number) {
  k.at([x, y, z], Math.sin(turn) * 0.12, (t) => { t.box("leaf", [0.96, 0.5, 0.74], [0, 0.25, 0], 0.07); for (const s of [-0.26, 0.26]) t.box("kraft", [0.05, 0.515, 0.755], [s, 0.25, 0], 0.05); });
}

function lid(k: Mason) {
  const half = D / 2, over = 0.4, drop = (over / half) * (RIDGE - EAVE), tilt = Math.atan2(RIDGE - EAVE, half);
  k.at([CX, 0, CZ], Math.PI / 2, (t) => {
    for (const s of [-1, 1]) t.prism("roof", [[0, RIDGE], [s * (half + over), EAVE - drop], [s * (half + over), EAVE - drop + 0.14], [0, RIDGE + 0.14]], W + 0.7, [0, 0, 0], 0, "trim");
    for (const e of [-1, 1]) t.prism("sheetAlt", [[-half, EAVE], [half, EAVE], [0, RIDGE]], 0.16, [0, 0, (e * (W - 0.1)) / 2]);
    t.box("trim", [0.5, 0.08, W + 0.72], [0, RIDGE + 0.15, 0], 0.02);
  });
  for (let i = 0; i < 6; i++) { for (const s of [-1, 1]) k.box("skylight", [0.95, 0.05, 2.4], [X0 + 2.2 + i * 3.5, EAVE + (RIDGE - EAVE) * 0.52 + 0.16, CZ + s * half * 0.48], 0, [s * tilt, 0, 0]); if (i < 5) roofVent(k, X0 + 3.95 + i * 3.5, RIDGE - 0.05, CZ, 0.32); }
  // Drier exhausts through the near slope.
  for (const x of [0.6, 3]) k.cyl("galv", 0.26, 0.26, 2.2, [x, 7.3, -0.8], undefined, 14).cyl("galv", 0.12, 0.42, 0.22, [x, 8.55, -0.8], undefined, 14).cyl("trim", 0.4, 0.4, 0.1, [x, 6.75, -0.8], undefined, 14);
  airUnit(k, -6.4, 6, -0.4, 1.8, 1.2, 2);
  gutter(k, X0 - 0.2, X1 + 0.2, EAVE - 0.12, Z1 + 0.44, 4);
  k.box("sheetAlt", [W, EAVE - LOW, 0.16], [CX, (EAVE + LOW) / 2, Z1], 0).box("sheetGreen", [W + 0.02, 0.5, 0.17], [CX, EAVE - 0.36, Z1 + 0.01], 0);
  k.at([X1, 0, CZ], Math.PI / 2, (t) => { t.box("sheetAlt", [D, EAVE - LOW, 0.16], [0, (EAVE + LOW) / 2, 0], 0); for (let i = 0; i < 3; i++) t.panes(2.6, 0.9, [(i - 1) * 4.2, 3.7, 0.09], 5, 1); });
  dockDoor(k, 5.8, Z1 + 0.08, 2, 2.5, "doorBlue", 0.7); canopy(k, 5.8, 3.2, Z1 + 0.1, 3.6, 1.7);
  dockDoor(k, -8.4, Z1 + 0.08, 2.3, 2.7, "doorBlue", 0.45); canopy(k, -8.4, 3.35, Z1 + 0.1, 3.4, 1.9);
  for (const x of [-4.9, -1.9, 1.3]) k.panes(2.3, 1, [x, 2.9, Z1 + 0.09], 5, 2);
  k.box("trim", [1.1, 2.1, 0.12], [2.9, 1.05, Z1 + 0.12], 0.02).box("machineTint", [0.9, 1.95, 0.06], [2.9, 1, Z1 + 0.18], 0);
}

/* ── Inside ──────────────────────────────────────────────── */
const BELT_Y = 1.15;
function line(k: Mason) {
  const mark = (x: number, z: number, w: number, d: number) => k.box("yellow", [w, 0.008, d], [x, F + 0.004, z], 0);
  for (const z of [BACK + 1.75, FRONT - 1.75, BACK - 1.75, FRONT + 1.75]) mark(-0.5, z, 20, 0.07);

  /* Feed table: bales broken open onto a slatted table, then an inclined belt. */
  k.box("machineTint", [2.5, 0.75, 1.5], [-9.6, 0.5, BACK], 0.05).box("rubber", [2.4, 0.04, 1.3], [-9.6, 0.9, BACK], 0);
  for (const s of [-1, 1]) k.box("steel", [2.6, 0.26, 0.05], [-9.6, 1.02, BACK + s * 0.74], 0.01);
  bale(k, -10.1, 0.92, BACK - 0.1, 1);
  for (let i = 0; i < 34; i++) k.box(i % 3 ? "leaf" : "leafDeep", [0.34, 0.05, 0.15], [-9.2 + Math.sin(i * 2.1) * 0.55, 0.96 + (i % 6) * 0.045, BACK + Math.cos(i * 3.3) * 0.5], 0, [Math.sin(i) * 0.4, i * 1.3, Math.cos(i) * 0.3]);
  for (const [x, z] of [[-10.6, -9.1], [-9.3, -9.1], [-10.5, -4.4]] as const) { pallet(k, x, F, z, 1.05, 0.9); bale(k, x, F + 0.12, z, x); bale(k, x, F + 0.62, z, x * 2); }
  belt(k, -8.3, -6.9, 0.95, BACK, 0.8, 0.75);

  /* Conditioning cylinder: the drum turns separately; here are its cradle, hoods and steam line. */
  for (const x of [-6.1, -3.1]) k.box("trim", [0.5, 0.5, 2], [x, 0.35, BACK], 0.04).cyl("steel", 0.16, 0.16, 0.4, [x, 0.72, BACK - 0.66], [0, 0, Math.PI / 2], 12).cyl("steel", 0.16, 0.16, 0.4, [x, 0.72, BACK + 0.66], [0, 0, Math.PI / 2], 12);
  k.box("trim", [3.6, 0.18, 1.5], [-4.6, 0.19, BACK], 0.02).box("machineTint", [0.55, 0.5, 0.5], [-4.6, 0.5, BACK + 0.75], 0.04).cyl("steel", 0.13, 0.13, 0.3, [-4.2, 0.5, BACK + 0.75], [0, 0, Math.PI / 2], 10);
  k.box("machine", [0.7, 2.3, 2.1], [-6.8, 1.75, BACK], 0.08).box("machine", [0.7, 2.5, 2.1], [-2.35, 1.45, BACK], 0.08);
  for (const x of [-6.8, -2.35]) k.cyl("duct", 0.24, 0.24, 2, [x, 3.8, BACK], undefined, 14);
  k.pipe("steel", 0.07, [[X0 + 0.2, 3.1, 0.6], [X0 + 0.5, 3.1, BACK + 1.2], [-6.8, 3.1, BACK + 1.2], [-6.8, 2.4, BACK + 0.9]], 8);
  panel(k, -5.6, BACK + 1.45);

  /* Threshers (low, heavy) each followed by a tall air classifier that lifts the lamina from the stem. */
  belt(k, -2, -1.15, BELT_Y, BACK, 0.8, 0.5);
  for (const x of [-0.4, 3.6]) {
    k.box("trim", [1.7, 0.4, 1.9], [x, 0.3, BACK], 0.03).box("machineTint", [1.55, 1.15, 1.75], [x, 1.07, BACK], 0.07).prism("machine", [[-0.75, 0], [0.75, 0], [0.42, 0.5], [-0.42, 0.5]], 1.4, [x, 1.65, BACK]);
    k.cyl("machineTint", 0.42, 0.42, 1.9, [x, 1.05, BACK], FLAT, 20).cyl("steel", 0.3, 0.3, 2, [x, 1.05, BACK], FLAT, 16).box("yellow", [0.4, 0.55, 0.14], [x + 0.55, 0.95, BACK + 0.95], 0.03);
    const c = x + 1.95;
    k.box("machine", [1.3, 3, 1.7], [c, 1.85, BACK], 0.06).box("trim", [1.35, 0.3, 1.75], [c, 0.25, BACK], 0.02).panes(0.8, 1.7, [c, 2.2, BACK + 0.87], 2, 3).prism("machine", [[-0.65, 0], [0.65, 0], [0.26, 0.5], [-0.26, 0.5]], 1.7, [c, 3.35, BACK]);
    k.pipe("duct", 0.26, [[c, 3.75, BACK], [c, 4.6, BACK]], 12);
    panel(k, x, BACK + 1.45);
  }
  // Collecting duct to the cyclones outside.
  k.pipe("duct", 0.34, [[1.55, 4.65, BACK], [X1 - 0.2, 4.65, BACK]], 14);
  // Stems drop to a low cross belt and into the bin.
  belt(k, 6.3, 8.2, 0.7, BACK - 1, 0.6, 0.5);
  k.box("sheetGreen", [1.7, 0.95, 1.5], [9.1, 0.6, BACK - 1.2], 0.03).box("stem", [1.5, 0.12, 1.3], [9.1, 1.06, BACK - 1.2], 0.04);
  for (let i = 0; i < 26; i++) k.cyl("stem", 0.018, 0.026, 0.55, [9.1 + Math.sin(i * 2.7) * 0.5, 1.16 + (i % 4) * 0.02, BACK - 1.2 + Math.cos(i * 1.9) * 0.4], [Math.PI / 2 + Math.sin(i) * 0.2, i * 1.1, 0], 5);

  /* Lamina belt across to the front row. */
  belt(k, 6.3, 8.4, BELT_Y, BACK + 0.35, 0.8);
  k.at([8.8, 0, 0], -Math.PI / 2, (t) => belt(t, BACK - 0.1, FRONT + 0.4, BELT_Y - 0.12, 0, 0.8));

  /* Drier: long insulated tunnel with doors, fans and exhausts. */
  belt(k, 5.9, 8.4, BELT_Y - 0.2, FRONT, 0.8);
  k.box("trim", [5.9, 0.3, 2], [2.9, 0.25, FRONT], 0.02).box("machine", [5.8, 1.75, 1.95], [2.9, 1.3, FRONT], 0.08).box("steel", [5.82, 0.1, 1.97], [2.9, 1.72, FRONT], 0);
  for (let i = 0; i < 5; i++) { const x = 0.6 + i * 1.15; k.box("galv", [1.02, 1.2, 0.04], [x, 1.02, FRONT + 0.99], 0.01).box("trim", [0.05, 0.3, 0.06], [x + 0.4, 1, FRONT + 1.02], 0).panes(0.5, 0.3, [x - 0.08, 1.35, FRONT + 1.02], 1, 1); k.cyl("trim", 0.36, 0.36, 0.2, [x, 2.26, FRONT - 0.4], undefined, 14).cyl("steel", 0.28, 0.28, 0.04, [x, 2.38, FRONT - 0.4], undefined, 14); }
  for (const x of [0.6, 3]) k.cyl("duct", 0.26, 0.26, 2.3, [x, 3.3, FRONT + 0.35], undefined, 14);
  k.pipe("steel", 0.07, [[0.1, 2.35, FRONT + 0.8], [5.6, 2.35, FRONT + 0.8]], 8); panel(k, 5.2, FRONT + 1.5);

  /* Case press: four columns, a ram and a half-filled case. */
  belt(k, -1.9, 0, BELT_Y + 0.55, FRONT, 0.8, -0.75);
  k.box("trim", [1.9, 0.5, 1.9], [-3, 0.35, FRONT], 0.04).box("machineTint", [1.9, 0.55, 1.9], [-3, 3.1, FRONT], 0.06).cyl("steel", 0.22, 0.22, 1, [-3, 2.5, FRONT], undefined, 16).box("steel", [1, 0.14, 1], [-3, 2, FRONT], 0.02).cyl("machineTint", 0.34, 0.34, 0.8, [-3, 3.7, FRONT], undefined, 16).box("carton", [1, 0.85, 0.95], [-3, 1.04, FRONT], 0.02).box("leaf", [0.9, 0.08, 0.85], [-3, 1.48, FRONT], 0.01);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl("steel", 0.08, 0.08, 2.3, [-3 + a * 0.8, 1.75, FRONT + b * 0.8], undefined, 10);
  k.box("yellow", [0.05, 1.1, 1.8], [-2.02, 1.1, FRONT], 0.01); panel(k, -2.6, FRONT + 1.5);

  /* Roller conveyor and packed cases. */
  for (let i = 0; i < 18; i++) k.cyl("steel", 0.06, 0.06, 0.9, [-4.2 - i * 0.22, 0.6, FRONT], FLAT, 8);
  for (const s of [-1, 1]) { k.box("trim", [4, 0.12, 0.06], [-6.05, 0.6, FRONT + s * 0.5], 0); for (const x of [-4.3, -6, -7.9]) k.box("trim", [0.07, 0.5, 0.07], [x, 0.3, FRONT + s * 0.5], 0); }
  for (const [x, z, n] of [[-9.6, -0.2, 4], [-9.6, -1.9, 4], [-8.4, 1.7, 3], [-10.2, 1.7, 2]] as const) { pallet(k, x, F, z, 1.35, 1.25); for (let i = 0; i < n * 2; i++) k.box("carton", [0.62, 0.55, 1.1], [x + (i % 2 ? 0.33 : -0.33), F + 0.4 + Math.floor(i / 2) * 0.57, z], 0.02); }
  k.at([-6.6, F, 1.7], 0.2, (t) => forklift(t, true));

  // Control cabinets along the back wall, people, and lamps hung over the line.
  for (let i = 0; i < 4; i++) k.box("galv", [0.75, 1.7, 0.45], [-1.2 + i * 0.8, 0.95, Z0 + 0.5], 0.02).box("screen", [0.16, 0.1, 0.01], [-1.2 + i * 0.8, 1.5, Z0 + 0.73], 0).box("lampRed", [0.04, 0.04, 0.02], [-1 + i * 0.8, 1.5, Z0 + 0.73], 0);
  worker(k, -8.6, F, BACK + 1.2, 1.4); worker(k, -10.6, F, BACK + 1.3, 0.8); worker(k, 2.4, F, BACK + 1.7, 1.2); worker(k, -3.6, F, FRONT + 1.7, 1.5); worker(k, 6.7, F, -3.6, 2.6); worker(k, 1.4, F, 1.3, 1.6);
}
function panel(k: Mason, x: number, z: number) {
  k.cyl("trim", 0.05, 0.05, 1, [x, 0.6, z], undefined, 8).cyl("trim", 0.18, 0.2, 0.05, [x, F + 0.02, z], undefined, 12).box("galv", [0.5, 0.38, 0.1], [x, 1.2, z], 0.02, [-0.3, 0, 0]).box("screen", [0.4, 0.26, 0.02], [x, 1.215, z + 0.05], 0, [-0.3, 0, 0]);
}
/** Conditioning drum about its own axis, with riding rings, a girth gear and bolted ribs. */
function drum(k: Mason) {
  k.cyl("steel", 0.92, 0.92, 4, [0, 0, 0], [0, 0, Math.PI / 2], 30, true);
  for (const x of [-1.5, 1.5]) k.cyl("trim", 1.02, 1.02, 0.2, [x, 0, 0], [0, 0, Math.PI / 2], 30);
  k.cyl("machineTint", 1.06, 1.06, 0.14, [0, 0, 0], [0, 0, Math.PI / 2], 30);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box("galv", [2.6, 0.05, 0.1], [0, Math.cos(a) * 0.94, Math.sin(a) * 0.94], 0, [a, 0, 0]).box("trim", [0.18, 0.1, 0.12], [0, Math.cos(a) * 1.08, Math.sin(a) * 1.08], 0, [a, 0, 0]); }
}
const leafTuft = (k: Mason) => { k.box("leaf", [0.34, 0.07, 0.2], [0, 0.03, 0], 0.02).box("leafDeep", [0.22, 0.05, 0.26], [0.05, 0.07, 0.02], 0.015, [0.1, 0.7, 0.1]); };
const packed = (k: Mason) => { k.box("carton", [0.62, 0.55, 0.8], [0, 0.275, 0], 0.02); };

const INTO = [[-9.4, 0.98, BACK], [-8.3, 1, BACK], [-6.9, 1.76, BACK]] as const, ON = [[-2, 1.2, BACK], [-1.15, 1.7, BACK]] as const;
const ACROSS = [[6.3, 1.2, BACK + 0.35], [8.8, 1.2, BACK + 0.35], [8.8, 1.08, BACK + 0.4], [8.8, 1.08, FRONT - 0.1], [8.8, 1, FRONT], [5.9, 1, FRONT]] as const;
const OUT = [[-4, 0.67, FRONT], [-8.1, 0.67, FRONT]] as const;
const PATHS = { into: [...INTO], on: [...ON], across: [...ACROSS], press: [[-0.1, 0.98, FRONT], [-1.9, 1.74, FRONT]] as [number, number, number][], out: [...OUT] };

const MODELS = [line, drum, leafTuft, packed];
function Inside({ solid, active }: { solid: MeshLambertMaterial; active: boolean }) {
  const turning = useRef<Group>(null), tuft = useBuilt(leafTuft), box = useBuilt(packed);
  useMotion(active, (dt) => { if (turning.current) turning.current.rotation.x += dt * 0.9; });
  return <>
    <Built draw={line} material={solid} />
    <group position={[-4.6, 1.72, BACK]} rotation-z={-0.03}><group ref={turning}><Built draw={drum} material={solid} castShadow={false} /></group></group>
    <Flow path={PATHS.into} count={46} speed={0.55} scatter={0.62} tumble geometry={tuft} material={solid} active={active} />
    <Flow path={PATHS.on} count={18} speed={0.55} scatter={0.6} tumble geometry={tuft} material={solid} active={active} />
    <Flow path={PATHS.across} count={170} speed={0.7} scatter={0.64} tumble geometry={tuft} material={solid} active={active} />
    <Flow path={PATHS.press} count={32} speed={0.6} scatter={0.6} tumble geometry={tuft} material={solid} active={active} />
    <Flow path={PATHS.out} count={4} speed={0.16} geometry={box} material={solid} active={active} />
  </>;
}
const STEPS = [["Feed", [-9.4, 2.7, BACK]], ["Threshing", [2.5, 4.4, BACK]], ["Drying", [2.9, 3.5, FRONT]], ["Packing", [-5.4, 2.4, FRONT]]] as const;
const STACKS: [number, number, number][] = [[-14.3, 8.6, -0.7], [13.2, 9.1, 1.35]];

export function Plant({ active, data }: StopProps) {
  const p = usePalette(), solid = useSurface();
  const signs = useMemo<Sign[]>(() => [{ text: "THRESHING PLANT", pos: [-2, EAVE - 0.36, Z1 + 0.11], h: 0.34, color: "#ffffff" }], []);
  const lost = data.stages?.find((s) => s.name === "Threshing");
  return <>
    <Built draw={base} material={solid} />
    <Lid active={active} draw={lid} signs={signs} solid={solid} models={MODELS} inside={<Inside solid={solid} active={active} />} />
    <Signs items={YARD} />
    {active && <Steam from={STACKS} p={p} />}
    {active && STEPS.map(([name, at]) => <Label key={name} position={at} priority={2}><p className="whitespace-nowrap font-semibold">{name}</p>{name === "Threshing" && lost && <p className="whitespace-nowrap text-ink-2">{pct(lost.lossPct)} lost here</p>}</Label>)}
  </>;
}
const YARD: Sign[] = [{ text: "DOCK", pos: [5.8, 0.06, 8.9], h: 0.5, flat: true, color: "#f2efe6" }];
