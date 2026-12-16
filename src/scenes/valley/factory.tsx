"use client";
import { useMemo, useState } from "react";
import { Color, type MeshLambertMaterial } from "three";
import type { LineView } from "@/lib/contracts";
import { pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Copies, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import type { Mason } from "./build-mason";
import { Built, Signs, Steam, Target, useBuilt, useSurface, type Sign } from "./build-parts";
import { airUnit, bollard, boxTruck, canopy, car, dockDoor, gutter, lampPost, pallet, worker } from "./build-props";
import { usePalette, type Palette } from "./palette";
import type { StopProps } from "./types";

/** Production hall: three equal bays, fronts at HZ. */
const BAY = 7.6, HX = -6.4, HX1 = HX + BAY * 3, HZ = 2.2, HB = -12, HH = 5.6, bayX = (i: number) => HX + BAY * (i + 0.5);
const IDS = ["L1", "L2", "L3"] as const;
const OX = -20.4, OX1 = -7.2, OZ = 4.4, OB = -4.6, OH = 6.9;

function hall(k: Mason) {
  const cx = (HX + HX1) / 2, cz = (HZ + HB) / 2, w = HX1 - HX, d = HZ - HB;
  k.box("concrete", [w + 0.5, 0.2, d + 0.5], [cx, 0.06, cz], 0.02).box("panel", [w, HH, d], [cx, HH / 2 + 0.1, cz], 0.02);
  k.box("concrete", [w + 0.06, 0.7, d + 0.06], [cx, 0.4, cz], 0.02).box("membrane", [w - 0.5, 0.06, d - 0.5], [cx, HH + 0.12, cz], 0);
  // Parapet with a metal cap.
  for (const s of [-1, 1]) k.box("panelAlt", [w + 0.1, 0.7, 0.24], [cx, HH + 0.35, cz + (s * d) / 2], 0.02).box("trim", [w + 0.16, 0.08, 0.32], [cx, HH + 0.73, cz + (s * d) / 2], 0.01).box("panelAlt", [0.24, 0.7, d + 0.1], [cx + (s * w) / 2, HH + 0.35, cz], 0.02).box("trim", [0.32, 0.08, d + 0.16], [cx + (s * w) / 2, HH + 0.73, cz], 0.01);
  for (let i = 0; i < 3; i++) {
    const x = bayX(i);
    // Each bay: ribbed cladding panel, ribbon window, roller door, side window, lamp.
    k.box("sheetAlt", [BAY - 0.9, 2.4, 0.14], [x, 4.2, HZ + 0.02], 0).panes(BAY - 1.8, 0.8, [x, 4.95, HZ + 0.11], 10, 1);
    dockDoor(k, x - 1.6, HZ, 2.2, 2.45, "door"); canopy(k, x - 1.6, 2.95, HZ, 3, 1.2);
    k.panes(2.8, 1.5, [x + 1.9, 1.75, HZ + 0.06], 5, 2).box("trim", [3, 0.08, 0.3], [x + 1.9, 2.6, HZ + 0.14], 0.01);
    for (const s of [-3.3, 0]) bollard(k, x + s, HZ + 1.3);
    // Rooflights, air units and fan boxes.
    for (let r = 0; r < 3; r++) k.box("galv", [4.8, 0.22, 0.9], [x - 0.6, HH + 0.2, -1.6 - r * 3.9], 0.02).box("skylight", [4.6, 0.08, 0.72], [x - 0.6, HH + 0.33, -1.6 - r * 3.9], 0.02);
    airUnit(k, x - 0.6, HH + 0.14, -3.5, 3, 1.5, 3); airUnit(k, x + 2.7, HH + 0.14, -8.6, 1.5, 1.7, 1);
    k.pipe("duct", 0.28, [[x + 0.9, HH + 0.75, -3.5], [x + 2.7, HH + 0.75, -3.5], [x + 2.7, HH + 0.75, -7.6]], 12).cyl("galv", 0.2, 0.2, 1.6, [x - 3.2, HH + 0.9, -9.8], undefined, 12).cyl("galv", 0.08, 0.34, 0.18, [x - 3.2, HH + 1.8, -9.8], undefined, 12);
  }
  for (let i = 0; i <= 3; i++) k.box("trim", [0.42, HH + 0.7, 0.34], [HX + i * BAY + (i === 0 ? 0.2 : i === 3 ? -0.2 : 0), HH / 2 + 0.36, HZ + 0.1], 0.03);
  gutter(k, HX, HX1, HH - 0.02, HZ + 0.3, 3);
  // Side and back walls.
  k.at([HX1, 0, cz], Math.PI / 2, (t) => { t.box("sheetAlt", [d - 0.6, 2.4, 0.1], [0, 4.2, 0.01], 0).panes(d - 5, 0.8, [1.5, 4.9, 0.07], 12, 1); for (const x of [-2.6, 0.6]) dockDoor(t, x, 0, 2, 2.4, "doorBlue", x > 0 ? 0.6 : 0); canopy(t, -1, 3, 0, 5.6, 1.4); t.box("trim", [1, 2, 0.1], [4.4, 1.1, 0.04], 0.02); });
  k.at([cx, 0, HB], Math.PI, (t) => t.panes(w - 4, 0.8, [0, 4.6, 0.04], 22, 1));
}
function office(k: Mason) {
  const cx = (OX + OX1) / 2, cz = (OZ + OB) / 2, w = OX1 - OX, d = OZ - OB, floor = OH / 3;
  k.box("concrete", [w + 0.8, 0.24, d + 0.8], [cx, 0.06, cz], 0.03).box("panel", [w, OH, d], [cx, OH / 2 + 0.15, cz], 0.03);
  for (let f = 0; f < 3; f++) {
    const y = 0.2 + floor * (f + 0.52);
    k.panes(w - 0.9, floor - 0.62, [cx, y, OZ + 0.04], 12, 1).at([OX, 0, cz], -Math.PI / 2, (t) => t.panes(d - 0.9, floor - 0.62, [0, y, 0.04], 8, 1)).at([OX1, 0, cz], Math.PI / 2, (t) => t.panes(d - 0.9, floor - 0.62, [0, y, 0.04], 8, 1));
    k.box("white", [w + 0.24, 0.2, d + 0.24], [cx, 0.2 + floor * (f + 1), cz], 0.03);
  }
  // Vertical fins on the front and a glazed stair tower at the corner.
  for (let i = 0; i <= 12; i++) k.box("galv", [0.07, OH - 0.2, 0.34], [OX + 0.45 + (i * (w - 0.9)) / 12, OH / 2 + 0.2, OZ + 0.2], 0.01);
  k.box("panelAlt", [2.5, OH + 1.6, 2.5], [OX1 - 0.4, OH / 2 + 0.8, OZ - 0.7], 0.04).panes(1.8, OH - 0.2, [OX1 - 0.4, OH / 2 + 1, OZ + 0.57], 3, 6).at([OX1 + 0.85, 0, OZ - 0.7], Math.PI / 2, (t) => t.panes(1.6, 3.2, [0, 6.4, 0.04], 3, 3)).box("trim", [2.6, 0.12, 2.6], [OX1 - 0.4, OH + 1.62, OZ - 0.7], 0.02);
  k.box("membrane", [w - 0.4, 0.05, d - 0.4], [cx, OH + 0.33, cz], 0);
  for (const s of [-1, 1]) k.box("white", [w + 0.1, 0.45, 0.16], [cx, OH + 0.5, cz + (s * d) / 2], 0.02).box("white", [0.16, 0.45, d + 0.1], [cx + (s * w) / 2, OH + 0.5, cz], 0.02);
  airUnit(k, cx - 3, OH + 0.3, cz - 1, 2.2, 1.4, 2); airUnit(k, cx + 0.6, OH + 0.3, cz - 1, 2.2, 1.4, 2);
  // Roof solar panels.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) k.box("solar", [1.6, 0.05, 0.85], [OX + 2 + i * 1.7, OH + 0.6, cz + 1.3 + j * 1.25], 0, [0.28, 0, 0]);
  // Entrance: canopy on posts, glass doors, steps and planters.
  const ex = cx - 1;
  k.box("white", [4.6, 0.22, 2.3], [ex, 2.6, OZ + 1.15], 0.05).box("trim", [4.64, 0.08, 2.34], [ex, 2.48, OZ + 1.15], 0.02).box("lamp", [3.6, 0.03, 0.3], [ex, 2.43, OZ + 1.2], 0);
  for (const s of [-2, 2]) k.cyl("galv", 0.08, 0.08, 2.45, [ex + s, 1.25, OZ + 2.05], undefined, 10);
  k.panes(2.2, 2, [ex, 1.25, OZ + 0.42], 4, 1).box("trim", [2.5, 2.3, 0.3], [ex, 1.25, OZ + 0.22], 0.03).box("concrete", [5, 0.14, 2.8], [ex, 0.07, OZ + 1.4], 0.02).box("concrete", [5.6, 0.07, 3.3], [ex, 0.035, OZ + 1.5], 0.01);
  for (const s of [-4.4, 4.2]) k.box("concrete", [3, 0.36, 0.8], [ex + s, 0.18, OZ + 1.3], 0.03).box("hedge", [2.8, 0.55, 0.62], [ex + s, 0.6, OZ + 1.3], 0.12);
}
/** Primary processing tower, stacks and the pipe bridge into the hall. */
function tower(k: Mason) {
  const x = -14.2, z = -9.6;
  k.box("concrete", [8.4, 0.8, 6.4], [x, 0.4, z], 0.02).box("sheetAlt", [8.2, 9.6, 6.2], [x, 5.1, z], 0.03).box("trim", [8.4, 0.22, 6.4], [x, 9.95, z], 0.03).box("membrane", [8, 0.05, 6], [x, 10.08, z], 0);
  for (const y of [5.6, 8.2]) k.panes(6.8, 0.9, [x, y, z + 3.14], 9, 1).at([x + 4.1, 0, z], Math.PI / 2, (t) => t.panes(4.8, 0.9, [0, y, 0.05], 6, 1)).at([x - 4.1, 0, z], -Math.PI / 2, (t) => t.panes(4.8, 0.9, [0, y, 0.05], 6, 1));
  k.box("sheetGreen", [8.22, 0.6, 6.22], [x, 9.3, z], 0);
  k.box("panelAlt", [2.6, 1.8, 2.4], [x - 2, 10.9, z - 0.8], 0.04).box("trim", [2.7, 0.1, 2.5], [x - 2, 11.85, z - 0.8], 0.01); airUnit(k, x + 1.6, 10.1, z + 1, 2.4, 1.5, 2);
  // External stair on the right face.
  for (let i = 0; i < 4; i++) { k.box("mesh", [1, 0.05, 4.4], [x + 4.7, 1.9 + i * 2, z], 0).box("trim", [0.05, 0.05, 4.4], [x + 5.2, 2.6 + i * 2, z], 0).box("trim", [0.9, 0.07, 2.7], [x + 4.7, 0.95 + i * 2, z], 0, [i % 2 ? 0.8 : -0.8, 0, 0]); }
  for (const dz of [-2.2, 2.2]) k.box("trim", [0.1, 8, 0.1], [x + 5.15, 4, z + dz], 0);
  for (const [sx, sz, h] of [[-8.3, -13.4, 14], [-7.1, -13.4, 12.6]] as const) { k.box("concrete", [1, 0.6, 1], [sx, 0.3, sz], 0.03).cyl("galv", 0.3, 0.42, h, [sx, h / 2, sz], undefined, 20).cyl("red", 0.33, 0.33, 0.5, [sx, h - 1, sz], undefined, 20, true).cyl("red", 0.35, 0.35, 0.5, [sx, h - 2.4, sz], undefined, 20, true).cyl("trim", 0.36, 0.36, 0.14, [sx, h, sz], undefined, 20); }
  k.box("trim", [1.6, 0.06, 0.06], [-7.7, 8, -13.4], 0);
  // Covered bridge carrying cut filler to the hall roof.
  k.box("sheet", [5.6, 1.1, 1.1], [-7.8, 7.3, -7.4], 0.02).box("trim", [5.7, 0.08, 1.24], [-7.8, 7.9, -7.4], 0.01).panes(4.4, 0.4, [-7.8, 7.4, -6.83], 6, 1).box("sheet", [1.3, 1.9, 1.3], [-5.3, 6.9, -7.4], 0.02).box("trim", [1.4, 0.08, 1.4], [-5.3, 7.9, -7.4], 0.01);
}
function grounds(k: Mason) {
  const paint = (x: number, z: number, w: number, d: number) => k.box("paint", [w, 0.01, d], [x, 0.075, z], 0);
  // Asphalt forecourt and parking, with bays.
  k.box("asphalt", [43, 0.07, 10.6], [0, 0.035, 10], 0).box("asphalt", [4.6, 0.07, 17], [19.9, 0.035, -2.4], 0);
  for (let i = 0; i <= 8; i++) paint(-19.6 + i * 1.5, 11.3, 0.07, 2.9);
  for (let i = 0; i < 9; i++) paint(-3 + i * 2.6, 9.8, 1.3, 0.08);
  for (let i = 0; i < 3; i++) k.box("hazard", [2.2, 0.012, 0.3], [bayX(i) - 1.6, 0.075, HZ + 2], 0);
  k.at([HX1 + 3.2, 0.07, -5.5], 0, (t) => boxTruck(t, "red"));
  // Sprinkler tank with pump house.
  k.cyl("concrete", 1.95, 1.95, 0.3, [20, 0.15, -13.2], undefined, 28).cyl("duct", 1.75, 1.75, 4.6, [20, 2.6, -13.2], undefined, 32).cyl("roof", 0.2, 1.85, 0.5, [20, 5.15, -13.2], undefined, 32).cyl("red", 1.77, 1.77, 0.4, [20, 4.2, -13.2], undefined, 32, true);
  k.box("brick", [1.6, 1.7, 1.3], [17.2, 0.85, -13.6], 0).box("roof", [1.8, 0.1, 1.5], [17.2, 1.75, -13.6], 0.02).box("red", [0.7, 1.3, 0.04], [17.2, 0.7, -12.94], 0).pipe("red", 0.1, [[18, 0.6, -13.5], [18.5, 0.6, -13.4]], 8);
  // Gatehouse, barrier and fence.
  k.box("brick", [1.9, 0.9, 1.9], [2.2, 0.5, 13.2], 0).box("panel", [1.8, 1.9, 1.8], [2.2, 1, 13.2], 0.02).box("trim", [2.7, 0.14, 2.7], [2.2, 2.02, 13.2], 0.03);
  for (const [dx, dz, t] of [[0, 0.92, 0], [0.92, 0, Math.PI / 2], [-0.92, 0, -Math.PI / 2], [0, -0.92, Math.PI]] as const) k.panes(1.5, 0.75, [2.2 + dx, 1.45, 13.2 + dz], 2, 1, t);
  k.box("yellow", [0.3, 0.9, 0.3], [3.9, 0.5, 13.2], 0.03).box("white", [4.2, 0.1, 0.07], [6, 0.86, 13.2], 0.01); for (let i = 0; i < 4; i++) k.box("red", [0.5, 0.105, 0.075], [4.6 + i * 1, 0.86, 13.2], 0);
  const fence = (a: number, b: number) => { const n = Math.round((b - a) / 1.9); k.box("mesh", [b - a, 1, 0.02], [(a + b) / 2, 0.62, 15.1], 0); for (let i = 0; i <= n; i++) k.box("trim", [0.06, 1.25, 0.06], [a + ((b - a) * i) / n, 0.62, 15.1], 0); };
  fence(-20.8, 1); fence(8.4, 21.4);
  k.box("hedge", [14, 0.6, 0.7], [-13, 0.32, 13.8], 0.14).box("hedge", [10, 0.6, 0.7], [15.5, 0.32, 14.2], 0.14);
  // Company sign by the gate, flagpoles.
  k.box("concrete", [4, 0.35, 0.5], [-2.2, 0.18, 13.9], 0.03).box("trim", [3.8, 1.1, 0.2], [-2.2, 0.9, 13.9], 0.03);
  for (const x of [-7.6, -6.6, -5.6]) k.cyl("galv", 0.03, 0.05, 5.4, [x, 2.7, 7.4], undefined, 8);
  for (const [x, m] of [[-7.6, "green"], [-6.6, "accent"], [-5.6, "white"]] as const) k.box(m, [0.82, 0.5, 0.02], [x + 0.44, 5, 7.4], 0);
  for (const [x, z, t] of [[-20.6, 8.6, Math.PI / 2], [-4.4, 12.9, Math.PI], [11.6, 13.2, Math.PI], [21.2, 6.4, -Math.PI / 2], [21.6, -8.8, -Math.PI / 2]] as const) lampPost(k, x, z, 5, t);
  for (const [x, z, n] of [[bayX(0) + 2.6, HZ + 0.9, 3], [bayX(2) + 2.4, HZ + 0.9, 2]] as const) { pallet(k, x, 0.07, z); for (let i = 0; i < n; i++) k.box("carton", [0.7, 0.4, 0.66], [x, 0.4 + i * 0.41, z], 0.02); }
  worker(k, bayX(1) + 1, 0.07, HZ + 2.6, 2); worker(k, -12.4, 0.07, 8.4, 1); worker(k, -11.9, 0.07, 8.7, -2.2);
}
const all = (k: Mason) => { hall(k); office(k); tower(k); grounds(k); };
const CARS = (p: Palette): Item[] => [[0, "#c8ccd0"], [1, "#7c2f2a"], [2, "#2f3b4c"], [4, "#e9e9e4"], [5, "#3a6ea5"], [7, "#5b6168"]].map(([slot, c]) => ({ pos: [-18.85 + (slot as number) * 1.5, 0.07, 11.3] as const, rot: [0, (slot as number) % 2 ? Math.PI / 2 : -Math.PI / 2, 0] as const, color: new Color(c as string).multiplyScalar(p.night ? 0.8 : 1) }));
const STACKS: [number, number, number][] = [[-8.3, 14.1, -13.4], [-7.1, 12.7, -13.4]];

/* ── Line bays ───────────────────────────────────────────── */
const beacon = (k: Mason) => { k.cyl("trim", 0.13, 0.16, 0.16, [0, 0, 0], undefined, 12).cyl("tint", 0.12, 0.12, 0.24, [0, 0.2, 0], undefined, 12).ball("tint", 0.12, [0, 0.32, 0], 0.7, true, 12); };
const frame = (k: Mason) => {
  const w = BAY - 0.36, h = HH + 0.5;
  k.box("tint", [w, 0.12, 0.1], [0, h, 0], 0.02); for (const s of [-1, 1]) k.box("tint", [0.12, h, 0.1], [(s * w) / 2, h / 2, 0], 0.02);
  k.box("tint", [w, 0.02, 0.14], [0, 0.09, 2.9], 0); for (const s of [-1, 1]) k.box("tint", [0.14, 0.02, 2.9], [(s * w) / 2, 0.09, 1.45], 0);
};
function Bays({ lines, item, onItem, solid, night }: { lines: LineView[]; item: string | null; onItem: StopProps["onItem"]; solid: MeshLambertMaterial; night: boolean }) {
  const t = useTokens(), [hover, setHover] = useState<string | null>(null);
  const light = useBuilt(beacon), outline = useBuilt(frame);
  const beacons = useMemo<Item[]>(() => IDS.map((id, i) => {
    const s = lines.find((l) => l.id === id)?.status;
    // Only a line over its limit glows.
    return { pos: [bayX(i) + 0.15, HH + 0.85, HZ + 0.05], scale: [1.5, 1.5, 1.5], color: s === "bad" ? new Color(t["bad-mark"]).multiplyScalar(night ? 3 : 1.4) : new Color(s === "warn" ? t["warn-mark"] : s === "good" ? t["good-mark"] : t["line-strong"]) };
  }), [lines, t, night]);
  const frames = useMemo<Item[]>(() => IDS.flatMap((id, i) => (id === item || id === hover ? [{ pos: [bayX(i), 0, HZ + 0.42] as const, color: new Color(t.accent).multiplyScalar(id === item ? (night ? 2.4 : 1.6) : 0.9) }] : [])), [item, hover, t, night]);
  return <>
    <Copies items={beacons} geometry={light} castShadow={false}><primitive object={solid} attach="material" /></Copies>
    <Copies items={frames} geometry={outline} castShadow={false}><primitive object={solid} attach="material" /></Copies>
    {IDS.map((id, i) => <Target key={id} at={[bayX(i), 3, (HZ + HB) / 2 + 1]} size={[BAY, 6.4, HZ - HB + 2]} onPick={() => onItem(id === item ? null : id)} onHover={(on) => setHover((h) => (on ? id : h === id ? null : h))} />)}
    {IDS.map((id, i) => {
      const l = lines.find((x) => x.id === id);
      return l && <Label key={id} position={[bayX(i), HH + 2.9, HZ]} interactive priority={id === item ? 4 : l.status === "bad" ? 3 : 2}>
        <button type="button" tabIndex={-1} onClick={() => onItem(id === item ? null : id)} className="block text-left">
          <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold"><span className="size-2 rounded-full" style={{ background: l.status === "bad" ? t["bad-mark"] : l.status === "warn" ? t["warn-mark"] : l.status === "good" ? t["good-mark"] : t["line-strong"] }} aria-hidden />{l.name}, {pct(l.wastePct)} waste</span>
          <span className="block whitespace-nowrap text-ink-2">{l.statusLabel}</span>
        </button></Label>;
    })}
  </>;
}

export function Factory({ active, item, onItem, data }: StopProps) {
  const p = usePalette(), solid = useSurface(), cars = useBuilt(car);
  const parked = useMemo(() => CARS(p), [p]);
  const signs = useMemo<Sign[]>(() => [
    ...IDS.map((_, i): Sign => ({ text: `Line ${i + 1}`, pos: [bayX(i) + 1.9, 3.5, HZ + 0.13], h: 0.62, color: "#ffffff", plate: p.night ? "#3d5bd0" : p.accent })),
    { text: "FACTORY A", pos: [OX + 3.6, OH + 0.75, OZ + 0.45], h: 0.8, color: p.night ? "#ffffff" : p.trim }, { text: "Factory A", pos: [-2.2, 0.93, 14.02], h: 0.42, color: "#ffffff" },
  ], [p]);
  return <>
    <Built draw={all} material={solid} />
    <Copies items={parked} geometry={cars}><primitive object={solid} attach="material" /></Copies>
    <Signs items={signs} lit={p.night ? 0.7 : 0} />
    {active && <Steam from={STACKS} p={p} />}
    {active && <Bays lines={data.lines ?? NONE} item={item} onItem={onItem} solid={solid} night={p.night} />}
  </>;
}
const NONE: LineView[] = [];
