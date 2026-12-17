"use client";
import type { ThreeEvent } from "@react-three/fiber";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { AdditiveBlending, CanvasTexture, Color, Path, PlaneGeometry, Shape, ShapeGeometry } from "three";
import { Copies, setCursor, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { useQuality } from "@/scenes/shared/quality";
import { refreshShadows } from "@/scenes/shared/scene-canvas";
import { BARN, STATION, TIERS, barn, barnFront, barnInside, crate, house, paints, station, tractor, worker, type BarnSkin } from "./land-farm";
import { Mass, blend, paint, rng, type V3 } from "./land-kit";
import { LeafMaterial, MassMaterial } from "./land-material";
import { hangingHand, tobacco } from "./land-plants";
import { usePalette, type Palette } from "./palette";
import type { StopProps } from "./types";

type Rect = readonly [x0: number, z0: number, x1: number, z1: number];
interface Cluster { id: "C1" | "C2" | "C3"; /** Everything that belongs to it. */ area: Rect; field: Rect; barn: V3; skin: BarnSkin; house: V3; label: V3 }
const CLUSTERS: Cluster[] = [
  { id: "C1", area: [-31, -26, -11.6, 23.5], field: [-30, -25, -12.8, 7], barn: [-25.6, 0, 16.4], skin: "brick", house: [-14.9, 0, 15.6], label: [-21, 8.5, 8] },
  { id: "C2", area: [-9.5, -26, 9.5, 11.5], field: [-8.8, -12.5, 8.8, 10.5], barn: [-5.2, 0, -19], skin: "timber", house: [5.8, 0, -20.5], label: [0, 9, -14] },
  { id: "C3", area: [11.5, -26, 31, 11.8], field: [12.8, -25, 30, -2.5], barn: [15.4, 0, 6.4], skin: "lime", house: [26.4, 0, 6.6], label: [22, 8.5, 2] },
];
const ROW = 1.32;

/** Soil ridges, buildings and gear of one cluster, as one mesh. */
function yard(p: Palette, c: Cluster, near: boolean) {
  const r = rng(c.id.charCodeAt(1)), m = new Mass(r, false, !near), q = paints(p), [x0, z0, x1, z1] = c.field, n = Math.floor((x1 - x0) / ROW), soil = paint(blend(p.soil, p.grassDry, 0.1), { vary: 0.11 }), cuts = Math.round((z1 - z0) / (near ? 2.4 : 5));
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * ROW, on = (k: number, o: number, y: number): V3 => [x + o, y, z0 + ((z1 - z0) * k) / cuts];
    for (let k = 0; k < cuts; k++) for (const s of [-1, 1]) { const a = on(k, s * ROW * 0.5, 0.02), b = on(k + 1, s * ROW * 0.5, 0.02), d = on(k + 1, s * 0.16, 0.2), e = on(k, s * 0.16, 0.2), v = 1 + (r() - 0.5) * 0.2; if (s < 0) m.quad(soil, a, b, d, e, 0.72 * v, 1.06 * v); else m.quad(soil, b, a, e, d, 0.72 * v, 1.06 * v); if (s > 0) m.quad(soil, on(k, -0.16, 0.2), on(k + 1, -0.16, 0.2), d, e, 1.06 * v); }
  }
  m.dirt = true;
  barn(m, q, c.barn, c.skin); house(m, q, c.house, 0, c.skin === "timber" ? q.lime : q.wall);
  const [bx, , bz] = c.barn, front = bz + BARN.d / 2;
  for (const [dx, dz, t, h] of [[-2.4, 1.1, 0.1, 0], [-2.4, 1.1, 0.16, 0.54], [-1.3, 1.4, -0.2, 0], [4.3, 0.5, 0.4, 0], [5.3, 0.9, -0.1, 0]] as const) crate(m, q, [bx + dx, h, front + dz], t, h || dx > 4 ? q.leaf : q.green);
  if (c.id === "C1") { tractor(m, q, [-18, 0, 10.2], Math.PI / 2, q.red, "green"); worker(m, q, [-23.6, 0, 20.9], 2.6, paint("#b9833f")); }
  if (c.id === "C2") { tractor(m, q, [-10.6, 0, 1], 0, q.blue, "green"); worker(m, q, [-9.3, 0, -4.2], -1.4, paint("#c8c3b4")); }
  if (c.id === "C3") { tractor(m, q, [25.5, 0, 0.1], Math.PI / 2, q.red, "bales"); worker(m, q, [17.9, 0, 10.4], 2.8, paint("#5c7f5a")); }
  // Post and wire along the outer edges.
  const fence = (a: [number, number], b: [number, number]) => { const k = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.4); for (let i = 0; i <= k; i++) m.box(q.wood, [0.13, 1.1, 0.13], [a[0] + ((b[0] - a[0]) * i) / k, 0.5, a[1] + ((b[1] - a[1]) * i) / k]); for (const y of [0.45, 0.75, 1]) m.bar(q.steel, [a[0], y, a[1]], [b[0], y, b[1]], 0.018, 3); };
  fence([c.area[0], -26.5], [c.area[2], -26.5]); if (c.id === "C1") fence([-31.6, -26.5], [-31.6, 23]); if (c.id === "C3") fence([31.6, -26.5], [31.6, 9]);
  return m.build();
}
/** Barn fronts, and the buying station that all three clusters sell through. */
function fronts(p: Palette, open: boolean) {
  const m = new Mass(rng(19), true, !open), q = paints(p);
  for (const c of CLUSTERS) { barnFront(m, q, c.barn, c.skin, open); if (open) barnInside(m, q, c.barn); }
  station(m, q, STATION); tractor(m, q, [10.6, 0, 19.5], 0.05, paint(blend(p.crop, p.forest, 0.3), { metal: 0.25 }), "bales");
  return m.build();
}
/** Cured leaf in the open barns, hung tier on tier. */
function hanging(p: Palette, detail: number): Item[] {
  const r = rng(23), out: Item[] = [], ripe = new Color(2.1, 1.75, 0.95), dark = new Color(1, 0.72, 0.5), rows = detail > 0.5 ? 6 : 4;
  for (const c of CLUSTERS) TIERS.forEach((y, t) => {
    const half = y > BARN.h ? 2.2 : 2.85, n = Math.round(half * 4);
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const z = BARN.d / 2 - 0.35 - (j * (BARN.d - 0.8)) / (rows - 1);
      out.push({ pos: [c.barn[0] - half + ((i + 0.5) * 2 * half) / n + (r() - 0.5) * 0.06, y, c.barn[2] + z], rot: [0, r() * 6.28, 0], scale: [1 + r() * 0.3, 1.05 + r() * 0.3, 1 + r() * 0.3], color: dark.clone().lerp(ripe, r() * (1 - t * 0.14)) });
    }
  });
  return out;
}
interface Plot { plain: Item[]; flowering: Item[] }
function plots(detail: number, dull: readonly boolean[]): Plot {
  const out: Plot = { plain: [], flowering: [] }, step = 0.8 / Math.sqrt(Math.max(0.3, detail));
  CLUSTERS.forEach((c, k) => {
    const r = rng(200 + k), [x0, z0, x1, z1] = c.field, n = Math.floor((x1 - x0) / ROW);
    for (let i = 0; i < n; i++) for (let z = z0 + 0.4; z < z1 - 0.2; z += step) {
      const patch = 0.5 + 0.5 * Math.sin(x0 + i * 0.5 + z * 0.23 + k * 2), tone = 0.86 + r() * 0.26, s = (1.04 + r() * 0.26 + patch * 0.14) * (detail < 0.5 ? 1.15 : 1), flower = r() < 0.05 + patch * 0.4 * (k === 1 ? 1 : 0.6), turn = r() * 6.28, jx = (r() - 0.5) * 0.14, jz = (r() - 0.5) * 0.16;
      if (r() < 0.02) continue;
      const color = dull[k] ? new Color(tone * 0.86, tone * 0.62, tone * 1.15) : new Color(tone * (0.94 + patch * 0.22), tone, tone * 0.92);
      (flower ? out.flowering : out.plain).push({ pos: [x0 + (i + 0.5) * ROW + jx, 0.17, z + jz], rot: [0, turn, 0], scale: [s, s * (0.94 + r() * 0.16), s], color });
    }
  });
  return out;
}
function outline([x0, z0, x1, z1]: Rect, t: number) {
  const draw = <T extends Path>(s: T, o: number, r: number) => { const a = x0 - o, b = x1 + o, c = -z1 - o, d = -z0 + o; s.moveTo(a + r, c); s.lineTo(b - r, c); s.absarc(b - r, c + r, r, -Math.PI / 2, 0); s.lineTo(b, d - r); s.absarc(b - r, d - r, r, 0, Math.PI / 2); s.lineTo(a + r, d); s.absarc(a + r, d - r, r, Math.PI / 2, Math.PI); s.lineTo(a, c + r); s.absarc(a + r, c + r, r, Math.PI, Math.PI * 1.5); return s; };
  const s = draw(new Shape(), t / 2, 1.4); s.holes.push(draw(new Path(), -t / 2, 1.4 - t)); return new ShapeGeometry(s, 6);
}
function Ring({ area, color, width, opacity = 1 }: { area: Rect; color: Color; width: number; opacity?: number }) {
  const geometry = useMemo(() => outline(area, width), [area, width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} rotation-x={-Math.PI / 2} position-y={0.09} raycast={() => null} renderOrder={2}><meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} /></mesh>;
}

/** Three tobacco-growing clusters and the buying station they sell through. */
export function Farms({ active, item, onItem, trace, data }: StopProps) {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail), invalidate = useThree((s) => s.invalidate);
  const [over, setOver] = useState<string | null>(null);
  const front = useMemo(() => fronts(p, active), [p, active]);
  const plant = useMemo(() => ({ plain: tobacco(p, active, false), flowering: tobacco(p, active, true) }), [p, active]);
  const [d1, d2, d3] = CLUSTERS.map((c) => !!trace && !trace.has(c.id)) as [boolean, boolean, boolean];
  const rows = useMemo(() => plots(detail, [d1, d2, d3]), [detail, d1, d2, d3]);
  useEffect(() => { refreshShadows(); return () => front.dispose(); }, [front, plant]);
  useEffect(() => () => { plant.plain.dispose(); plant.flowering.dispose(); }, [plant]);
  useEffect(() => { invalidate(); }, [invalidate, over, item, trace, active]);
  const colors = useMemo(() => ({ pick: new Color(p.accent).multiplyScalar(p.night ? 1.2 : 1), trail: new Color(p.trail).multiplyScalar(1.45) }), [p]);
  const pick = (id: string) => onItem(item === id ? null : id);
  return <>
    {CLUSTERS.map((c, i) => <Yard key={c.id} cluster={c} active={active} delay={i} mute={trace && !trace.has(c.id) ? 0.8 : 0} />)}
    <mesh geometry={front} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
    <Copies items={rows.plain} geometry={plant.plain}><LeafMaterial cut={active ? 0.45 : 0.3} /></Copies>
    <Copies items={rows.flowering} geometry={plant.flowering}><LeafMaterial cut={active ? 0.45 : 0.3} /></Copies>
    {active && <HangingLeaf />}
    {p.night && <LampPools />}
    {CLUSTERS.map((c) => {
      const on = !!trace?.has(c.id), sel = item === c.id, hot = over === c.id;
      return <group key={c.id}>
        {on && <Ring area={c.area} color={colors.trail} width={active ? 0.55 : 1} />}
        {active && (sel || (hot && !on)) && <Ring area={c.area} color={colors.pick} width={sel ? 0.42 : 0.24} opacity={sel ? 1 : 0.7} />}
        {active && <mesh visible={false} position={[(c.area[0] + c.area[2]) / 2, 1.5, (c.area[1] + c.area[3]) / 2]} onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); pick(c.id); }}
          onPointerOver={(e) => { e.stopPropagation(); setCursor(true); setOver(c.id); }} onPointerOut={() => { setCursor(false); setOver((o) => (o === c.id ? null : o)); }}><boxGeometry args={[c.area[2] - c.area[0], 3, c.area[3] - c.area[1]]} /><meshBasicMaterial /></mesh>}
        {active && <ClusterLabel cluster={c} data={data} selected={sel} onPick={() => pick(c.id)} />}
      </group>;
    })}
  </>;
}
/** A cluster's ground and buildings: a light version from afar, the full one shortly after arriving. */
function Yard({ cluster, active, delay, mute }: { cluster: Cluster; active: boolean; delay: number; mute: number }) {
  const p = usePalette(), [near, setNear] = useState(false);
  useEffect(() => { const t = setTimeout(() => setNear(active), 30 + delay * 40); return () => clearTimeout(t); }, [active, delay]);
  const geometry = useMemo(() => yard(p, cluster, near), [p, cluster, near]);
  useEffect(() => { refreshShadows(); return () => geometry.dispose(); }, [geometry]);
  return <mesh geometry={geometry} castShadow receiveShadow raycast={() => null}><MassMaterial mute={mute} /></mesh>;
}
function HangingLeaf() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const geometry = useMemo(() => hangingHand(p), [p]), items = useMemo(() => hanging(p, detail), [p, detail]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <Copies items={items} geometry={geometry}><LeafMaterial cut={0.35} /></Copies>;
}
/** Warm light on the ground under lamps and beside lit windows, for the evening view. */
const POOLS: Item[] = [...[-4, -2.6, -1.2, 2.9].map((x): Item => ({ pos: [STATION[0] + x, 0.25, STATION[2] + 1.6], scale: [3.4, 1, 3.4] })), { pos: [STATION[0], 0.1, STATION[2] + 2.6], scale: [12, 1, 7] },
  ...CLUSTERS.flatMap((c): Item[] => [{ pos: [c.house[0], 0.2, c.house[2] + 3.2], scale: [7, 1, 4.6] }, { pos: [c.barn[0] + 3.9, 0.1, c.barn[2] + 2.2], scale: [4, 1, 4] }, { pos: [c.barn[0], 0.36, c.barn[2] + 2], scale: [7.5, 1, 5] }])];
function LampPools() {
  const p = usePalette();
  const { geometry, map } = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, l = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    l.addColorStop(0, "#fff"); l.addColorStop(0.35, "#777"); l.addColorStop(1, "#000"); g.fillStyle = l; g.fillRect(0, 0, 64, 64);
    return { geometry: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), map: new CanvasTexture(c) };
  }, []);
  useEffect(() => () => { geometry.dispose(); map.dispose(); }, [geometry, map]);
  return <Copies items={POOLS} geometry={geometry} castShadow={false}><meshBasicMaterial map={map} color={p.windowGlow} transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} toneMapped={false} /></Copies>;
}
function ClusterLabel({ cluster, data, selected, onPick }: { cluster: Cluster; data: StopProps["data"]; selected: boolean; onPick: () => void }) {
  const site = data.sites.find((s) => s.kind === "cluster" && !s.summaryOnly && s.id === cluster.id);
  if (!site) return null;
  const stat = site.stats.find((s) => /moisture/i.test(s.label));
  return <Label position={cluster.label} interactive priority={selected ? 6 : 3}>
    <button type="button" tabIndex={-1} onClick={onPick} className="block text-left"><span className="block text-sm font-semibold">{site.name}</span>{stat && site.status !== "good" && <span className="block whitespace-nowrap text-warn">Moisture {stat.value}</span>}</button>
  </Label>;
}
