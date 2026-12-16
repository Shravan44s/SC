"use client";
import { useMemo, useState } from "react";
import { Color } from "three";
import type { NetworkSite } from "@/lib/contracts";
import { useTokens } from "@/lib/tokens";
import { Copies, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import type { Mason, Mat } from "./build-mason";
import { Built, Signs, Target, useBuilt, useSurface, type Sign } from "./build-parts";
import { airUnit, bollard, canopy, dockDoor, forklift, gutter, lampPost, pallet, semi, worker } from "./build-props";
import { usePalette } from "./palette";
import type { StopProps } from "./types";

/** One dock per region, left to right. */
const IDS = ["MK-S", "MK-SE", "MK-NE"] as const, AT = [-8, 0, 8] as const;
const X0 = -13.4, X1 = 13.4, Z0 = -11, Z1 = -3.4, H = 4.6, W = X1 - X0, D = Z1 - Z0, CZ = (Z0 + Z1) / 2;

function depot(k: Mason) {
  k.box("concrete", [W + 0.5, 0.2, D + 0.5], [0, 0.06, CZ], 0.02).box("sheetAlt", [W, H, D], [0, H / 2 + 0.1, CZ], 0).box("concrete", [W + 0.1, 0.9, D + 0.1], [0, 0.5, CZ], 0.02).box("membrane", [W - 0.4, 0.06, D - 0.4], [0, H + 0.13, CZ], 0);
  for (const s of [-1, 1]) k.box("panel", [W + 0.2, 0.9, 0.26], [0, H + 0.1, CZ + (s * D) / 2], 0.02).box("trim", [W + 0.26, 0.08, 0.34], [0, H + 0.58, CZ + (s * D) / 2], 0.01).box("panel", [0.26, 0.9, D + 0.2], [(s * W) / 2, H + 0.1, CZ], 0.02).box("trim", [0.34, 0.08, D + 0.26], [(s * W) / 2, H + 0.58, CZ], 0.01);
  for (const x of AT) {
    dockDoor(k, x, Z1 + 0.02, 2.1, 2.6, "doorBlue", 0.9);
    // Dock shelter that seals around the trailer, and a wheel guide.
    for (const s of [-1, 1]) k.box("rubber", [0.3, 2.7, 0.5], [x + s * 1.15, 1.45, Z1 + 0.3], 0.04).box("yellow", [0.12, 0.2, 4.6], [x + s * 1.25, 0.12, Z1 + 3], 0.03);
    k.box("rubber", [2.6, 0.34, 0.55], [x, 2.92, Z1 + 0.32], 0.04);
    k.box("hazard", [2.4, 0.012, 0.3], [x, 0.075, 6.5], 0);
  }
  for (const x of [-11.6, -4, 4, 11.6]) k.panes(2, 0.8, [x, 3.3, Z1 + 0.05], 4, 1);
  for (const x of [-4, 4]) k.box("trim", [1, 2, 0.1], [x + 0.9, 1.1, Z1 + 0.06], 0.02).box("lamp", [0.3, 0.07, 0.14], [x + 0.9, 2.3, Z1 + 0.12], 0);
  canopy(k, 0, 3.95, Z1, W - 0.6, 1.9);
  gutter(k, X0, X1, H - 0.35, Z1 + 0.18, 4);
  for (let i = 0; i < 5; i++) k.box("galv", [1.5, 0.2, 3.4], [-10.4 + i * 5.2, H + 0.2, CZ], 0.02).box("skylight", [1.3, 0.08, 3.2], [-10.4 + i * 5.2, H + 0.33, CZ], 0.02);
  for (const x of [-7.8, 2.6, 7.8]) airUnit(k, x, H + 0.14, CZ - 1.2, 1.8, 1.4, 2);
  k.at([X1, 0, CZ], Math.PI / 2, (t) => t.panes(5, 0.8, [0, 3.3, 0.05], 8, 1).box("trim", [1, 2, 0.1], [2.4, 1.1, 0.06], 0.02)).at([X0, 0, CZ], -Math.PI / 2, (t) => t.panes(5, 0.8, [0, 3.3, 0.05], 8, 1));
  // Dispatch office on the right corner.
  k.box("panel", [3.2, 2.5, 2.6], [12.2, 1.3, -2.2], 0.03).box("trim", [3.5, 0.14, 2.9], [12.2, 2.62, -2.2], 0.02).panes(2.4, 1, [12.2, 1.6, -0.88], 4, 1).at([13.8, 0, -2.2], Math.PI / 2, (t) => t.panes(1.8, 1, [0, 1.6, 0.03], 3, 1));
}
function container(k: Mason, x: number, y: number, z: number, mat: Mat) {
  k.box(mat, [1.66, 1.6, 4], [x, y + 0.82, z], 0).box("trim", [1.56, 1.44, 0.03], [x, y + 0.82, z + 2.01], 0);
  for (const a of [-1, 1]) { for (const b of [-1, 1]) { k.box("trim", [0.12, 1.66, 0.12], [x + a * 0.8, y + 0.83, z + b * 1.96], 0).box("trim", [0.1, 0.1, 4], [x + a * 0.8, y + 0.83 + b * 0.78, z], 0); } k.cyl("galv", 0.025, 0.025, 1.4, [x + a * 0.2, y + 0.82, z + 2.05], undefined, 6); }
}
function yard(k: Mason) {
  k.box("asphalt", [29.4, 0.07, 14.6], [0, 0.035, 4.2], 0);
  AT.forEach((x, i) => k.at([x, 0.07, Z1 + 4.55], -Math.PI / 2, (t) => semi(t, (["green", "accent", "red"] as const)[i]!)));
  for (const x of [-4, 4]) for (const s of [-1.4, 1.4]) k.box("paint", [0.09, 0.01, 8], [x + s, 0.075, 2.4], 0);
  for (const x of [-12, 12]) k.box("paint", [0.09, 0.01, 8], [x * 0.98, 0.075, 4.6], 0);
  // Container stack at the left edge.
  container(k, -13.4, 0.07, 0.2, "sheetGreen"); container(k, -13.4, 1.73, 0.2, "door"); container(k, -13.4, 0.07, 4.6, "doorBlue"); container(k, -11.6, 0.07, 0.2, "sheetAlt");
  // Region boards, on two posts like a road sign.
  for (const x of AT) { for (const s of [-1.25, 1.25]) k.cyl("galv", 0.06, 0.07, 2.6, [x + 3.6 + s * 0.8, 1.3, 8.4], undefined, 8).cyl("concrete", 0.17, 0.2, 0.16, [x + 3.6 + s * 0.8, 0.12, 8.4], undefined, 8); k.box("white", [3.1, 1.06, 0.06], [x + 3.6, 2.3, 8.46], 0.02).box("green", [2.98, 0.94, 0.07], [x + 3.6, 2.3, 8.465], 0.01).box("trim", [3.1, 1.06, 0.03], [x + 3.6, 2.3, 8.42], 0); }
  k.at([3.5, 0.07, 2], 2.6, (t) => forklift(t, true)).at([-4.6, 0.07, 3.4], -1.9, (t) => forklift(t));
  worker(k, 4.9, 0.07, 3.2, 2); worker(k, -2.9, 0.07, 1.8, 0.4); worker(k, 11.2, 0.07, 0.6, 1.4);
  for (const x of [-10.3, -5.8, -2.2, 2.2, 5.8, 10.3]) bollard(k, x, Z1 + 1.5);
  lampPost(k, -14.2, 8.6, 5.4, Math.PI * 0.7); lampPost(k, 14.2, 8.6, 5.4, -Math.PI * 0.7); lampPost(k, 14.4, -5, 5.4, -Math.PI / 2);
  for (const [x, z] of STAGED) pallet(k, x, 0.07, z, 1.1, 1.1);
  for (let y = 0; y < 8; y++) pallet(k, 12.9, 0.07 + y * 0.11, 2.6);
}
/** Pallets of cartons waiting between the docks. */
const STAGED = [[-5.1, -0.9], [-3.8, -0.9], [-5.1, 0.6], [-2.7, -0.9], [2.9, -0.9], [4.1, -0.9], [5.2, -0.9], [2.9, 0.5], [10.6, 1.9], [11.6, 3.6], [10.6, 3.6]] as const;
const all = (k: Mason) => { depot(k); yard(k); };
const carton = (k: Mason) => { k.box("blank", [0.35, 0.28, 0.53], [0, 0, 0], 0); };
const ring = (k: Mason) => { for (const s of [-1, 1]) k.box("tint", [0.16, 0.02, 10.6], [s * 1.9, 0.09, 0], 0).box("tint", [3.96, 0.02, 0.16], [0, 0.09, s * 5.3], 0); };

export function Markets({ active, item, onItem, data }: StopProps) {
  const p = usePalette(), t = useTokens(), solid = useSurface(), box = useBuilt(carton), outline = useBuilt(ring);
  const [hover, setHover] = useState<string | null>(null);
  const sites = useMemo(() => IDS.map((id): NetworkSite | undefined => data.sites.find((s) => s.id === id && s.kind === "market" && !s.summaryOnly)), [data.sites]);
  const cartons = useMemo<Item[]>(() => {
    const base = new Color(p.cured).lerp(new Color(p.wall), 0.5);
    return STAGED.flatMap(([x, z], n) => Array.from({ length: n % 3 === 1 ? 18 : n % 3 === 2 ? 24 : 30 }, (_, i): Item => ({ pos: [x + ((i % 6) % 3 - 1) * 0.36, 0.32 + Math.floor(i / 6) * 0.285, z + (i % 6 > 2 ? 0.27 : -0.27)], color: base.clone().multiplyScalar(0.92 + ((i * 31 + n * 7) % 11) / 70) })));
  }, [p]);
  const rings = useMemo<Item[]>(() => IDS.flatMap((id, i) => (active && (id === item || id === hover) ? [{ pos: [AT[i]!, 0, 1.6] as const, color: new Color(t.accent).multiplyScalar(id === item ? (p.night ? 2.4 : 1.6) : 0.9) }] : [])), [item, hover, t, p, active]);
  const signs = useMemo<Sign[]>(() => [
    { text: "DISTRIBUTION", pos: [0, H + 0.12, Z1 + 0.15], h: 0.46, color: p.night ? "#ffffff" : p.trim },
    ...AT.map((x, i): Sign => ({ text: String(i + 1), pos: [x - 1.75, 3.3, Z1 + 0.1], h: 0.42, color: "#ffffff", plate: p.trim })),
    ...AT.map((x, i): Sign => ({ text: sites[i]?.name ?? `Dock ${i + 1}`, pos: [x + 3.6, 2.3, 8.51], h: 0.34, color: "#ffffff" })),
    ...AT.map((x, i): Sign => ({ text: String(i + 1), pos: [x, 0.082, 7.4], h: 0.9, flat: true, color: "#f2efe6" })),
  ], [p, sites]);
  const look = <primitive object={solid} attach="material" />;
  return <>
    <Built draw={all} material={solid} />
    <Copies items={cartons} geometry={box}>{look}</Copies>
    <Signs items={signs} lit={p.night ? 0.55 : 0} />
    <Copies items={rings} geometry={outline} castShadow={false}>{look}</Copies>
    {active && sites.map((s, i) => s && <group key={s.id}>
      <Target at={[AT[i]!, 1.8, 1.4]} size={[4, 3.4, 10]} onPick={() => onItem(s.id === item ? null : s.id)} onHover={(on) => setHover((h) => (on ? s.id : h === s.id ? null : h))} />
      <RegionLabel site={s} x={AT[i]!} on={s.id === item} pick={() => onItem(s.id === item ? null : s.id)} />
    </group>)}
  </>;
}
function RegionLabel({ site, x, on, pick }: { site: NetworkSite; x: number; on: boolean; pick: () => void }) {
  const t = useTokens(), share = site.stats.find((s) => s.label === "Share of demand");
  return <Label position={[x, 5.2, 1]} interactive priority={on ? 4 : site.status === "bad" ? 3 : 2}>
    <button type="button" tabIndex={-1} onClick={pick} className="block text-left">
      <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold"><span className="size-2 rounded-full" style={{ background: site.status === "bad" ? t["bad-mark"] : site.status === "warn" ? t["warn-mark"] : site.status === "good" ? t["good-mark"] : t["line-strong"] }} aria-hidden />{site.name}</span>
      {share && <span className="block whitespace-nowrap text-ink-2">{share.value} of demand</span>}
    </button></Label>;
}
