"use client";
import { useMemo } from "react";
import { HALLS, SHELL, DOCKS } from "@/scenes/warehouse/layout";
import WarehouseInterior, { INTERIOR } from "@/scenes/warehouse";
import type { Mason } from "./build-mason";
import { Built, Lid, Signs, useSurface, type Sign } from "./build-parts";
import { ALONG, bollard, boxTruck, canopy, dockDoor, forklift, gutter, lampPost, pallet, roofVent, silo } from "./build-props";
import { usePalette } from "./palette";
import type { StopProps } from "./types";

const { x0, x1, z0, z1, eave, ridge } = SHELL, W = x1 - x0, D = z1 - z0, CX = (x0 + x1) / 2, CZ = (z0 + z1) / 2, LOW = 1.05;

/** What stays when the roof lifts: floor, back and left walls, low front and right walls, yard. */
function base(k: Mason) {
  k.box("concrete", [W + 0.5, 0.12, D + 0.5], [CX, 0.02, CZ], 0.02).box("floor", [W - 0.1, 0.06, D - 0.1], [CX, 0.07, CZ], 0);
  // Back and left walls: brick plinth, cladding, window strip, inside frames.
  for (const [size, pos, turn] of [[W, [CX, 0, z0], 0], [D, [x0, 0, CZ], Math.PI / 2]] as const) k.at([pos[0], 0, pos[2]], turn, (t) => {
    t.box("brick", [size, LOW, 0.3], [0, LOW / 2, 0], 0).box("concrete", [size + 0.04, 0.08, 0.36], [0, LOW + 0.04, 0], 0.02).box("sheet", [size, eave - LOW, 0.16], [0, (eave + LOW) / 2, 0], 0);
    t.box("trim", [size, 0.16, 0.24], [0, eave, 0], 0.02);
    const n = Math.round(size / 3.6);
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * size; t.panes(2.2, 0.75, [x, 3.95, 0.09], 4, 1).panes(2.2, 0.75, [x, 3.95, -0.09], 4, 1, Math.PI); }
    for (let i = 0; i <= n; i++) t.box("galv", [0.16, eave, 0.22], [(i / n - 0.5) * (size - 0.2), eave / 2, 0.16], 0.01);
  });
  for (let i = 0; i < 5; i++) {
    // Wall fans with a guard ring, between the back windows.
    const x = x0 + 3.6 + i * 5.4;
    k.cyl("trim", 0.52, 0.52, 0.14, [x, 2.55, z0 + 0.18], [Math.PI / 2, 0, 0], 18).cyl("dark", 0.45, 0.45, 0.02, [x, 2.55, z0 + 0.26], [Math.PI / 2, 0, 0], 18);
    for (let b = 0; b < 4; b++) k.box("steel", [0.8, 0.13, 0.02], [x, 2.55, z0 + 0.29], 0, [0, 0, (b * Math.PI) / 4]);
    k.box("door", [1, 1, 0.1], [x, 2.55, z0 - 0.14], 0);
  }
  // Low near walls, cut around the dock doors.
  const gaps = DOCKS.map((d) => [d - 1.05, d + 1.05] as const);
  let from: number = x0;
  for (const [a, b] of [...gaps, [x1, x1] as const]) { k.box("brick", [a - from, LOW, 0.3], [(from + a) / 2, LOW / 2, z1], 0).box("concrete", [a - from + 0.04, 0.08, 0.36], [(from + a) / 2, LOW + 0.04, z1], 0.02); from = b; }
  k.at([x1, 0, CZ], Math.PI / 2, (t) => t.box("brick", [D, LOW, 0.3], [0, LOW / 2, 0], 0).box("concrete", [D, 0.08, 0.36], [0, LOW + 0.04, 0], 0.02));
  for (const d of DOCKS) { k.box("steel", [1.9, 0.05, 1.1], [d, 0.12, z1 + 0.35], 0.01).box("hazard", [1.9, 0.02, 0.16], [d, 0.15, z1 + 0.8], 0); for (const s of [-1.25, 1.25]) bollard(k, d + s, z1 + 1); }

  // Yard.
  k.at([DOCKS[1], 0, z1 + 3.45], -Math.PI / 2, (t) => boxTruck(t));
  k.at([-1.2, 0, z1 + 2.6], -0.5, (t) => forklift(t, true));
  for (let i = 0; i < 4; i++) for (let y = 0; y < (i % 2 ? 6 : 9); y++) pallet(k, 9.4 + i * 1.05, y * 0.11, z1 + 1.1);
  for (const x of [2.4, 3.5]) { pallet(k, x, 0, z1 + 1.2); for (const [dx, y] of [[-0.02, 0.36], [0.03, 0.87]] as const) k.box("carton", [0.64, 0.5, 0.62], [x + dx, y, z1 + 1.2], 0.02); }
  silo(k, x0 - 2.3, -9, 1.5, 4.4); silo(k, x0 - 2.3, -5.4, 1.5, 4.4);
  k.pipe("green", 0.08, [[x0 - 2.3, 1, -3.9], [x0 - 2.3, 1, -2.2], [x0 - 0.1, 1, -2.2]]);
  // Humidifier plant and electrical kiosk along the left side.
  k.box("galv", [1.5, 1.4, 2.4], [x0 - 1.6, 0.8, 0.6], 0.04).box("door", [0.04, 1, 2], [x0 - 2.37, 0.8, 0.6], 0).pipe("duct", 0.28, [[x0 - 1.6, 1.4, 0.6], [x0 - 1.6, 3, 0.6], [x0 - 0.05, 3, 0.6]], 12);
  k.box("sheetGreen", [1.1, 1.5, 0.8], [x1 + 1.4, 0.8, -8], 0.04).box("hazard", [0.5, 0.1, 0.02], [x1 + 1.4, 1.2, -7.59], 0);
  for (let i = 0; i < 3; i++) for (let y = 0; y < 7 - i * 2; y++) pallet(k, x1 + 1.5, y * 0.11, -4.8 + i);
  lampPost(k, x0 - 2.6, z1 + 3.8, 4.8, Math.PI / 2); lampPost(k, 5.6, z1 + 4.8, 4.8, Math.PI); lampPost(k, x1 + 3, 2, 4.8, -Math.PI / 2);
}

/** Roof with a raised clerestory, plus the near walls above the plinth. */
function lid(k: Mason) {
  const half = D / 2, mon = 2.1, hip = eave + ((half - mon) / half) * (ridge - eave), over = 0.45, drop = (over / half) * (ridge - eave);
  k.at([CX, 0, CZ], Math.PI / 2, (t) => {
    for (const s of [-1, 1]) {
      t.prism("roof", [[s * mon, hip], [s * (half + over), eave - drop], [s * (half + over), eave - drop + 0.14], [s * mon, hip + 0.14]], W + 0.8, [0, 0, 0], 0, "trim");
      // Clerestory glazing under its own small roof.
      t.prism("roof", [[0, ridge + 1.15], [s * (mon + 0.45), ridge + 0.62], [s * (mon + 0.45), ridge + 0.74], [0, ridge + 1.29]], W - 2.4, [0, 0, 0], 0, "trim");
    }
    for (const e of [-1, 1]) t.prism("sheet", [[-half, eave], [half, eave], [mon, hip], [-mon, hip]], 0.16, [0, 0, (e * (W - 0.1)) / 2]).prism("sheet", [[-mon, hip], [mon, hip], [mon, ridge + 0.6], [0, ridge + 1.1], [-mon, ridge + 0.6]], 0.14, [0, 0, (e * (W - 3)) / 2]);
    t.box("trim", [0.3, 0.1, W - 2.3], [0, ridge + 1.27, 0], 0.03);
  });
  for (const s of [-1, 1]) {
    k.box("trim", [W - 3, 0.12, 0.1], [CX, hip + 0.2, CZ + s * mon], 0);
    k.panes(W - 3.2, ridge + 0.5 - hip - 0.3, [CX, (hip + ridge + 0.85) / 2, CZ + s * mon], 26, 1, s > 0 ? 0 : Math.PI);
  }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) roofVent(k, x0 + 2.4 + i * 4.85, eave + 1, CZ + s * (half - 5.2), 0.36);
  // Rooflights set into both slopes.
  const a = Math.atan2(ridge - eave, half);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box("skylight", [1.1, 0.05, 2.6], [x0 + 4.8 + i * 4.85, eave + 0.95 + 0.17, CZ + s * (half - 4.9)], 0, [s * a, 0, 0]);
  gutter(k, x0 - 0.3, x1 + 0.3, eave - 0.1, z1 + 0.5, 5);

  // Front wall, with openings kept behind the dock doors.
  k.box("sheet", [W, eave - LOW, 0.16], [CX, (eave + LOW) / 2, z1], 0);
  k.at([x1, 0, CZ], Math.PI / 2, (t) => { t.box("sheet", [D, eave - LOW, 0.16], [0, (eave + LOW) / 2, 0], 0); for (let i = 0; i < 5; i++) t.panes(2.2, 0.8, [(i - 2) * 4.1, 3.8, 0.09], 4, 1); t.box("trim", [1.1, 2.1, 0.12], [8.6, 1.05, 0.12], 0.02).box("door", [0.9, 1.95, 0.06], [8.6, 1, 0.18], 0).box("lamp", [0.3, 0.07, 0.14], [8.6, 2.3, 0.2], 0); });
  for (const d of DOCKS) { dockDoor(k, d, z1 + 0.08, 2, 2.35, "doorBlue", d === DOCKS[1] ? 0.75 : 0); }
  canopy(k, -8.5, 3.15, z1 + 0.1, 8.6, 1.5);
  for (let i = 0; i < 4; i++) k.panes(2.2, 0.8, [0.4 + i * 3.8, 3.1, z1 + 0.09], 4, 1);
  k.box("trim", [1.1, 2.1, 0.12], [-2.6, 1.05, z1 + 0.12], 0.02).box("machineTint", [0.9, 1.95, 0.06], [-2.6, 1, z1 + 0.18], 0);
  for (const x of [x0, x1]) k.box("trim", [0.22, eave, 0.22], [x, eave / 2, z1], 0.02);
  for (const s of [-1, 1]) k.cyl("galv", 0.05, 0.05, 1, [CX + s * 13, ridge + 1.6, CZ], undefined, 6);
  k.cyl("galv", 0.03, 0.03, W - 3, [CX, ridge + 1.42, CZ], ALONG, 6);
}

export function Warehouse(props: StopProps) {
  const p = usePalette(), solid = useSurface();
  const signs = useMemo<Sign[]>(() => [
    { text: "LEAF WAREHOUSE", pos: [6, 4.25, z1 + 0.1], h: 0.52, color: p.night ? "#ffffff" : p.trim },
    ...DOCKS.map((d, i): Sign => ({ text: String(i + 1), pos: [d, 2.72, z1 + 0.24], h: 0.3, color: "#ffffff", plate: p.trim })),
  ], [p]);
  const floor = useMemo<Sign[]>(() => HALLS.map((h, i): Sign => ({ text: h.name, pos: ([[8.75, 0.115, -6.6], [-2.35, 0.115, 4.6], [-8.4, 0.115, 1.35]] as const)[i]!, turn: i < 2 ? Math.PI / 2 : 0, h: i < 2 ? 0.5 : 0.6, flat: true, color: p.night ? p.roadLine : p.trim })), [p]);
  return <>
    <Built draw={base} material={solid} />
    <Lid active={props.active} draw={lid} signs={signs} solid={solid} models={INTERIOR} inside={<><Signs items={floor} /><WarehouseInterior {...props} solid={solid} /></>} />
  </>;
}
