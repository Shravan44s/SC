"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { CanvasTexture, DoubleSide, RepeatWrapping, SRGBColorSpace, type Group, type MeshLambertMaterial, type Texture } from "three";
import type { JourneyStage } from "@/lib/contracts";
import { dec1, kg, mt, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Copies, FloorText, setCursor, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { useBuilt, useSurface } from "@/scenes/valley/build-parts";
import type { Mason } from "@/scenes/valley/build-mason";
import { Plant } from "@/scenes/valley/plant";
import type { ValleyData } from "@/scenes/valley/types";
import { useReducedMotion } from "@/store/prefs";
import { Bar, Pick, damp, spot, statusColor, useFly, type V3 } from "../kit";
import { BAR_PER_PCT, CARTON, PALLET, stackTop, stageId, type LotRow } from "./data";
import { STAGE_PROPS, carton, deck, dispatch, grit, palletBase, plinth, stem } from "./models";

/** Waterfall scale: 100 kg bought stands this tall. */
const H = 2.4;
/** Stage split scale: one stage's input stands this tall. */
const HS = 2.2;
const COL = 1.2, BW = 0.85, PLINTH = 0.06, DECK = 0.07;
export const PODIUM_LOT = spot([0, 0, 0]);
const PARK_LOT = spot([0, -6, 0]);
const PODIUM_STAGE = spot([0, 0, 1.5], [0, -0.18, 0]);
const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const colX = (i: number, n: number) => (i - (n - 1) / 2) * COL;
/** Leaf mass as tall as 100 kg, base at 0. Columns scale it down to their kilograms, so the leaf grain is never stretched. */
function leafUnit(k: Mason) { k.box("leaf", [BW, H, BW], [0, H / 2, 0], 0.03); }

/** Diagonal stripes on white, so a tinted material reads as "what was lost". */
function useHatch() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = "#fff"; g.lineWidth = 8;
    for (let k = -64; k <= 64; k += 16) { g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 64, 0); g.stroke(); }
    const x = new CanvasTexture(c); x.wrapS = x.wrapT = RepeatWrapping; x.colorSpace = SRGBColorSpace; x.repeat.set(2, 2);
    return x;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}
/** Eases a 0..1 value toward `on()`, instantly with reduced motion. */
function useOpen(on: () => boolean, rate = 0.03) {
  const v = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => { v.current += ((on() ? 1 : 0) - v.current) * (still ? 1 : damp(rate, dt)); });
  return v;
}
/** Sinks a group below the floor while `away`, and brings it back. */
function useSink(ref: RefObject<Group | null>, away: boolean, below: number) {
  const still = useReducedMotion();
  useFrame((_, dt) => { const g = ref.current; if (g) g.position.y += ((away ? -below : 0) - g.position.y) * (still ? 1 : damp(0.02, dt)); });
}
/** The share lost: paler where the loss is planned, as in the panel. */
function LostMaterial({ planned, hatch }: { planned: boolean; hatch: Texture }) {
  const t = useTokens();
  return <meshStandardMaterial color={t["bad-mark"]} map={hatch} transparent opacity={planned ? 0.45 : 0.85} depthWrite={false} roughness={0.7} />;
}
/** A built model as a plain mesh. */
function Prop({ draw, solid, position, scale = 1 }: { draw: (k: Mason) => void; solid: MeshLambertMaterial; position?: V3; scale?: number }) {
  return <mesh geometry={useBuilt(draw)} material={solid} position={position && [...position]} scale={scale} castShadow receiveShadow raycast={() => null} />;
}

/* ── Level 0: the dispatch bay, one pallet of cases per lot ── */
/** The plant itself, small, behind the bay. It sinks once you drill into a lot. */
export function Backdrop({ depth, data, at = [0, 0, -5.2], scale = 0.11 }: { depth: number; data: ValleyData; at?: V3; scale?: number }) {
  const g = useRef<Group>(null);
  useSink(g, depth > 0, 5);
  return <group ref={g}><group position={[...at]} scale={scale}><Plant active={false} item={null} onItem={() => {}} trace={null} data={data} /></group></group>;
}

function Stack({ layers, solid }: { layers: number; solid: MeshLambertMaterial }) {
  return <>
    <Prop draw={palletBase} solid={solid} />
    {Array.from({ length: layers }, (_, k) => <group key={k} position-y={PALLET + k * CARTON.step} rotation-y={(k % 2) * 0.04 - 0.02}><Prop draw={carton} solid={solid} /></group>)}
  </>;
}
/** Bars are judged against the other lots: half a point over the average threshing loss is worth a look. */
export const barStatus = (r: LotRow, rows: LotRow[]) => (r.lossPct > rows.reduce((a, x) => a + x.lossPct, 0) / Math.max(1, rows.length) + 0.5 ? "warn" : "good");
/** A short tag, so twelve of them fit side by side. The lot under the pointer shows its weight as well. */
function LotTag({ r, top, full, warn }: { r: LotRow; top: number; full: boolean; warn: boolean }) {
  return <Label position={[0, top + r.lossPct * BAR_PER_PCT + 0.32, 0]} priority={full ? 100 : r.lossPct} className={full ? undefined : "px-1.5 py-1"}>
    <p className="whitespace-nowrap font-semibold">{r.id}</p>
    {(full || warn) && <p className="whitespace-nowrap tabular-nums text-ink-2">{full ? `${pct(r.lossPct)} lost · ${mt(r.packedKg)}` : pct(r.lossPct)}</p>}
  </Label>;
}

/** Processed lots waiting at dispatch. Stack height is packed weight, the bar on top the threshing loss. */
export function Rack({ rows, hidden, depth, rackRef, onPick }: { rows: LotRow[]; hidden: string | null; depth: number; rackRef: RefObject<Group | null>; onPick: (id: string) => void }) {
  const t = useTokens(), solid = useSurface(), cartonGeo = useBuilt(carton), palletGeo = useBuilt(palletBase);
  const [hover, setOver] = useState<string | null>(null);
  const live = depth === 0, over = live ? hover : null;
  useEffect(() => () => setCursor(false), []);
  useSink(rackRef, !live, 4.5);
  const shown = useMemo(() => rows.filter((r) => r.id !== hidden), [rows, hidden]);
  const { cases, pallets, owner } = useMemo(() => {
    const cases: Item[] = [], pallets: Item[] = [], owner: string[] = [];
    for (const r of shown) {
      pallets.push({ pos: [r.slot[0], 0, r.slot[2]] });
      for (let k = 0; k < r.layers; k++) { cases.push({ pos: [r.slot[0], PALLET + k * CARTON.step, r.slot[2]], rot: [0, (k % 2) * 0.04 - 0.02, 0] }); owner.push(r.id); }
    }
    return { cases, pallets, owner };
  }, [shown]);
  const hot = over ? rows.find((r) => r.id === over) : undefined;
  return <group ref={rackRef}>
    <Prop draw={dispatch} solid={solid} />
    <Copies items={pallets} geometry={palletGeo}><primitive object={solid} attach="material" /></Copies>
    <Copies items={cases} geometry={cartonGeo} onOver={live ? (i) => { setOver(owner[i]!); setCursor(true); } : undefined} onOut={live ? () => { setOver(null); setCursor(false); } : undefined}
      onPick={live ? (i) => { setCursor(false); onPick(owner[i]!); } : undefined}><primitive object={solid} attach="material" /></Copies>
    {hot && <mesh position={[hot.slot[0], stackTop(hot.layers) / 2, hot.slot[2]]} scale={1.06} raycast={() => null}>
      <boxGeometry args={[0.9, stackTop(hot.layers), 0.9]} /><meshBasicMaterial color={t.accent} transparent opacity={0.2} depthWrite={false} />
    </mesh>}
    {rows.map((r) => <FloorText key={r.id} text={r.id} position={[r.slot[0] - 0.36, 0.006, r.slot[2] + 0.62]} height={0.15} tone="ink-2" />)}
    {shown.map((r) => {
      const top = stackTop(r.layers);
      return <group key={r.id} position={[r.slot[0], 0, r.slot[2]]}>
        <Bar at={[0, top, 0]} height={r.lossPct * BAR_PER_PCT} width={0.2} color={statusColor(t, barStatus(r, rows))} />
        {live && <LotTag r={r} top={top} full={over === r.id} warn={barStatus(r, rows) === "warn"} />}
      </group>;
    })}
  </group>;
}

/* ── Level 1: the lot as a waterfall of stages ───────────── */
/**
 * The picked lot. It leaves its slot looking like its pallet of cases, and on the podium opens into one column per stage:
 * the leaf is what is left of every 100 kg bought, the hatched slab peeling off its top is what that stage lost.
 */
export function LotMass({ row, stages, depth, stage, rackRef, massRef, onOpen, onPick, color }: {
  row: LotRow; stages: JourneyStage[] | undefined; depth: number; stage: string | null;
  rackRef: RefObject<Group | null>; massRef: RefObject<Group | null>; onOpen: () => void; onPick: (id: string) => void; color: string;
}) {
  const t = useTokens(), solid = useSurface(), hatch = useHatch(), leaf = useBuilt(leafUnit);
  useFly(massRef, { parent: rackRef, slot: row.slot, focused: depth >= 1, podium: PODIUM_LOT, parked: depth >= 2, park: PARK_LOT, spawn: row.id });
  const open = useOpen(() => depth >= 2 || (depth >= 1 && !!stages && !!massRef.current && massRef.current.position.distanceTo(PODIUM_LOT.pos) < 0.5));
  const closed = useRef<Group>(null), cols = useRef<(Group | null)[]>([]);
  const n = stages?.length ?? 0, top = stackTop(row.layers);
  // The worst loss nobody planned for is the one to look at.
  const worst = stages?.filter((s) => !s.plannedLoss).sort((a, b) => b.lossPct - a.lossPct)[0];
  useFrame(() => {
    const e = smooth(open.current);
    if (closed.current) { closed.current.scale.setScalar(Math.max(0.001, 1 - e)); closed.current.visible = e < 0.98; }
    // Columns fan out from the stack's footprint, each growing as it goes, staggered left to right.
    cols.current.forEach((c, i) => {
      if (!c) return;
      const k = smooth(Math.min(1, Math.max(0, e * 1.4 - (i / Math.max(1, n)) * 0.4)));
      c.position.x = colX(i, n) * e; c.scale.setScalar(Math.max(0.001, k)); c.visible = k > 0.01;
    });
  });
  return <group ref={massRef}>
    {/* Back in its slot it stands in for the rack's stack, so it must pick and label like one. */}
    <group ref={closed}>
      <group position-y={top / 2}><Pick size={[0.9, top, 0.9]} disabled={depth !== 0} onPick={onOpen}><group position-y={-top / 2}><Stack layers={row.layers} solid={solid} /></group></Pick></group>
      <Bar at={[0, top, 0]} height={row.lossPct * BAR_PER_PCT} width={0.2} color={color} />
      {depth === 0 && <LotTag r={row} top={top} full={false} warn={color !== statusColor(t, "good")} />}
    </group>
    {stages?.map((s, i) => {
      const before = i === 0 ? 100 : stages[i - 1]!.remainingPer100, kept = (s.remainingPer100 / 100) * H, lost = Math.max(0.02, ((before - s.remainingPer100) / 100) * H), all = (before / 100) * H;
      const id = stageId(s), live = depth === 1, draw = STAGE_PROPS[s.name];
      const status = s.plannedLoss ? "neutral" : s === worst ? "warn" : "good";
      return <group key={id} ref={(g) => { cols.current[i] = g; }} visible={false}>
        <Prop draw={plinth} solid={solid} />
        <mesh position={[0, PLINTH / 2, 0.505]} raycast={() => null}><boxGeometry args={[1, PLINTH * 0.6, 0.012]} /><meshBasicMaterial color={statusColor(t, status)} toneMapped={false} /></mesh>
        {draw && <Prop draw={draw} solid={solid} position={[0, 0, 0.88]} />}
        <group visible={!(depth >= 1 && id === stage)} position-y={PLINTH}>
          <group position-y={all / 2}><Pick size={[BW, all + 0.1, BW]} disabled={!live} onPick={() => onPick(id)}><group position-y={-all / 2}>
            <mesh geometry={leaf} material={solid} scale-y={kept / H} castShadow receiveShadow />
            {/* Peeled a little off the top, so the loss reads as coming away from the mass. */}
            <mesh position={[0.08, kept + lost / 2 + 0.05, 0.06]} rotation-z={-0.08}><boxGeometry args={[BW, lost, BW]} /><LostMaterial planned={s.plannedLoss} hatch={hatch} /></mesh>
          </group></Pick></group>
          {live && <Label position={[0, all + 0.45, 0]} priority={s === worst ? 3 : 2}>
            <p className="whitespace-nowrap font-semibold">{s.name}</p>
            {s === worst && <p className="whitespace-nowrap tabular-nums text-ink-2">−{pct(s.lossPct)}, not planned</p>}
          </Label>}
        </group>
        {/* The step down to the next stage, so the columns read as one falling line. */}
        {i < n - 1 && <mesh position={[COL / 2, PLINTH + kept, 0]} raycast={() => null}><boxGeometry args={[COL - BW, 0.02, 0.06]} /><meshBasicMaterial color={t["ink-3"]} toneMapped={false} /></mesh>}
      </group>;
    })}
    {/* What was bought: 100 kg, the line every column falls from. */}
    {n > 0 && depth >= 1 && <group position={[0, PLINTH + H, -BW / 2]}>
      <mesh raycast={() => null}><boxGeometry args={[n * COL, 0.015, 0.015]} /><meshBasicMaterial color={t["ink-3"]} transparent opacity={0.6} toneMapped={false} /></mesh>
    </group>}
  </group>;
}

/* ── Level 2: one stage split into what came out and what was lost ── */
/** A dial that fills to a score out of 100. */
function Gauge({ value, opacity }: { value: number; opacity: number }) {
  const t = useTokens(), len = (Math.min(100, Math.max(0, value)) / 100) * Math.PI * 2;
  return <>
    <mesh position-z={-0.03} raycast={() => null}><circleGeometry args={[0.5, 48]} /><meshStandardMaterial color={t["scene-machine"]} transparent opacity={0.85 * opacity} roughness={0.5} side={DoubleSide} /></mesh>
    <mesh raycast={() => null}><ringGeometry args={[0.34, 0.44, 64]} /><meshBasicMaterial color={t["line-strong"]} transparent opacity={0.5 * opacity} side={DoubleSide} depthWrite={false} toneMapped={false} /></mesh>
    <mesh position-z={0.005} raycast={() => null}><ringGeometry args={[0.34, 0.44, 64, 1, Math.PI / 2 - len, len]} /><meshBasicMaterial color={t.accent} transparent opacity={opacity} side={DoubleSide} depthWrite={false} toneMapped={false} /></mesh>
  </>;
}
/** What a stage threw out, as a heap: stems and grit, more of it the bigger the loss. */
function Heap({ lossPct, solid }: { lossPct: number; solid: MeshLambertMaterial }) {
  const stemGeo = useBuilt(stem), gritGeo = useBuilt(grit);
  const { sticks, bits } = useMemo(() => {
    const n = Math.max(6, Math.min(60, Math.round(lossPct * 3))), sticks: Item[] = [], bits: Item[] = [];
    // A fixed scatter, so the heap looks the same every visit.
    const r = (i: number, s: number) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < n; i++) {
      const a = r(i, 1) * Math.PI * 2, d = Math.sqrt(r(i, 2)) * 0.42, h = (0.42 - d) * 0.5 * r(i, 3) + 0.02;
      (i % 3 === 2 ? bits : sticks).push({ pos: [Math.cos(a) * d, h, Math.sin(a) * d], rot: [r(i, 4) * 0.6, r(i, 5) * Math.PI, r(i, 6) * 0.6] });
    }
    return { sticks, bits };
  }, [lossPct]);
  return <>
    <Copies items={sticks} geometry={stemGeo}><primitive object={solid} attach="material" /></Copies>
    <Copies items={bits} geometry={gritGeo}><primitive object={solid} attach="material" /></Copies>
  </>;
}

export function StageSplit({ s, index, n, before, depth, massRef, splitRef }: {
  s: JourneyStage; index: number; n: number; before: number; depth: number; massRef: RefObject<Group | null>; splitRef: RefObject<Group | null>;
}) {
  const t = useTokens(), hatch = useHatch(), solid = useSurface(), leaf = useBuilt(leafUnit);
  useFly(splitRef, { parent: massRef, slot: [colX(index, n), PLINTH, 0], focused: depth >= 2, podium: PODIUM_STAGE, spawn: stageId(s) });
  const split = useOpen(() => depth >= 2 && !!splitRef.current && splitRef.current.position.distanceTo(PODIUM_STAGE.pos) < 0.4, 0.04);
  const keep = useRef<Group>(null), lose = useRef<Group>(null), extra = useRef<Group>(null);
  const [fade, setFade] = useState(0);
  // Closed it matches its waterfall column; split it is scaled to its own input, so kept and lost add up to the input line.
  const kept0 = (s.remainingPer100 / 100) * H, lost0 = Math.max(0.02, ((before - s.remainingPer100) / 100) * H);
  const kept1 = (s.outputKg / Math.max(1, s.inputKg)) * HS, lost1 = Math.max(0.02, (s.lossKg / Math.max(1, s.inputKg)) * HS);
  const draw = STAGE_PROPS[s.name];
  useFrame(() => {
    const e = smooth(split.current), kh = lerp(kept0, kept1, e), lh = lerp(lost0, lost1, e), lift = DECK * e;
    if (keep.current) { keep.current.position.set(-0.6 * e, lift, 0); keep.current.scale.y = kh / H; }
    if (lose.current) {
      lose.current.position.set(lerp(0.08, 0.65, e), lerp(kept0 + 0.05, lift, e) + lh / 2, lerp(0.06, 0, e));
      lose.current.rotation.z = lerp(-0.08, 0, e); lose.current.scale.y = lh;
    }
    if (extra.current) { extra.current.visible = e > 0.02; extra.current.scale.setScalar(Math.max(0.001, e)); }
    // Labels and the gauge fade in only once the split has happened. Rounded so React is not asked every frame.
    const f = Math.round(e * 10) / 10;
    if (f !== fade) setFade(f);
  });
  const done = depth >= 2 && fade >= 0.9;
  return <group ref={splitRef}>
    <group ref={keep}><mesh geometry={leaf} material={solid} castShadow receiveShadow raycast={() => null} /></group>
    <group ref={lose}><mesh raycast={() => null}><boxGeometry args={[BW, 1, BW]} /><LostMaterial planned={s.plannedLoss} hatch={hatch} /></mesh></group>
    <group ref={extra} visible={false}>
      {/* Both halves stand on weighbridges, so the split reads as weighed. */}
      <Prop draw={deck} solid={solid} position={[-0.6, 0, 0]} />
      <Prop draw={deck} solid={solid} position={[0.65, 0, 0]} />
      <group position={[1.05, 0, 0.95]}><Heap lossPct={s.lossPct} solid={solid} /></group>
      {draw && <Prop draw={draw} solid={solid} position={[-1.85, 0, 0.3]} scale={1.4} />}
      {/* Input line: kept plus lost reach it. */}
      <mesh position={[0, DECK + HS, -BW / 2]} raycast={() => null}><boxGeometry args={[2.3, 0.015, 0.015]} /><meshBasicMaterial color={t["ink-3"]} transparent opacity={0.6 * fade} toneMapped={false} /></mesh>
      {/* Planned-loss flag on the lost block. */}
      <group position={[0.65 + BW / 2 - 0.06, DECK + lost1, 0]}>
        <mesh position-y={0.25} raycast={() => null}><cylinderGeometry args={[0.012, 0.012, 0.5, 8]} /><meshStandardMaterial color={t["ink-2"]} /></mesh>
        <mesh position={[0.13, 0.42, 0]} raycast={() => null}><planeGeometry args={[0.26, 0.15]} /><meshStandardMaterial color={statusColor(t, s.plannedLoss ? "neutral" : "bad")} side={DoubleSide} /></mesh>
      </group>
      <group position={[1.95, 1.2, -0.1]}><Gauge value={s.quality} opacity={fade} /></group>
    </group>
    {done && <>
      <Label position={[-0.6, DECK + kept1 + 0.35, 0]} priority={3}><p className="whitespace-nowrap font-semibold">Came out</p><p className="whitespace-nowrap tabular-nums text-ink-2">{kg(s.outputKg)}</p></Label>
      <Label position={[0.65, DECK + lost1 + 0.9, 0]} priority={3}><p className="whitespace-nowrap font-semibold">Lost {pct(s.lossPct)}</p><p className="whitespace-nowrap tabular-nums text-ink-2">{kg(s.lossKg)}</p>{!s.plannedLoss && <p className="whitespace-nowrap text-ink-2">Not planned</p>}</Label>
      {draw && <Label position={[-1.85, 1.15, 0.3]} priority={2}><p className="whitespace-nowrap font-semibold">Went in</p><p className="whitespace-nowrap tabular-nums text-ink-2">{kg(s.inputKg)}</p></Label>}
      <Label position={[1.95, 2, -0.1]} priority={2}><p className="whitespace-nowrap font-semibold">Leaf quality</p><p className="whitespace-nowrap tabular-nums text-ink-2">{dec1(s.quality)} out of 100</p></Label>
    </>}
  </group>;
}
