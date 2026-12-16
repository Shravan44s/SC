"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BoxGeometry, Color, RingGeometry, type BufferGeometry, type Group } from "three";
import type { GraphNode, NetworkSite, Status } from "@/lib/contracts";
import { int, kg, mt, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Label } from "@/scenes/shared/label";
import { Copies, finish, type Item } from "@/scenes/shared/kit";
import { paints } from "@/scenes/valley/land-farm";
import { LeafMaterial, MassMaterial } from "@/scenes/valley/land-material";
import { hangingHand, tobacco } from "@/scenes/valley/land-plants";
import { usePalette, type Palette } from "@/scenes/valley/palette";
import { useReducedMotion } from "@/store/prefs";
import { Bar, Pick, damp, spot, statusColor, useFly, type V3 } from "../kit";
import { WET_AT_BUYING, type Bale, type Cluster, type Farmer, type Farms } from "./data";
import { HOLDING, HOLDING_PLANTS, STACK, YARD, YARD_FIELD, YARD_ROWS, baleStack, carton, drum, holding, lotCrate, stackLayers, station, yard } from "./models";

/* ── Layout, in podium units ── */
const CLUSTER_SLOTS: V3[] = [[-3.4, 0, 0.6], [0, 0, -0.6], [3.4, 0, 0.6]];
const CLUSTER_PODIUM = spot([0, 0, -2.7], [0, 0, 0], 0.95);
const CLUSTER_PARKS = CLUSTER_SLOTS.map(([x, , z]) => spot([x, -5, z]));
const SKINS = ["brick", "timber", "lime"] as const;
const PLOT = { w: YARD.w * YARD.scale, d: YARD.d * YARD.scale };
/** Farmers sit in a grid in front of their cluster: 8 across, 5 deep. */
const GRID_AT: V3 = [0, 0, 0.75], COLS = 8;
const farmerSlot = (i: number): V3 => [((i % COLS) - (COLS - 1) / 2) * 0.6, 0, (Math.floor(i / COLS) - 2) * 0.55];
const FARMER_PODIUM = spot([-1.8, 0, 0.3], [0, 0.45, 0], 2.7), FARMER_PARK = spot([-1.8, -6, 0.3], [0, 0.45, 0], 2.7);
/** The farmer's leaf bar stands at the back corner of the patch. */
const FARMER_BAR: V3 = [0.16, 0.02, -0.13];
const ROW_AT: V3 = [1.3, 0, 0.6];
const stackSlot = (i: number, n: number): V3 => [(i - (n - 1) / 2) * 0.9, 0, 0];
const STACK_PODIUM = spot([-2.3, 0, 0.1], [0, 0.4, 0], 1.5);
const OPEN_PODIUM = spot([0, 0.12, 1.0], [0, -0.12, 0], 1.6);
/** Where the leaf went, one column per kind, behind the open bale. */
const CHAIN_X = { green: -0.5, processed: 1.25, blend: 3.0 } as const, CHAIN_Z = -1.5;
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
interface Kit { plant: BufferGeometry; hand: BufferGeometry; bar: BufferGeometry; p: Palette }
function useKit(): Kit {
  const p = usePalette();
  const plant = useMemo(() => tobacco(p, true, false), [p]), hand = useMemo(() => hangingHand(p), [p]), bar = useMemo(() => new BoxGeometry(0.08, 1, 0.08).translate(0, 0.5, 0), []);
  useDispose(plant); useDispose(hand); useDispose(bar);
  return { plant, hand, bar, p };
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
  return <group position-y={0.004}>{([[0, d / 2, w, 0.05], [0, -d / 2, w, 0.05], [w / 2, 0, 0.05, d], [-w / 2, 0, 0.05, d]] as const).map(([x, z, a, b], i) =>
    <mesh key={i} position={[x, 0, z]} raycast={() => null}><boxGeometry args={[a, 0.01, b]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>)}</group>;
}

/* ── Level 0: each cluster as a yard: field, curing barn, farmhouse; a bar of leaf bought and a moisture dial beside it ── */
function ClusterPlot({ c, site, i, depth, focused, max, field, kit, onPick }: { c: Cluster | null; site: NetworkSite; i: number; depth: number; focused: boolean; max: number; field: RefObject<Group | null>; kit: Kit; onPick: () => void }) {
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
  const h = c ? 0.3 + 1.9 * (c.node.kg / max) : 1, color = statusColor(t, site.status);
  return <group ref={ref}>
    <Pick size={[PLOT.w, 1.4, PLOT.d]} onPick={onPick} disabled={depth !== 0 || !c}>
      <group scale={YARD.scale}>
        <mesh geometry={geo} castShadow receiveShadow><MassMaterial /></mesh>
        <Copies items={plants} geometry={kit.plant}><LeafMaterial cut={0.45} /></Copies>
      </group>
    </Pick>
    <Frame w={PLOT.w + 0.1} d={PLOT.d + 0.1} color={color} />
    <Bar at={[PLOT.w / 2 + 0.3, 0, 0.45]} height={h} width={0.3} color={color} />
    {Number.isFinite(moisture) && <group position={[PLOT.w / 2 + 0.3, 0, -0.5]}><Gauge value={moisture} status={site.status} /></group>}
    {depth === 0 && <Label position={[0, 2.6, 0]} priority={2}>
      <p className="font-medium">{site.name}</p>
      <p className="text-ink-2">{c ? mt(c.node.kg) : stat("Leaf bought")} bought{Number.isFinite(moisture) && <> · {pct(moisture)} moisture</>}</p>
      {c && <p className="text-ink-2">{c.node.detail}</p>}
      {site.status !== "good" && <p className="font-medium text-warn">Wet leaf at buying</p>}
    </Label>}
  </group>;
}
/** The station the clusters sell through, at the back of the first shot. */
function Station({ depth, kit }: { depth: number; kit: Kit }) {
  const ref = useRef<Group>(null), geo = useMemo(() => station(kit.p), [kit.p]);
  useDispose(geo);
  useRise(ref, depth === 0, [0, 0, -3.3]);
  return <group ref={ref}><mesh geometry={geo} scale={YARD.scale} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh></group>;
}

/* ── Level 1: the cluster's farmers, one smallholding each. Bar is leaf sold; colour is off-grade or wet ── */
const farmerHeight = (f: Farmer, most: number) => 0.1 + 0.45 * (f.node.kg / most);
function FarmerGrid({ c, depth, grid, hidden, kit, onPick }: { c: Cluster; depth: number; grid: RefObject<Group | null>; hidden: string | null; kit: Kit; onPick: (id: string) => void }) {
  const t = useTokens(), [over, setOver] = useState<number | null>(null);
  useRise(grid, depth === 1, GRID_AT);
  const geo = useMemo(() => holding(kit.p), [kit.p]);
  useDispose(geo);
  const most = Math.max(...c.farmers.map((f) => f.node.kg)), live = depth === 1, hot = live ? over : null;
  const { lots, plants, bars } = useMemo(() => {
    const lots: Item[] = [], plants: Item[] = [], bars: Item[] = [];
    c.farmers.forEach((f, i) => {
      // The picked farmer is flying on its own, so its copy here shrinks to nothing; the hovered one lifts a little.
      const [x, , z] = farmerSlot(i), s = f.node.id === hidden ? 0.0001 : i === hot ? 1.1 : 1, y = i === hot ? 0.04 : 0, k = HOLDING.scale * s;
      lots.push({ pos: [x, y, z], scale: [k, k, k] });
      HOLDING_PLANTS.forEach(([px, py, pz], j) => plants.push({ pos: [x + px * k, y + py * k, z + pz * k], rot: [0, i + j * 2.1, 0], scale: [k * 0.85, k * (0.75 + (f.node.kg / most) * 0.35), k * 0.85] }));
      bars.push({ pos: [x + FARMER_BAR[0] * s, y + FARMER_BAR[1], z + FARMER_BAR[2] * s], scale: [s, farmerHeight(f, most) * s, s], color: new Color(statusColor(t, f.status)) });
    });
    return { lots, plants, bars };
  }, [c, t, hidden, most, hot]);
  const pick = live ? (i: number) => onPick(c.farmers[i]!.node.id) : undefined, hover = live ? setOver : undefined;
  const f = hot !== null ? c.farmers[hot] : undefined;
  return <group ref={grid}>
    <Copies items={lots} geometry={geo} onPick={pick} onOver={hover} onOut={() => setOver(null)}><MassMaterial /></Copies>
    <Copies items={plants} geometry={kit.plant} castShadow={false}><LeafMaterial cut={0.45} /></Copies>
    <Copies items={bars} geometry={kit.bar} onPick={pick} onOver={hover} onOut={() => setOver(null)}><meshStandardMaterial color="#ffffff" roughness={0.5} /></Copies>
    {f && <Label position={[farmerSlot(hot!)[0], farmerHeight(f, most) + 0.35, farmerSlot(hot!)[2]]} priority={5}>
      <p className="font-medium">{f.node.label}</p>
      <p className="text-ink-2">{mt(f.node.kg)} sold · {f.node.detail}{f.moisture !== null && <> · {pct(f.moisture)}</>}</p>
      {f.offGrade && <p className="font-medium text-bad">Leaf in an off-grade lot</p>}
      {!f.offGrade && f.wet > 0 && <p className="font-medium text-warn">{int(f.wet)} wet bale {f.wet === 1 ? "card" : "cards"}</p>}
    </Label>}
  </group>;
}

/** The picked farmer, flying from its grid slot to the podium, where a moisture dial grows beside the leaf bar. */
function FlyingFarmer({ c, f, depth, grid, kit, onPick }: { c: Cluster; f: Farmer; depth: number; grid: RefObject<Group | null>; kit: Kit; onPick: () => void }) {
  const t = useTokens(), ref = useRef<Group>(null), i = c.farmers.indexOf(f), most = Math.max(...c.farmers.map((x) => x.node.kg));
  const geo = useMemo(() => holding(kit.p), [kit.p]);
  useDispose(geo);
  useFly(ref, { parent: grid, slot: farmerSlot(i), focused: depth >= 2, podium: FARMER_PODIUM, parked: depth >= 3, park: FARMER_PARK, spawn: f.node.id });
  const h = farmerHeight(f, most);
  const plants = useMemo(() => HOLDING_PLANTS.map(([x, y, z], j): Item => ({ pos: [x, y, z], rot: [0, i + j * 2.1, 0], scale: [0.85, 0.75 + (f.node.kg / most) * 0.35, 0.85] })), [i, f, most]);
  return <group ref={ref}>
    <Pick size={[0.5, 0.5, 0.46]} onPick={onPick} disabled={depth !== 1}>
      <group scale={HOLDING.scale}>
        <mesh geometry={geo} castShadow receiveShadow><MassMaterial /></mesh>
        <Copies items={plants} geometry={kit.plant}><LeafMaterial cut={0.45} /></Copies>
      </group>
      <Bar at={FARMER_BAR} height={h} width={0.08} color={statusColor(t, f.status)} />
    </Pick>
    {f.moisture !== null && <Grow on={depth === 2} at={[0.3, 0, 0.12]}><Gauge value={f.moisture} status={f.wet ? "warn" : "good"} size={0.09} /></Grow>}
    {depth === 2 && <Label position={[FARMER_BAR[0], h + 0.2, FARMER_BAR[2]]} priority={3}><p className="font-medium">{mt(f.node.kg)} sold</p><p className="text-ink-2">{f.node.detail}{f.moisture !== null && <> · {pct(f.moisture)} moisture</>}</p></Label>}
  </group>;
}

/* ── Level 2: the farmer's bale cards, each a pallet of jute-wrapped bales with a tag in its status colour ── */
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
    {depth === 2 && <Label position={[0, top + 0.3, 0]} priority={4}>
      <p className="font-medium">{b.node.label}</p>
      <p className="text-ink-2">{kg(b.node.kg)}{b.facts.moisture !== null && <> · {pct(b.facts.moisture)}</>}</p>
      {b.status === "bad" && <p className="font-medium text-bad">Off-grade lot</p>}
      {b.status === "warn" && <p className="font-medium text-warn">Wet</p>}
    </Label>}
  </group>;
}
function BaleRow({ f, depth, pick, kit, onPick }: { f: Farmer; depth: number; pick: string | null; kit: Kit; onPick: (id: string) => void }) {
  const row = useRef<Group>(null);
  useRise(row, depth >= 2, ROW_AT);
  return <>
    <group ref={row} />
    {f.bales.map((b, i) => <BaleStack key={b.node.id} b={b} i={i} n={f.bales.length} depth={depth} picked={pick === b.node.id} row={row} kit={kit} onPick={() => onPick(b.node.id)} />)}
  </>;
}

/* ── Level 3: one bale lifts off the pallet onto the scale, its jute falls open and the cured hands show ── */
const OPEN = { w: 1.0, h: 0.46, d: 0.72 };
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
      out.push({ pos: [-0.36 + k * 0.24, 0.07 + layer * 0.13, row ? 0.31 : -0.31], rot: [-Math.PI / 2 + 0.12, row ? Math.PI : 0, (k - 1.5) * 0.08], scale: [0.85, 0.85, 0.7] });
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
    <mesh position={[w / 2 + 0.25, 0.3, -d / 2]} castShadow><cylinderGeometry args={[0.025, 0.03, 0.8, 10]} /><meshStandardMaterial color={steel.color} roughness={steel.roughness} metalness={steel.metalness} /></mesh>
    <mesh position={[w / 2 + 0.25, 0.75, -d / 2 + 0.03]} rotation-x={-0.2}><boxGeometry args={[0.3, 0.17, 0.06]} /><meshStandardMaterial color={screen.color} roughness={screen.roughness} emissive={screen.emissive} emissiveIntensity={screen.glow} /></mesh>
    {wall([w, 0.03, d], [0, 0.015, 0], "x")}
    <group ref={(g) => { flaps.current[0] = g; }} position={[0, 0, d / 2]}>{wall([w, h, 0.03], [0, h / 2, 0], "x")}</group>
    <group ref={(g) => { flaps.current[1] = g; }} position={[0, 0, -d / 2]}>{wall([w, h, 0.03], [0, h / 2, 0], "x")}</group>
    <group ref={(g) => { flaps.current[2] = g; }} position={[w / 2, 0, 0]}>{wall([0.03, h, d], [0, h / 2, 0], "z")}</group>
    <group ref={(g) => { flaps.current[3] = g; }} position={[-w / 2, 0, 0]}>{wall([0.03, h, d], [0, h / 2, 0], "z")}</group>
    <Copies items={hands} geometry={kit.hand}><LeafMaterial cut={0.35} /></Copies>
    {b.facts.moisture !== null && <Grow on={depth >= 3} at={[-w / 2 - 0.35, 0, -0.1]}><Gauge value={b.facts.moisture} status={b.facts.moisture > WET_AT_BUYING ? "warn" : "good"} size={0.16} /></Grow>}
    {depth >= 3 && <Label position={[w / 2 + 0.25, 1.05, -d / 2]} priority={4}><p className="font-medium tabular-nums">{kg(b.node.kg)}</p><p className="text-ink-2">{b.facts.bales !== null ? `${int(b.facts.bales)} bales` : b.node.label}</p></Label>}
    {depth >= 3 && b.facts.moisture !== null && <Label position={[-w / 2 - 0.35, 0.62, -0.1]} priority={3}><p className="font-medium">{pct(b.facts.moisture)}</p><p className="text-ink-2">moisture, wet above {WET_AT_BUYING}%</p></Label>}
    {depth >= 3 && b.facts.grade && <Label position={[0, h + 0.3, 0]} priority={2}><p className="font-medium">{b.facts.grade}</p></Label>}
  </group>;
}

/** Where the bale's leaf went: green lot, processed lot, blend. One token per node, a bar for kg in, kg on the label. */
function Chain({ farms, b, depth, kit }: { farms: Farms; b: Bale; depth: number; kit: Kit }) {
  const t = useTokens(), ref = useRef<Group>(null), down = useMemo(() => farms.downstream(b.node.id), [farms, b]);
  const geos = useMemo(() => ({ green: lotCrate(kit.p), processed: carton(kit.p), blend: drum(kit.p) }), [kit.p]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  useRise(ref, depth >= 3, [0, 0, 0], -2);
  const kinds = ["green", "processed", "blend"] as const, line = finish(t, "line"), most = Math.max(1, ...kinds.flatMap((k) => down[k].map((x) => x.kg)));
  const word = { green: "Green lot", processed: "Processed lot", blend: "Blend" }, scale = { green: 0.62, processed: 0.55, blend: 0.5 };
  const status = (n: GraphNode): Status => (n.offGrade ? "bad" : "neutral");
  const toLot = { x: CHAIN_X.green - OPEN_PODIUM.pos.x, z: CHAIN_Z - OPEN_PODIUM.pos.z };
  return <group ref={ref}>
    {kinds.map((k, ci) => down[k].map(({ node, kg: flow }, j) => {
      const x = CHAIN_X[k], z = CHAIN_Z + j * 0.85, next = kinds[ci + 1];
      return <group key={node.id} position={[x, 0, z]}>
        <mesh geometry={geos[k]} scale={scale[k]} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
        <Bar at={[0.42, 0, 0]} height={0.15 + 0.6 * (flow / most)} width={0.08} color={statusColor(t, node.offGrade ? "bad" : "good")} />
        <mesh position-y={0.005} rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.4, 0.45, 40]} /><meshBasicMaterial color={statusColor(t, status(node))} toneMapped={false} /></mesh>
        {next && down[next].length > 0 && j === 0 && <mesh position={[(CHAIN_X[next] - x) / 2, 0.01, 0]} raycast={() => null}><boxGeometry args={[CHAIN_X[next] - x - 0.95, 0.02, 0.05]} /><meshStandardMaterial color={line.color} roughness={line.roughness} /></mesh>}
        <Label position={[0, 0.95, 0]} priority={3}><p className="text-ink-3">{word[k]}</p><p className="font-medium">{node.label}</p><p className="text-ink-2">{mt(flow)} in{node.offGrade ? " · off-grade" : ""}</p></Label>
      </group>;
    }))}
    {down.green.length > 0 && <mesh position={[OPEN_PODIUM.pos.x + toLot.x / 2, 0.01, OPEN_PODIUM.pos.z + toLot.z / 2]} rotation-y={Math.atan2(toLot.x, toLot.z)} raycast={() => null}>
      <boxGeometry args={[0.05, 0.02, Math.max(0.1, Math.hypot(toLot.x, toLot.z) - 1.3)]} /><meshStandardMaterial color={line.color} roughness={line.roughness} /></mesh>}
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
  const max = Math.max(1, ...(farms?.clusters.map((x) => x.node.kg) ?? []));
  return <>
    <group ref={field} />
    <group ref={stand} />
    <Station depth={depth} kit={kit} />
    {plots.map((s, i) => <ClusterPlot key={s.id} site={s} i={i} c={farms?.cluster.get(s.id) ?? null} depth={depth} focused={path[0] === s.id} max={max} field={field} kit={kit} onPick={() => go([s.id])} />)}
    {c && <FarmerGrid c={c} depth={depth} grid={grid} hidden={f?.node.id ?? null} kit={kit} onPick={(id) => go([c.node.id, id])} />}
    {c && f && <FlyingFarmer key={`fly-${f.node.id}`} c={c} f={f} depth={depth} grid={grid} kit={kit} onPick={() => go([c.node.id, f.node.id])} />}
    {c && f && <BaleRow key={`row-${f.node.id}`} f={f} depth={depth} pick={path[2] ?? null} kit={kit} onPick={(id) => go([c.node.id, f.node.id, id])} />}
    {farms && b && <OpenBale key={`open-${b.node.id}`} b={b} depth={depth} stand={stand} kit={kit} />}
    {farms && b && <Chain key={`chain-${b.node.id}`} farms={farms} b={b} depth={depth} kit={kit} />}
  </>;
}
