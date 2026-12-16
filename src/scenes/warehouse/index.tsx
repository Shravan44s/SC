"use client";
import { useMemo, useState } from "react";
import { Color, type MeshLambertMaterial } from "three";
import type { LotAgeing } from "@/lib/contracts";
import { mt } from "@/lib/format";
import { useTokens, type Tokens } from "@/lib/tokens";
import { Copies, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import type { Mason } from "@/scenes/valley/build-mason";
import { Built, Signs, Target, useBuilt, type Sign } from "@/scenes/valley/build-parts";
import { forklift, pallet, worker } from "@/scenes/valley/build-props";
import { usePalette } from "@/scenes/valley/palette";
import type { StopProps } from "@/scenes/valley/types";
import { CASE, HALLS, RACK, SHELL, placeLots, rackZ, type PlacedLot } from "./layout";

const FLOOR = 0.1, NONE: LotAgeing[] = [];
/** Instances always carry a colour, so they share one compiled shader with the rest of the valley. */
const WHITE = new Color(1, 1, 1);

function racks(k: Mason) {
  for (const h of HALLS) {
    if (!h.bays) continue;
    const width = h.bays * RACK.bayW, left = h.x - width / 2, top = RACK.levels * RACK.levelH + 0.05;
    for (let a = 1; a <= h.aisles; a++) {
      const z = rackZ(h, a);
      for (let b = 0; b <= h.bays; b++) {
        const x = left + b * RACK.bayW;
        for (const s of [-1, 1]) k.box("rackBlue", [0.08, top, 0.07], [x, top / 2 + FLOOR, z + (s * RACK.depth) / 2], 0).box("yellow", [0.12, 0.36, 0.1], [x, 0.28, z + (s * RACK.depth) / 2], 0);
        // Cross bracing on the end frames.
        for (let l = 0; l < 3; l++) k.box("rackBlue", [0.035, 0.035, RACK.depth * 1.12], [x, 0.6 + l * 0.85, z], 0, [l % 2 ? 0.45 : -0.45, 0, 0]);
      }
      for (let l = 0; l < RACK.levels; l++) {
        const y = 0.17 + l * RACK.levelH;
        for (const s of [-1, 1]) k.box("rackBeam", [width, 0.09, 0.05], [h.x, y, z + (s * RACK.depth) / 2], 0);
        for (let b = 0; b < h.bays; b++) for (let i = 0; i < 6; i++) k.box("trim", [0.05, 0.025, RACK.depth - 0.08], [left + (b + (i + 0.5) / 6) * RACK.bayW, y + 0.035, z], 0);
      }
    }
  }
}
function fittings(k: Mason) {
  const line = (x: number, z: number, w: number, d: number) => k.box("paint", [w, 0.008, d], [x, FLOOR + 0.004, z], 0);
  const { x1, z0 } = SHELL, [a, b, r] = HALLS as [typeof HALLS[0], typeof HALLS[0], typeof HALLS[0]];
  // Walkway lines each side of every aisle.
  for (const h of [a, b]) for (let i = 1; i <= h.aisles; i++) for (const s of [-1, 1]) line(h.x, rackZ(h, i) + s * (RACK.depth / 2 + 0.16), h.bays * RACK.bayW, 0.06);
  for (const x of [9.2, 11.6]) line(x, -6.6, 0.07, 12.4);
  for (const z of [b.z - 3.55, b.z + 3.3]) line(r.x, z, r.w - 0.6, 0.07);
  for (const z of [-11.4, -6.2]) k.box("paint", [0.1, 0.008, 0.9], [10.4, FLOOR + 0.004, z], 0).box("paint", [0.1, 0.008, 0.45], [10.26, FLOOR + 0.004, z + 0.34], 0, [0, 0.75, 0]).box("paint", [0.1, 0.008, 0.45], [10.54, FLOOR + 0.004, z + 0.34], 0, [0, -0.75, 0]);
  // Low wall between the two stores.
  k.box("brick", [b.w + 0.6, 0.85, 0.2], [b.x, 0.52, 0.55], 0).box("concrete", [b.w + 0.64, 0.06, 0.26], [b.x, 0.97, 0.55], 0.01);

  // Forklifts, hand pallet truck and people.
  k.at([10.4, FLOOR, -2.2], Math.PI / 2 + 0.25, (t) => forklift(t, true));
  k.at([-3.2, FLOOR, 1.5], 0.3, (t) => forklift(t));
  worker(k, 12.6, FLOOR, -5.4, Math.PI); worker(k, -8.4, FLOOR, 4, 2.4); worker(k, 4.6, FLOOR, -0.35, 0.4); worker(k, 9.4, FLOOR, -9.4, 1);

  // Hygrometer posts: mast, sensor head and a small screen, beside each aisle end.
  for (const [x, z] of [[8.5, -3.6], [8.5, -9.5], [-14, -6.55], [-2.6, 5.05], [-8.4, 7.4], [-4.7, -0.6]] as const) {
    k.cyl("yellow", 0.16, 0.18, 0.06, [x, FLOOR + 0.03, z], undefined, 12).cyl("galv", 0.03, 0.03, 1.9, [x, 1.05, z], undefined, 8).box("white", [0.26, 0.36, 0.12], [x, 1.85, z], 0.03).box("screen", [0.18, 0.12, 0.01], [x, 1.91, z + 0.064], 0).cyl("white", 0.07, 0.07, 0.2, [x, 2.13, z], undefined, 10).box("green", [0.05, 0.03, 0.01], [x, 1.76, z + 0.064], 0);
  }
  // Room humidifiers.
  for (const [x, z] of [[13.5, -5], [-13.6, 0.6]] as const) k.box("white", [0.8, 1.5, 0.7], [x, 0.85, z], 0.06).box("door", [0.03, 0.9, 0.5], [x - 0.41, 0.8, z], 0).cyl("duct", 0.2, 0.2, 0.4, [x, 1.8, z], undefined, 12).box("screen", [0.02, 0.1, 0.2], [x - 0.41, 1.42, z], 0);
  // Circulation duct high on the back wall, with outlets.
  k.cyl("duct", 0.34, 0.34, 27.6, [0, 4.35, z0 + 0.62], [0, 0, Math.PI / 2], 16);
  for (let i = 0; i < 9; i++) k.box("trim", [0.5, 0.14, 0.2], [-12.4 + i * 3.1, 4.08, z0 + 0.8], 0.01, [-0.6, 0, 0]);

  // Sampling bench with one open case of cured leaf.
  k.at([12.9, FLOOR, -8.6], -Math.PI / 2, (t) => {
    t.box("steel", [2.2, 0.06, 0.8], [0, 0.62, 0], 0.01);
    for (const x of [-1, 1]) for (const z of [-0.34, 0.34]) t.box("trim", [0.05, 0.6, 0.05], [x, 0.3, z], 0);
    t.box("white", [0.5, 0.12, 0.4], [-0.75, 0.71, 0], 0.02).box("screen", [0.22, 0.1, 0.01], [-0.75, 0.83, 0.1], 0, [-0.5, 0, 0]).ball("leaf", 0.2, [-0.75, 0.78, -0.04], 0.5, true);
    for (const [x, z, t2] of [[0.1, 0, 0.3], [0.45, 0.1, -0.5], [0.75, -0.08, 0.9]] as const) t.box("leaf", [0.42, 0.018, 0.17], [x, 0.665, z], 0, [0, t2, 0]);
    t.box("lamp", [1.6, 0.04, 0.08], [0, 1.7, -0.3], 0).box("trim", [1.7, 0.05, 0.14], [0, 1.74, -0.3], 0);
    for (const x of [-0.95, 0.95]) t.box("trim", [0.04, 1.1, 0.04], [x, 1.18, -0.36], 0);
  });
  k.at([10.9, FLOOR, -9.2], -0.5, (t) => {
    pallet(t, 0, 0, 0, 1, 0.9);
    for (const s of [-1, 1]) t.box("kraft", [0.9, 0.62, 0.03], [0, 0.42, s * 0.385], 0).box("kraft", [0.03, 0.62, 0.76], [s * 0.44, 0.42, 0], 0).box("kraft", [0.9, 0.03, 0.34], [0, 0.7, s * 0.53], 0, [s * 0.5, 0, 0]).box("kraft", [0.34, 0.03, 0.74], [s * 0.58, 0.7, 0], 0, [0, 0, s * -0.5]);
    t.box("leaf", [0.84, 0.5, 0.72], [0, 0.38, 0], 0);
    for (let i = 0; i < 26; i++) t.box(i % 3 ? "leaf" : "leafDeep", [0.36, 0.02, 0.13], [Math.sin(i * 2.4) * 0.26, 0.65 + (i % 5) * 0.022, Math.cos(i * 3.7) * 0.2], 0, [Math.sin(i) * 0.35, i * 1.9, Math.cos(i * 1.3) * 0.35]);
  });
  // Empty pallets and fire points.
  for (const [x, z, c] of [[13.3, -11.9, 9], [12.1, -11.9, 6], [-13.4, 7.4, 6], [10.2, -12.2, 4]] as const) for (let y = 0; y < c; y++) pallet(k, x, FLOOR + y * 0.115, z);
  for (const [x, z] of [[-14.15, -2.4], [-14.15, 3.4], [2.2, z0 + 0.4]] as const) k.cyl("red", 0.09, 0.09, 0.42, [x, 0.75, z], undefined, 10).box("red", [0.04, 0.5, 0.36], [x - 0.12, 1.5, z], 0.01);
  // Supervisor's cabin in the corner by the docks.
  k.box("panel", [0.08, 1.9, 2], [x1 - 2.6, 1.05, -1.9], 0.01).box("trim", [2.5, 0.08, 2.1], [x1 - 1.4, 2.02, -1.9], 0.01);
  k.panes(1.5, 0.8, [x1 - 2.66, 1.35, -1.9], 3, 1, -Math.PI / 2).panes(2.2, 0.8, [x1 - 1.4, 1.35, -0.88], 4, 1).box("panel", [2.4, 0.9, 0.08], [x1 - 1.4, 0.5, -0.92], 0.01);
  k.box("galv", [0.5, 0.4, 0.5], [x1 - 1.4, 2.28, -1.9], 0.03);
  for (const x of [-10.85, -5.95]) for (const z of [2.65, 5.75]) for (const dx of [-0.8, 0.8]) pallet(k, x + dx, FLOOR, z, 1.55, 2.4);
}

/* ── Stock ───────────────────────────────────────────────── */
const statusOf = (l: LotAgeing) => (l.offGrade ? "Off-grade" : l.statusLabel);
const markOf = (t: Tokens, l: LotAgeing) => (l.offGrade ? t["line-strong"] : l.status === "bad" ? t["bad-mark"] : l.status === "warn" ? t["warn-mark"] : l.status === "good" ? t["good-mark"] : t["leaf-deep"]);
const caseShape = (k: Mason) => { k.box("blank", [CASE.w, CASE.h, CASE.d], [0, 0, 0], 0); };
/** Wrap around the case carrying the status colour. */
const bandShape = (k: Mason) => { k.box("tint", [CASE.w + 0.014, 0.12, CASE.d + 0.014], [0, 0.1, 0], 0); };
const strapShape = (k: Mason) => { for (const s of [-1, 1]) k.box("dark", [0.04, CASE.h + 0.02, CASE.d + 0.02], [s * 0.2, 0, 0], 0); };
const baleShape = (k: Mason) => { k.box("leaf", [0.6, 0.41, 0.56], [0, 0, 0], 0.07); for (const s of [-1, 1]) k.box("kraft", [0.045, 0.424, 0.574], [s * 0.15, 0, 0], 0); };

function Stock({ lots, placed, hover, selected, trace, solid }: { lots: LotAgeing[]; placed: Map<string, PlacedLot>; hover: string | null; selected: string | null; trace: ReadonlySet<string> | null; solid: MeshLambertMaterial }) {
  const t = useTokens(), p = usePalette();
  const box = useBuilt(caseShape), band = useBuilt(bandShape), strap = useBuilt(strapShape), bale = useBuilt(baleShape);
  const { cases, bales, bands, straps } = useMemo(() => {
    const cases: Item[] = [], bales: Item[] = [], bands: Item[] = [], straps: Item[] = [];
    const kraft = new Color(p.cured).lerp(new Color(p.wall), 0.34), floor = new Color(p.concrete), trail = new Color(p.trail);
    for (const l of lots) {
      const at = placed.get(l.id);
      if (!at) continue;
      const lit = trace?.has(l.id), away = trace ? !lit : !!selected && selected !== l.id, lift = hover === l.id ? 1.18 : 1;
      const status = new Color(markOf(t, l));
      // Colours above 1 glow in the shared surface shader.
      const wrap = lit ? trail.clone().multiplyScalar(p.night ? 2.2 : 1.7) : status.clone().multiplyScalar(p.night ? 1.25 : 1);
      if (away) wrap.lerp(floor, trace ? 0.7 : 0.45);
      at.cases.forEach((pos, i) => {
        const vary = (0.9 + ((i * 37) % 13) / 62) * lift, rot = [0, (((i * 29) % 7) - 3) * 0.009, 0] as const;
        const c = at.shape === "case" ? kraft.clone() : new Color(1, 1, 1);
        // A hint of the status reaches the card, so a lot still reads from far away.
        if (at.shape === "case" && !l.offGrade) c.lerp(status, l.status === "bad" ? 0.2 : 0.07);
        if (lit) c.lerp(trail, 0.6).multiplyScalar(1.15);
        if (away) c.lerp(floor, trace ? 0.55 : 0.32);
        c.multiplyScalar(vary);
        (at.shape === "case" ? cases : bales).push({ pos, rot, color: c });
        if (at.shape === "case") bands.push({ pos, rot, color: wrap });
        if (l.offGrade) straps.push({ pos, rot, color: WHITE });
      });
    }
    return { cases, bales, bands, straps };
  }, [lots, placed, t, p, selected, hover, trace]);
  const look = <primitive object={solid} attach="material" />;
  return <>
    <Copies items={cases} geometry={box}>{look}</Copies>
    <Copies items={bales} geometry={bale}>{look}</Copies>
    <Copies items={bands} geometry={band} castShadow={false}>{look}</Copies>
    <Copies items={straps} geometry={strap} castShadow={false}>{look}</Copies>
  </>;
}
const bar = (k: Mason) => { k.box("tint", [1, 1, 1], [0, 0, 0], 0); };
/** Bright frame around the selected lot. */
function Outline({ lot, solid }: { lot: PlacedLot; solid: MeshLambertMaterial }) {
  const t = useTokens();
  const items = useMemo<Item[]>(() => {
    const s = lot.size, r = 0.06, color = new Color(t.accent).multiplyScalar(t.dark ? 2.4 : 1.5), out: Item[] = [];
    for (let a = 0; a < 3; a++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const scale: [number, number, number] = [r, r, r], pos: [number, number, number] = [...lot.centre], b = (a + 1) % 3, c = (a + 2) % 3;
      scale[a] = s[a]! + r; pos[b] = pos[b]! + (i * s[b]!) / 2; pos[c] = pos[c]! + (j * s[c]!) / 2;
      out.push({ pos, scale, color });
    }
    return out;
  }, [lot, t]);
  return <Copies items={items} geometry={useBuilt(bar)} castShadow={false}><primitive object={solid} attach="material" /></Copies>;
}
/** Every model in here, for building ahead of the first visit. */
export const INTERIOR = [racks, fittings, caseShape, bandShape, strapShape, baleShape, bar];
function LotLabel({ lot, place, full }: { lot: LotAgeing; place: PlacedLot; full: boolean }) {
  const t = useTokens();
  return <Label priority={full ? 3 : 2} position={[place.centre[0], place.centre[1] + place.size[1] / 2 + (full ? 1.6 : 1.4), place.centre[2]]}>
    <p className="flex items-center gap-1.5 whitespace-nowrap font-semibold"><span className="size-2 shrink-0 rounded-full" style={{ background: markOf(t, lot) }} aria-hidden />{lot.id}, {mt(lot.currentKg)}</p>
    <p className="whitespace-nowrap">{statusOf(lot)}</p>
    {full && <p className="whitespace-nowrap text-ink-2">{lot.gradeName}{lot.daysLeft !== null && `, ${lot.daysLeft} days left`}</p>}
  </Label>;
}

/** Racks and every lot in the store. Stays mounted, unseen, while the roof is shut, so only `active` parts take the pointer. */
export default function WarehouseInterior({ item, onItem, trace, data, solid, active }: StopProps & { solid: MeshLambertMaterial }) {
  const t = useTokens(), p = usePalette();
  const [hover, setHover] = useState<string | null>(null);
  const lots = data.lots ?? NONE;
  const placed = useMemo(() => placeLots(lots), [lots]);
  const chosen = item ? placed.get(item) : undefined;
  const full = hover ?? (chosen ? item : null);
  // One plate per lot on its stack, coloured by status, so the store reads without hovering.
  const plates = useMemo<Sign[]>(() => lots.flatMap((l) => {
    const at = placed.get(l.id);
    return at ? [{ text: l.id, pos: [at.centre[0] - at.size[0] / 2 + 0.55, at.centre[1] + at.size[1] / 2 + 0.14, at.centre[2] + at.size[2] / 2 - 0.02], h: 0.2, color: "#ffffff", plate: l.offGrade ? p.trim : new Color(markOf(t, l)).multiplyScalar(0.8).getStyle() }] : [];
  }), [lots, placed, t, p]);
  const labelled = active ? lots.filter((l) => placed.has(l.id) && (l.id === full || l.id === item || (!item && !trace && !l.offGrade && l.status === "bad") || (!!trace?.has(l.id) && !item))) : NONE;
  return <>
    <Built draw={racks} material={solid} /><Built draw={fittings} material={solid} />
    <Stock lots={lots} placed={placed} hover={hover} selected={chosen ? item : null} trace={trace} solid={solid} />
    <Signs items={plates} lit={p.night ? 0.55 : 0.12} />
    {active && lots.map((l) => { const at = placed.get(l.id); return at && <Target key={l.id} at={at.centre} size={at.size} onPick={() => onItem(l.id === item ? null : l.id)} onHover={(on) => setHover((h) => (on ? l.id : h === l.id ? null : h))} />; })}
    {chosen && <Outline lot={chosen} solid={solid} />}
    {labelled.map((l) => <LotLabel key={l.id} lot={l} place={placed.get(l.id)!} full={l.id === full || l.id === item} />)}
  </>;
}
