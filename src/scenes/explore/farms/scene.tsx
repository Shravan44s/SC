"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BoxGeometry, Color, DoubleSide, RingGeometry, Shape, ShapeGeometry, type BufferGeometry, type Group } from "three";
import { cn } from "@/lib/cn";
import type { NetworkSite, Status } from "@/lib/contracts";
import { day, int, kg, mt, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Label } from "@/scenes/shared/label";
import { Copies, FloorText, finish, type Item } from "@/scenes/shared/kit";
import { paints } from "@/scenes/valley/land-farm";
import { LeafMaterial, MassMaterial } from "@/scenes/valley/land-material";
import { hangingHand, tobacco } from "@/scenes/valley/land-plants";
import { usePalette, type Palette } from "@/scenes/valley/palette";
import { useReducedMotion } from "@/store/prefs";
import { Pick, damp, spot, statusColor, useFly, type V3 } from "../kit";
import { WET_AT_BUYING, type Bale, type Cluster, type Farmer, type Farms } from "./data";
import { Lane, route } from "./lanes";
import { HOLDING, HOLDING_BALES, HOLDING_PLANTS, STACK, STEP_SCALE, YARD, YARD_FIELD, YARD_ROWS, ageingBay, baleStack, blendDrums, greenLot, holding, holdingBale, mill, stackLayers, station, stepBase, yard } from "./models";

/* ── Layout, in podium units ── */
const CLUSTER_SLOTS: V3[] = [[-3.75, 0, 1], [0, 0, 1], [3.75, 0, 1]];
const CLUSTER_PODIUM = spot([0, 0, -2.6], [0, 0, 0], 0.95);
const CLUSTER_PARKS = CLUSTER_SLOTS.map(([x, , z]) => spot([x, -5, z]));
const SKINS = ["brick", "timber", "lime"] as const;
const PLOT = { w: YARD.w * YARD.scale, d: YARD.d * YARD.scale };
/** Every cluster's lane to the buying station at the back, and the one lane on to threshing. */
const STATION_AT: V3 = [0, 0, -2.65], STATION_SCALE = 0.2;
const LANES_IN = [route([[-1.6, 0, 1.9], [-1.6, 0, 0], [-1.25, 0, -1.15], [-0.5, 0, -1.8]]), route([[0, 0, -0.02], [0, 0, -0.9], [0, 0, -1.8]]), route([[2.15, 0, 1.9], [2.15, 0, 0], [1.6, 0, -1.15], [0.5, 0, -1.8]])];
const LANE_OUT = route([[1.25, 0, -2.5], [2.8, 0, -2.35], [4.3, 0, -2.55], [5.8, 0, -3.1]]);
/** A pile by each cluster: one bale for this much leaf. */
const KG_PILE = 10_000, PILE_SCALE = 0.24;
/** Farmers sit in a grid in front of their cluster: 8 across, 5 deep. */
const GRID_AT: V3 = [0, 0, 0.95], COLS = 8;
const farmerSlot = (i: number): V3 => [((i % COLS) - (COLS - 1) / 2) * 0.76, 0, (Math.floor(i / COLS) - 2) * 0.66];
const LANE_GRID = route([[-3.4, 0, -1.98], [0, 0, -1.98], [2.4, 0, -1.98], [3.9, 0, -2.1]]);
const FARMER_PODIUM = spot([-2.45, 0, 0.35], [0, 0.4, 0], 2.7), FARMER_PARK = spot([-2.45, -6, 0.35], [0, 0.4, 0], 2.7);
const ROW_AT: V3 = [1.05, 0, 0.35], STACK_STEP = 0.98;
const stackSlot = (i: number, n: number): V3 => [(i - (n - 1) / 2) * STACK_STEP, 0, 0];
const LANE_SOLD = route([[-2.3, 0, 1.5], [-0.6, 0, 1.42], [1.6, 0, 1.42], [3.9, 0, 1.36]]);
/* One bale: its delivery at the front left, the open bale beside it, and behind them every step the leaf takes, in order. */
const STACK_PODIUM = spot([-2.95, 0, 1.15], [0, 0.35, 0], 0.8);
const OPEN_PODIUM = spot([-0.1, 0.12, 0.95], [0, 0, 0], 1.45);
const STEP_GAP = 1.62, STEP_Z = -2.3;
const stepX = (i: number, n: number) => (i - (n - 1) / 2) * STEP_GAP;
/** Moisture dials read from 10 to 20%, so the wet line sits at the top. */
const DIAL = [10, 20] as const;

/** Frees a geometry when it is replaced or the component leaves. */
function useDispose(g: BufferGeometry) { useEffect(() => () => g.dispose(), [g]); }
/** The last non-null value, so an item can fly home after the URL has let go of it. */
function useLast<T>(v: T | null): T | null {
  const [last, setLast] = useState(v);
  if (v !== null && v !== last) setLast(v);
  return v ?? last;
}
/** Damps a number toward `target` every frame and hands it to `apply`. Starts at `from`, so things grow or rise in. */
function useTween(target: number, apply: (v: number) => void, from = target, rate = 0.02) {
  const v = useRef(from), still = useReducedMotion();
  useFrame((_, dt) => { v.current += (target - v.current) * (still ? 1 : damp(rate, dt)); apply(v.current); });
}
/** A group that rises out of the floor when `up`, and sinks away otherwise. */
function useRise(ref: RefObject<Group | null>, up: boolean, base: V3, low = -4) {
  useTween(up ? 0 : low, (y) => { const g = ref.current; if (!g) return; g.position.set(base[0], base[1] + y, base[2]); g.visible = y > low + 0.3; }, low);
}
/** Children that grow in from nothing when `on`, and shrink away otherwise. */
function Grow({ on, at = [0, 0, 0], children }: { on: boolean; at?: V3; children: ReactNode }) {
  const g = useRef<Group>(null);
  useTween(on ? 1 : 0, (s) => { if (!g.current) return; g.current.scale.setScalar(Math.max(0.001, s)); g.current.visible = s > 0.01; }, 0, 0.01);
  return <group ref={g} position={[...at]}>{children}</group>;
}

/** Shapes every level shares, made once per theme. */
interface Kit { plant: BufferGeometry; hand: BufferGeometry; holding: BufferGeometry; bale: BufferGeometry; p: Palette }
function useKit(): Kit {
  const p = usePalette();
  const geo = useMemo(() => ({ plant: tobacco(p, true, false), hand: hangingHand(p), holding: holding(p), bale: holdingBale(p) }), [p]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return useMemo(() => ({ ...geo, p }), [geo, p]);
}
/** The moisture line of a label: the figure, a small bar from 10 to 20%, and the wet mark at 15%. */
function Damp({ value, wet }: { value: number; wet: boolean }) {
  const at = (v: number) => `${Math.min(100, Math.max(3, ((v - DIAL[0]) / (DIAL[1] - DIAL[0])) * 100))}%`;
  return <span className="mt-1 flex items-center gap-1.5"><span className="relative h-1.5 w-14 rounded-full bg-line max-md:hidden"><span className={cn("block h-full rounded-full", wet ? "bg-warn-mark" : "bg-good-mark")} style={{ width: at(value) }} /><span className="absolute -inset-y-0.5 w-px bg-ink" style={{ left: at(WET_AT_BUYING) }} /></span>
    <span className={cn("tabular-nums", wet ? "font-medium text-warn" : "text-ink-2")}>{pct(value)} {value > WET_AT_BUYING ? "wet" : "moisture"}</span></span>;
}

/** A half dial standing up: the arc fills with the value, the tick marks the wet line, the colour is the status. */
function Gauge({ value, status, size = 0.32 }: { value: number; status: Status; size?: number }) {
  const t = useTokens(), k = Math.min(1, Math.max(0.02, (value - DIAL[0]) / (DIAL[1] - DIAL[0]))), limit = (WET_AT_BUYING - DIAL[0]) / (DIAL[1] - DIAL[0]);
  const back = useMemo(() => new RingGeometry(size * 0.72, size, 40, 1, 0, Math.PI), [size]);
  const fill = useMemo(() => new RingGeometry(size * 0.72, size, 40, 1, Math.PI * (1 - k), Math.PI * k), [size, k]);
  useDispose(back); useDispose(fill);
  const a = Math.PI * (1 - limit), steel = finish(t, "steel");
  return <group>
    <mesh position={[0, size * 0.55, -0.02]} castShadow raycast={() => null}><boxGeometry args={[0.03, size * 1.1, 0.03]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <mesh position={[0, 0.01, -0.02]} raycast={() => null}><cylinderGeometry args={[0.07, 0.08, 0.02, 16]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <group position-y={size * 1.1}>
      <mesh position-z={-0.005} raycast={() => null}><circleGeometry args={[size * 1.06, 40, 0, Math.PI]} /><meshStandardMaterial {...finish(t, "paper")} /></mesh>
      <mesh geometry={back} raycast={() => null}><meshBasicMaterial color={t.line} toneMapped={false} /></mesh>
      <mesh geometry={fill} position-z={0.002} raycast={() => null}><meshBasicMaterial color={statusColor(t, status)} toneMapped={false} /></mesh>
      <mesh position={[Math.cos(a) * size * 0.86, Math.sin(a) * size * 0.86, 0.004]} rotation-z={a} raycast={() => null}><boxGeometry args={[size * 0.4, 0.016, 0.01]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>
      <mesh position-z={0.006} rotation-z={Math.PI * (1 - k) - Math.PI / 2} raycast={() => null}><boxGeometry args={[0.012, size * 1.3, 0.01]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>
    </group>
  </group>;
}
/** A thin outline on the floor around a plot, in its status colour. */
function Frame({ w, d, color }: { w: number; d: number; color: string }) {
  return <group position-y={0.004}>{([[0, d / 2, w, 0.035], [0, -d / 2, w, 0.035], [w / 2, 0, 0.035, d], [-w / 2, 0, 0.035, d]] as const).map(([x, z, a, b], i) =>
    <mesh key={i} position={[x, 0, z]} raycast={() => null}><boxGeometry args={[a, 0.01, b]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>)}</group>;
}

/* ── Level 0: each cluster as a yard: field, curing barn, farmhouse, and the leaf it sold piled beside it, one bale for 10 MT ── */
function ClusterPlot({ c, site, i, depth, focused, field, kit, onPick }: { c: Cluster | null; site: NetworkSite; i: number; depth: number; focused: boolean; field: RefObject<Group | null>; kit: Kit; onPick: () => void }) {
  const t = useTokens(), ref = useRef<Group>(null);
  useFly(ref, { parent: field, slot: CLUSTER_SLOTS[i]!, focused: depth >= 1 && focused, podium: CLUSTER_PODIUM, parked: depth >= 2 || (depth >= 1 && !focused), park: CLUSTER_PARKS[i], spawn: i });
  const geo = useMemo(() => yard(kit.p, SKINS[i % 3]!, 11 + i), [kit.p, i]);
  useDispose(geo);
  const plants = useMemo<Item[]>(() => {
    const out: Item[] = [];
    YARD_ROWS.forEach((x, r) => { for (let z = YARD_FIELD.z0, k = 0; z <= YARD_FIELD.z1; z += YARD_FIELD.step, k++) if ((r * 7 + k * 3 + i) % 13) { const s = 0.95 + ((r + k * 2 + i) % 4) * 0.08; out.push({ pos: [x + ((k % 2) - 0.5) * 0.12, 0.24, z], rot: [0, r * 1.7 + k, 0], scale: [s, s, s] }); } });
    return out;
  }, [i]);
  const stat = (l: string) => site.stats.find((s) => s.label === l)?.value, moisture = Number.parseFloat(stat("Moisture at buying") ?? "");
  // Roles without farm records still get the site's own total, in MT.
  const bought = c ? c.node.kg : (Number.parseFloat(stat("Leaf bought") ?? "") || 0) * 1000, bales = Math.max(1, Math.round(bought / KG_PILE));
  const pile = useMemo(() => baleStack(kit.p, bales, 60 + i), [kit.p, bales, i]);
  useDispose(pile);
  const color = statusColor(t, site.status), wet = site.status !== "good";
  return <group ref={ref}>
    <Pick size={[PLOT.w, 1.4, PLOT.d]} onPick={onPick} disabled={depth !== 0 || !c}>
      <group scale={YARD.scale}>
        <mesh geometry={geo} castShadow receiveShadow><MassMaterial /></mesh>
        <Copies items={plants} geometry={kit.plant}><LeafMaterial cut={0.45} /></Copies>
      </group>
    </Pick>
    <Frame w={PLOT.w + 0.1} d={PLOT.d + 0.1} color={color} />
    <mesh geometry={pile} position={[PLOT.w / 2 + 0.36, 0, 0.35]} scale={PILE_SCALE} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
    {depth === 0 && <Label position={[0, 0.1, PLOT.d / 2 + 0.55]} priority={4} onPick={c ? onPick : undefined}>
      {/* Phones have room for the cluster's number only; its town is in the panel. */}
      <p className="font-semibold">{site.name.split(", ")[0]}{site.name.includes(", ") && <span className="max-md:hidden">, {site.name.split(", ").slice(1).join(", ")}</span>}</p>
      <p className="tabular-nums text-ink-2 max-md:hidden">{mt(bought)} sold{c && <> · {int(c.farmers.length)} farmers</>}</p>
      {Number.isFinite(moisture) && <Damp value={moisture} wet={wet} />}
    </Label>}
  </group>;
}
/** The station all clusters sell through, and the lanes to it. Sinks away once you pick a cluster. */
function Buying({ depth, kit, total }: { depth: number; kit: Kit; total: number }) {
  const ref = useRef<Group>(null), geo = useMemo(() => station(kit.p), [kit.p]);
  useDispose(geo);
  useRise(ref, depth === 0, [0, 0, 0], -3);
  return <group ref={ref}>
    <mesh geometry={geo} position={[...STATION_AT]} scale={STATION_SCALE} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
    {LANES_IN.map((c, i) => <Lane key={i} curve={c} />)}
    <Lane curve={LANE_OUT} width={0.42} />
    {depth === 0 && <>
      <Label position={[STATION_AT[0], 1.35, STATION_AT[2]]} priority={3}><p className="font-semibold">Buying station</p>{total > 0 && <p className="tabular-nums text-ink-2 max-md:hidden">{mt(total)} weighed and graded</p>}</Label>
      <Label position={[4.9, 0.75, -2.75]} priority={1}><p className="font-medium text-ink-2">To threshing</p></Label>
    </>}
  </group>;
}

/* ── Level 1: the cluster's farmers, one smallholding each. Bales beside the shed are leaf sold, about 1 MT each; a flag marks wet or off-grade leaf ── */
const balesOf = (f: Farmer) => Math.min(HOLDING_BALES.length, Math.max(1, Math.round(f.node.kg / 1000)));
/** A holding's plants and bales, placed for a holding at `at` with everything scaled by `k`. */
function stock(f: Farmer, i: number, at: V3, k: number, plants: Item[], bales: Item[]) {
  HOLDING_PLANTS.forEach(([x, y, z], j) => plants.push({ pos: [at[0] + x * k, at[1] + y * k, at[2] + z * k], rot: [0, i + j * 2.1, 0], scale: [k * 0.8, k * 0.95, k * 0.8] }));
  HOLDING_BALES.slice(0, balesOf(f)).forEach(([x, y, z], j) => bales.push({ pos: [at[0] + x * k, at[1] + y * k, at[2] + z * k], rot: [0, ((i + j) % 5) * 0.03, 0], scale: [k * 0.82, k * 0.82, k * 0.82] }));
}
const pennant = () => { const s = new Shape(); s.moveTo(0, 0); s.lineTo(0.15, -0.05); s.lineTo(0, -0.1); s.closePath(); return new ShapeGeometry(s); };
function FarmerGrid({ c, depth, grid, hidden, kit, onPick }: { c: Cluster; depth: number; grid: RefObject<Group | null>; hidden: string | null; kit: Kit; onPick: (id: string) => void }) {
  const t = useTokens(), [over, setOver] = useState<number | null>(null);
  useRise(grid, depth === 1, GRID_AT);
  const geo = useMemo(() => ({ plate: new BoxGeometry(HOLDING.w * HOLDING.scale + 0.05, 0.014, HOLDING.d * HOLDING.scale + 0.05), pole: new BoxGeometry(0.012, 0.36, 0.012).translate(0, 0.18, 0), flag: pennant().translate(0.006, 0.35, 0) }), []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const live = depth === 1, hot = live ? over : null;
  const { lots, plants, bales, plates, poles, flags } = useMemo(() => {
    const lots: Item[] = [], plants: Item[] = [], bales: Item[] = [], plates: Item[] = [], poles: Item[] = [], flags: Item[] = [];
    c.farmers.forEach((f, i) => {
      // The picked farmer is flying on its own, so its copy here shrinks to nothing; the hovered one lifts a little.
      const [x, , z] = farmerSlot(i), s = f.node.id === hidden ? 0.0001 : i === hot ? 1.12 : 1, at: V3 = [x, i === hot ? 0.05 : 0.01, z], k = HOLDING.scale * s, color = new Color(statusColor(t, f.status));
      lots.push({ pos: at, scale: [k, k, k] });
      stock(f, i, at, k, plants, bales);
      plates.push({ pos: [x, 0.006, z], scale: [s, 1, s], color });
      if (f.status !== "good") { const p: V3 = [x + 0.25 * s, at[1], z + 0.2 * s]; poles.push({ pos: p, scale: [s, s, s] }); flags.push({ pos: p, scale: [s, s, s], color }); }
    });
    return { lots, plants, bales, plates, poles, flags };
  }, [c, t, hidden, hot]);
  const top = useMemo(() => c.farmers.map((f, i) => ({ f, i })).sort((a, b) => b.f.node.kg - a.f.node.kg).slice(0, 2), [c]);
  const pick = live ? (i: number) => onPick(c.farmers[i]!.node.id) : undefined, hover = live ? setOver : undefined;
  const f = hot !== null ? c.farmers[hot] : undefined;
  return <group ref={grid}>
    <Copies items={plates} geometry={geo.plate} onPick={pick} onOver={hover} onOut={() => setOver(null)} castShadow={false}><meshBasicMaterial toneMapped={false} /></Copies>
    <Copies items={lots} geometry={kit.holding} onPick={pick} onOver={hover} onOut={() => setOver(null)}><MassMaterial /></Copies>
    <Copies items={plants} geometry={kit.plant} castShadow={false}><LeafMaterial cut={0.45} /></Copies>
    <Copies items={bales} geometry={kit.bale}><MassMaterial /></Copies>
    <Copies items={poles} geometry={geo.pole} castShadow={false}><meshStandardMaterial color={t["ink-2"]} /></Copies>
    <Copies items={flags} geometry={geo.flag} castShadow={false}><meshBasicMaterial side={DoubleSide} toneMapped={false} /></Copies>
    {live && top.map(({ f: x, i }, rank) => i !== hot && <Label key={x.node.id} position={[farmerSlot(i)[0], 0.62, farmerSlot(i)[2]]} priority={2 - rank} onPick={() => onPick(x.node.id)}><p className="font-medium">{x.node.label}</p><p className="tabular-nums text-ink-2">{rank ? "Second" : "Sold the most"}, {mt(x.node.kg)}</p></Label>)}
    {f && <Label position={[farmerSlot(hot!)[0], 0.72, farmerSlot(hot!)[2]]} priority={5}>
      <p className="font-semibold">{f.node.label}</p>
      <p className="tabular-nums text-ink-2">{mt(f.node.kg)} sold in {int(f.bales.length)} {f.bales.length === 1 ? "delivery" : "deliveries"}</p>
      {f.moisture !== null && <Damp value={f.moisture} wet={f.wet > 0} />}
      {f.offGrade && <p className="mt-1 font-medium text-bad">Leaf in an off-grade lot</p>}
      {f.wet > 0 && <p className="mt-1 font-medium text-warn">{int(f.wet)} of {int(f.bales.length)} came in wet</p>}
    </Label>}
  </group>;
}
/** The lane the cluster's leaf leaves by. */
function GridLane({ depth }: { depth: number }) {
  const ref = useRef<Group>(null);
  useRise(ref, depth === 1, [0, 0, 0.62], -3);
  return <group ref={ref}><Lane curve={LANE_GRID} />{depth === 1 && <Label position={[3.6, 0.35, -2.1]} priority={1}><p className="font-medium text-ink-2">To the buying station</p></Label>}</group>;
}

/** The picked farmer, flying from its grid slot to the podium. */
function FlyingFarmer({ c, f, depth, grid, kit, onPick }: { c: Cluster; f: Farmer; depth: number; grid: RefObject<Group | null>; kit: Kit; onPick: () => void }) {
  const ref = useRef<Group>(null), i = c.farmers.indexOf(f);
  useFly(ref, { parent: grid, slot: farmerSlot(i), focused: depth >= 2, podium: FARMER_PODIUM, parked: depth >= 3, park: FARMER_PARK, spawn: f.node.id });
  const { plants, bales } = useMemo(() => { const plants: Item[] = [], bales: Item[] = []; stock(f, i, [0, 0, 0], 1, plants, bales); return { plants, bales }; }, [i, f]);
  return <group ref={ref}>
    <Pick size={[HOLDING.w * HOLDING.scale, 0.4, HOLDING.d * HOLDING.scale]} onPick={onPick} disabled={depth !== 1}>
      <group scale={HOLDING.scale}>
        <mesh geometry={kit.holding} castShadow receiveShadow><MassMaterial /></mesh>
        <Copies items={plants} geometry={kit.plant}><LeafMaterial cut={0.45} /></Copies>
        <Copies items={bales} geometry={kit.bale}><MassMaterial /></Copies>
      </group>
    </Pick>
    {depth === 2 && <Label position={[-0.05, 0.5, 0]} priority={3}><p className="font-semibold">Grown and cured here</p><p className="text-ink-2">{f.node.label}{f.node.detail && `, ${f.node.detail}`}</p></Label>}
  </group>;
}

/* ── Level 2: the farmer's bale cards, in the order they were sold: a pallet of jute-wrapped bales with a tag in its status colour ── */
const baleCount = (b: Bale) => b.facts.bales ?? Math.max(1, Math.round(b.node.kg / 45));
const stackTop = (b: Bale) => (STACK.base + stackLayers(baleCount(b)) * STACK.layer) * STACK.scale;
function BaleStack({ b, i, n, depth, picked, row, kit, onPick }: { b: Bale; i: number; n: number; depth: number; picked: boolean; row: RefObject<Group | null>; kit: Kit; onPick: () => void }) {
  const t = useTokens(), ref = useRef<Group>(null), count = baleCount(b);
  const geo = useMemo(() => baleStack(kit.p, count, 40 + i), [kit.p, count, i]);
  useDispose(geo);
  const [x, , z] = stackSlot(i, n);
  useFly(ref, { parent: row, slot: [x, 0, z], focused: depth >= 3 && picked, podium: STACK_PODIUM, parked: depth >= 3 && !picked, park: spot([ROW_AT[0] + x, -5, ROW_AT[2]]), spawn: b.node.id });
  const top = stackTop(b), color = statusColor(t, b.status), w = 2 * STACK.scale, d = 2.2 * STACK.scale;
  return <group ref={ref}>
    <Pick size={[w + 0.06, top + 0.04, d + 0.06]} onPick={onPick} disabled={depth !== 2}>
      <mesh geometry={geo} scale={STACK.scale} castShadow receiveShadow><MassMaterial /></mesh>
    </Pick>
    {/* The bale card itself, tacked to the pallet: paper with a band in the status colour. */}
    <group position={[w * 0.2, 0.07, d / 2 + 0.01]}>
      <mesh raycast={() => null}><boxGeometry args={[0.2, 0.12, 0.008]} /><meshStandardMaterial {...finish(t, "paper")} /></mesh>
      <mesh position={[0, 0.035, 0.005]} raycast={() => null}><boxGeometry args={[0.2, 0.04, 0.004]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
    </group>
    <Frame w={w + 0.12} d={d + 0.12} color={color} />
    {depth === 2 && b.facts.bought && <FloorText text={day(b.facts.bought)} position={[0, 0.016, d / 2 + 0.2]} height={0.2} tone="ink" align="center" />}
    {depth === 2 && <Label position={[0, top + 0.34, 0]} priority={4} onPick={onPick}>
      <p className="font-semibold">{b.node.label}</p>
      <p className="tabular-nums text-ink-2">{kg(b.node.kg)}</p>
      {b.facts.moisture !== null && <p className={cn("tabular-nums", b.status === "warn" ? "font-medium text-warn" : "text-ink-2")}>{pct(b.facts.moisture)} {b.facts.moisture > WET_AT_BUYING ? "wet" : "moisture"}</p>}
      {b.status === "bad" && <p className="font-medium text-bad">Off-grade lot</p>}
    </Label>}
  </group>;
}
function BaleRow({ f, depth, pick, kit, onPick }: { f: Farmer; depth: number; pick: string | null; kit: Kit; onPick: (id: string) => void }) {
  const row = useRef<Group>(null);
  useRise(row, depth >= 2, ROW_AT);
  const road = useRef<Group>(null);
  useRise(road, depth === 2, [0, 0, 0], -3);
  return <>
    <group ref={row} />
    <group ref={road}><Lane curve={LANE_SOLD} width={0.3} />{depth === 2 && <Label position={[3.75, 0.4, 1.36]} priority={1}><p className="font-medium text-ink-2">Into lots</p></Label>}</group>
    {f.bales.map((b, i) => <BaleStack key={b.node.id} b={b} i={i} n={f.bales.length} depth={depth} picked={pick === b.node.id} row={row} kit={kit} onPick={() => onPick(b.node.id)} />)}
  </>;
}

/* ── Level 3: one bale lifts off the pallet onto the scale, its jute falls open and the cured hands show ── */
const OPEN = { w: 1.0, h: 0.46, d: 0.72 };
/** Lifts the cured leaf out of the shade of the open bale. */
const CURED = new Color(1.9, 1.65, 1.35);
function OpenBale({ b, depth, stand, kit }: { b: Bale; depth: number; stand: RefObject<Group | null>; kit: Kit }) {
  const t = useTokens(), still = useReducedMotion(), ref = useRef<Group>(null);
  const flaps = useRef<(Group | null)[]>([]), open = useRef(0);
  const p = STACK_PODIUM.pos;
  useFly(ref, { parent: stand, slot: [p.x, stackTop(b) * STACK_PODIUM.scale.x, p.z], slotScale: 0.001, focused: depth >= 3, podium: OPEN_PODIUM, spawn: b.node.id });
  useFrame((_, dt) => {
    const g = ref.current, arrived = !!g && g.position.distanceTo(OPEN_PODIUM.pos) < 0.3;
    open.current += ((depth >= 3 && arrived ? 1 : 0) - open.current) * (still ? 1 : damp(0.04, dt));
    const e = open.current * open.current * (3 - 2 * open.current), [front, back, right, left] = flaps.current;
    if (front) front.rotation.x = e * 1.5;
    if (back) back.rotation.x = -e * 1.5;
    if (right) right.rotation.z = -e * 1.5;
    if (left) left.rotation.z = e * 1.5;
  });
  // Hands of leaf: two layers, four across, ties at the walls and tips meeting in the middle.
  const hands = useMemo(() => {
    const out: Item[] = [];
    for (let layer = 0; layer < 2; layer++) for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++)
      out.push({ pos: [-0.36 + k * 0.24, 0.07 + layer * 0.13, row ? 0.31 : -0.31], rot: [row ? Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12, 0, (k - 1.5) * 0.06], scale: [0.8, 0.8, 0.7], color: CURED });
    return out;
  }, []);
  const q = paints(kit.p), jute = `#${q.jute.c.getHexString()}`, rope = `#${q.rope.c.getHexString()}`;
  const wall = (size: V3, pos: V3, bands: "x" | "z") => <group position={[...pos]}>
    <mesh castShadow receiveShadow><boxGeometry args={[...size]} /><meshStandardMaterial color={jute} roughness={0.95} /></mesh>
    {[-0.26, 0.26].map((o) => <mesh key={o} position={bands === "x" ? [o, 0, 0] : [0, 0, o]}><boxGeometry args={bands === "x" ? [0.035, size[1] + 0.005, size[2] + 0.012] : [size[0] + 0.012, size[1] + 0.005, 0.035]} /><meshStandardMaterial color={rope} roughness={0.9} /></mesh>)}
  </group>;
  const { w, h, d } = OPEN, steel = finish(t, "steel"), screen = finish(t, "screen");
  return <group ref={ref}>
    {/* Platform scale under the bale, with its readout post. */}
    <mesh position-y={-0.06} castShadow receiveShadow><boxGeometry args={[w + 0.2, 0.1, d + 0.2]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <mesh position={[w / 2 + 0.66, -0.07, 0]} castShadow><cylinderGeometry args={[0.1, 0.12, 0.03, 20]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <mesh position={[w / 2 + 0.66, 0.2, 0]} castShadow><cylinderGeometry args={[0.025, 0.03, 0.54, 10]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <mesh position={[w / 2 + 0.66, 0.5, 0.03]} rotation-x={-0.2}><boxGeometry args={[0.3, 0.17, 0.06]} /><meshStandardMaterial color={screen.color} roughness={screen.roughness} emissive={screen.emissive} emissiveIntensity={screen.glow} /></mesh>
    {wall([w, 0.03, d], [0, 0.015, 0], "x")}
    <group ref={(g) => { flaps.current[0] = g; }} position={[0, 0, d / 2]}>{wall([w, h, 0.03], [0, h / 2, 0], "x")}</group>
    <group ref={(g) => { flaps.current[1] = g; }} position={[0, 0, -d / 2]}>{wall([w, h, 0.03], [0, h / 2, 0], "x")}</group>
    <group ref={(g) => { flaps.current[2] = g; }} position={[w / 2, 0, 0]}>{wall([0.03, h, d], [0, h / 2, 0], "z")}</group>
    <group ref={(g) => { flaps.current[3] = g; }} position={[-w / 2, 0, 0]}>{wall([0.03, h, d], [0, h / 2, 0], "z")}</group>
    <Copies items={hands} geometry={kit.hand}><LeafMaterial cut={0.35} /></Copies>
    {b.facts.moisture !== null && <Grow on={depth >= 3} at={[w / 2 + 1.4, -0.08, 0]}><Gauge value={b.facts.moisture} status={b.facts.moisture > WET_AT_BUYING ? "warn" : "good"} size={0.24} /></Grow>}
    {depth >= 3 && <>
      <Label position={[0, 0.62, 0]} priority={3}><p className="whitespace-nowrap font-semibold">Inside the bale</p><p className="whitespace-nowrap text-ink-2">{b.facts.grade ? `${b.facts.grade}, cured` : "Cured leaf"}</p></Label>
      <Label position={[w / 2 + 0.6, -0.08, 0.55]} priority={2}><p className="whitespace-nowrap font-semibold tabular-nums">{kg(b.node.kg)}</p>{b.facts.bales !== null && <p className="whitespace-nowrap tabular-nums text-ink-2">{int(b.facts.bales)} bales</p>}</Label>
      {b.facts.moisture !== null && <Label position={[w / 2 + 1.62, -0.08, 0.3]} priority={1}><p className={cn("whitespace-nowrap font-semibold tabular-nums", b.facts.moisture > WET_AT_BUYING && "text-warn")}>{pct(b.facts.moisture)} moisture</p><p className="whitespace-nowrap text-ink-2">Wet above {WET_AT_BUYING}%</p></Label>}
    </>}
  </group>;
}

/** Every step this leaf has taken, left to right on one lane: the farm, the buying station, its lots, threshing, ageing and blend. */
function Journey({ farms, f, b, depth, kit, onFarm }: { farms: Farms; f: Farmer; b: Bale; depth: number; kit: Kit; onFarm: () => void }) {
  const t = useTokens(), ref = useRef<Group>(null), down = useMemo(() => farms.downstream(b.node.id), [farms, b]);
  const geo = useMemo(() => ({ farm: kit.holding.clone(), buying: station(kit.p), green: greenLot(kit.p), threshing: mill(kit.p), ageing: ageingBay(kit.p), blend: blendDrums(kit.p), base: stepBase(kit.p) }), [kit]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  useRise(ref, depth >= 3, [0, 0, 0], -3);
  const plants = useMemo(() => { const plants: Item[] = [], bales: Item[] = []; stock(f, 0, [0, 0, 0], 1, plants, bales); return { plants, bales }; }, [f]);
  const steps = useMemo(() => {
    const ids = (xs: { node: { label: string } }[]) => xs[0]!.node.label + (xs.length > 1 ? ` and ${xs.length - 1} more` : ""), off = (xs: { node: { offGrade?: boolean } }[]) => xs.some((x) => x.node.offGrade);
    const out: { k: "farm" | "buying" | "green" | "threshing" | "ageing" | "blend"; name: string; what: string; bad?: boolean }[] = [{ k: "farm", name: "Grown", what: f.node.label }, { k: "buying", name: "Bought", what: b.facts.bought ? day(b.facts.bought) : kg(b.node.kg) }];
    if (down.green.length) out.push({ k: "green", name: "Green lot", what: ids(down.green), bad: off(down.green) });
    if (down.processed.length) out.push({ k: "threshing", name: "Threshed", what: `into ${ids(down.processed)}`, bad: off(down.processed) }, { k: "ageing", name: "Ageing", what: ids(down.processed), bad: off(down.processed) });
    if (down.blend.length) out.push({ k: "blend", name: "Blended", what: ids(down.blend) });
    return out;
  }, [down, f, b]);
  const n = steps.length, road = useMemo(() => route([[stepX(0, n), 0, STEP_Z], [0, 0, STEP_Z], [stepX(n - 1, n), 0, STEP_Z]]), [n]);
  const sold = useMemo(() => route([[STACK_PODIUM.pos.x, 0, 0.3], [(STACK_PODIUM.pos.x + stepX(1, n)) / 2, 0, -0.6], [stepX(1, n), 0, STEP_Z + 0.5]]), [n]);
  return <group ref={ref}>
    <Lane curve={road} width={0.36} gap={0.4} /><Lane curve={sold} width={0.28} gap={0.4} />
    {steps.map(({ k, name, what, bad }, i) => {
      const here = k === "buying";
      return <group key={k} position={[stepX(i, n), 0, STEP_Z]}>
        <mesh geometry={geo.base} scale={STEP_SCALE} receiveShadow raycast={() => null}><MassMaterial /></mesh>
        <mesh position-y={0.024} rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.5, 0.545, 56]} /><meshBasicMaterial color={bad ? t["bad-mark"] : here ? t.accent : t["line-strong"]} toneMapped={false} /></mesh>
        <group position-y={0.02} scale={k === "buying" ? STEP_SCALE * 0.38 : k === "ageing" || k === "threshing" ? STEP_SCALE * 0.98 : STEP_SCALE * 0.95}>
          <mesh geometry={geo[k]} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
          {k === "farm" && <><Copies items={plants.plants} geometry={kit.plant}><LeafMaterial cut={0.45} /></Copies><Copies items={plants.bales} geometry={kit.bale}><MassMaterial /></Copies></>}
        </group>
        {depth >= 3 && <Label position={[0, i % 2 ? 1.12 : 0.86, 0]} priority={4} onPick={k === "farm" ? onFarm : undefined}>
          <p className="flex items-center gap-1.5 whitespace-nowrap font-semibold"><span className="grid size-4 shrink-0 place-items-center rounded-full bg-accent text-[0.625rem] tabular-nums text-accent-ink">{i + 1}</span><span className="max-md:sr-only">{name}</span></p>
          <p className={cn("whitespace-nowrap max-md:sr-only", bad ? "font-medium text-bad" : "text-ink-2")}>{what}{bad && ", off-grade"}</p>
        </Label>}
      </group>;
    })}
  </group>;
}

/** Everything on the podium, for the current drill path. Items stay mounted after you step back, so they fly home. */
export function FarmsScene({ farms, sites, path, go }: { farms: Farms | null; sites: NetworkSite[]; path: string[]; go: (path: string[]) => void }) {
  const kit = useKit(), field = useRef<Group>(null), grid = useRef<Group>(null), stand = useRef<Group>(null), depth = path.length;
  const cId = useLast(path[0] ?? null), fId = useLast(path[1] ?? null), bId = useLast(path[2] ?? null);
  const c = cId ? farms?.cluster.get(cId) ?? null : null;
  const f = c && fId ? c.farmers.find((x) => x.node.id === fId) ?? null : null;
  const b = f && bId ? f.bales.find((x) => x.node.id === bId) ?? null : null;
  const plots = sites.filter((s) => s.kind === "cluster" && !s.summaryOnly).slice(0, CLUSTER_SLOTS.length);
  const total = farms?.clusters.reduce((v, x) => v + x.node.kg, 0) ?? 0;
  return <>
    <group ref={field} />
    <group ref={stand} />
    <Buying depth={depth} kit={kit} total={total} />
    <GridLane depth={depth} />
    {plots.map((s, i) => <ClusterPlot key={s.id} site={s} i={i} c={farms?.cluster.get(s.id) ?? null} depth={depth} focused={path[0] === s.id} field={field} kit={kit} onPick={() => go([s.id])} />)}
    {c && <FarmerGrid c={c} depth={depth} grid={grid} hidden={f?.node.id ?? null} kit={kit} onPick={(id) => go([c.node.id, id])} />}
    {c && f && <FlyingFarmer key={`fly-${f.node.id}`} c={c} f={f} depth={depth} grid={grid} kit={kit} onPick={() => go([c.node.id, f.node.id])} />}
    {c && f && <BaleRow key={`row-${f.node.id}`} f={f} depth={depth} pick={path[2] ?? null} kit={kit} onPick={(id) => go([c.node.id, f.node.id, id])} />}
    {farms && b && <OpenBale key={`open-${b.node.id}`} b={b} depth={depth} stand={stand} kit={kit} />}
    {farms && f && b && <Journey key={`way-${b.node.id}`} farms={farms} f={f} b={b} depth={depth} kit={kit} onFarm={() => go(path.slice(0, 2))} />}
  </>;
}
