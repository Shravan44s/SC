"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BoxGeometry, Color, EdgesGeometry, MathUtils, type Group, type MeshLambertMaterial } from "three";
import type { LotAgeing } from "@/lib/contracts";
import { AS_OF, DAY_MS, toMs } from "@/lib/dates";
import { dec1, day, dayYear, int, mt, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Copies, FloorText, setCursor, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { Built, Signs, useBuilt, useSurface, type Sign } from "@/scenes/valley/build-parts";
import { usePalette } from "@/scenes/valley/palette";
import { useReducedMotion } from "@/store/prefs";
import { Bar, Pick, damp, spot, statusColor, useDamped, useFly, type Spot, type V3 } from "../kit";
import type { Aisle } from "./aisles";
import { CASE, ROW_SCALE, rowOf, stackOf, yardOf, type Stack } from "./layout";
import { TAG, bayShape, caseBand, caseBandOpen, caseBody, caseInside, caseLid, caseOpen, caseStraps, hygrometer, liftShape, palletShape, probe, stand, walkway, workerShape } from "./models";

export interface Picked { aisle: Aisle | null; lot: LotAgeing | null; caseIdx: number | null; depth: number }
interface Pickers { onAisle: (id: string) => void; onLot: (id: string) => void; onCase: (i: number) => void }

const LOT_AT: V3 = [0, 0, 0.9], CASE_PODIUM = spot([0, 0.62, 1.45], [0, -0.28, 0], 3);
const skip = () => null;
export const daysText = (l: LotAgeing) => (l.daysLeft === null ? l.statusLabel : l.daysLeft >= 0 ? `${int(l.daysLeft)} days left` : `Closed ${int(-l.daysLeft)} days ago`);

/** Scales its children in when `on`, and back out when not, so the data pieces of a level arrive and leave rather than pop. */
function Grow({ children, on = true, axis = "y" }: { children: ReactNode; on?: boolean; axis?: "y" | "x" | "all" }) {
  const g = useRef<Group>(null), v = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => {
    v.current += ((on ? 1 : 0) - v.current) * (still ? 1 : damp(0.03, dt));
    const s = Math.max(0.0001, v.current);
    if (!g.current) return;
    g.current.scale.set(axis === "y" ? 1 : s, axis === "x" ? 1 : s, axis === "all" ? s : 1);
    g.current.visible = v.current > 0.002;
  });
  return <group ref={g}>{children}</group>;
}
/** A prop that drives (damped) to a spot set per level, never jumping. */
function Prop({ draw, solid, to }: { draw: Parameters<typeof Built>[0]["draw"]; solid: MeshLambertMaterial; to: Spot }) {
  const g = useRef<Group>(null), still = useReducedMotion(), first = useRef(true);
  useFrame((_, dt) => {
    if (!g.current) return;
    const k = first.current || still ? 1 : damp(0.08, dt);
    first.current = false;
    g.current.position.lerp(to.pos, k); g.current.quaternion.slerp(to.quat, k); g.current.scale.lerp(to.scale, k);
  });
  return <group ref={g}><Built draw={draw} material={solid} /></group>;
}
/** Holds the last non-null value, so things can play their way out after the path drops them. */
function useLast<T>(v: T | null): T | null {
  const [last, setLast] = useState(v);
  if (v !== null && v !== last) setLast(v);
  return v ?? last;
}
/** An invisible box that takes the pointer for a whole group. */
const Hit = ({ size }: { size: V3 }) => <mesh><boxGeometry args={[...size]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>;

/** One lot's rack bay. Slides along the row as the lots spread. */
function Bay({ x, stack, solid }: { x: number; stack: Stack; solid: MeshLambertMaterial }) {
  const g = useRef<Group>(null), at = useDamped(x, 0.012);
  useFrame(() => g.current?.position.setX(at.current));
  return <group ref={g} position-x={x}><Built draw={bayShape(stack.cols, stack.levels)} material={solid} /></group>;
}

/** One lot: pallets and cases in its bay, a status band on every case. Flies out of the row to the podium; one case can fly on from it. */
function LotStack({ lot, stack, parent, slot, row, chosen, depth, caseIdx, solid, pick }: {
  lot: LotAgeing; stack: Stack; parent: RefObject<Group | null>; slot: V3; row: boolean; chosen: boolean; depth: number; caseIdx: number | null; solid: MeshLambertMaterial; pick: Pickers;
}) {
  const t = useTokens(), p = usePalette(), ref = useRef<Group>(null), color = statusColor(t, lot.status);
  const s = Math.min(1.7, 2.6 / stack.w, 2 / stack.h);
  const [podium, park] = useMemo(() => [spot(LOT_AT, [0, -0.3, 0], s), spot([0, -4, 0.9], [0, -0.3, 0], s)], [s]);
  useFly(ref, { parent, slot, focused: chosen && depth >= 2, podium, parked: chosen && depth >= 3, park, spawn: lot.id });
  // The case last opened stays a separate model in its slot, so stepping back plays its flight in reverse.
  const last = useLast(chosen ? caseIdx : null);
  const body = useBuilt(caseBody), band = useBuilt(caseBand), straps = useBuilt(caseStraps), pal = useBuilt(palletShape);
  const { cases, bands, ties, pallets } = useMemo(() => {
    const mark = new Color(color), kraft = new Color(p.cured).lerp(new Color(p.wall), 0.34).lerp(mark, lot.status === "bad" ? 0.16 : 0.06), white = new Color(1, 1, 1);
    const hide = (i: number) => (i === last ? [0, 0, 0] as const : undefined);
    // Each case a touch lighter or darker, and a hair off square, so the stack reads as real cartons.
    const cases = stack.cases.map((pos, i): Item => ({ pos, rot: [0, (((i * 29) % 7) - 3) * 0.008, 0], scale: hide(i), color: kraft.clone().multiplyScalar(0.92 + ((i * 37) % 13) / 80) }));
    return { cases, bands: cases.map((c): Item => ({ ...c, color: mark })), ties: lot.offGrade ? cases.map((c): Item => ({ ...c, color: white })) : [], pallets: stack.pallets.map((pos): Item => ({ pos, color: white })) };
  }, [stack, color, last, p, lot.status, lot.offGrade]);
  const open = chosen && depth === 2, [over, setOver] = useState<number | null>(null);
  const hovered = open && over !== null ? stack.cases[over] : undefined;
  const look = <primitive object={solid} attach="material" />;
  return <>
    <group ref={ref}>
      <Copies items={pallets} geometry={pal}>{look}</Copies>
      <Copies items={cases} geometry={body} onPick={open ? (i) => { setCursor(false); pick.onCase(i); } : undefined}
        onOver={open ? (i) => { setOver(i); setCursor(true); } : undefined} onOut={open ? () => { setOver(null); setCursor(false); } : undefined}>{look}</Copies>
      <Copies items={bands} geometry={band} castShadow={false}>{look}</Copies>
      <Copies items={ties} geometry={straps} castShadow={false}>{look}</Copies>
      {hovered && <mesh position={[...hovered]} scale={1.1} raycast={skip}><boxGeometry args={[CASE.w, CASE.h, CASE.d]} /><meshBasicMaterial color={t.accent} transparent opacity={0.3} depthWrite={false} /></mesh>}
      {row && depth === 1 && <>
        <group position-y={stack.h / 2}><Pick size={[stack.w, stack.h, stack.d]} onPick={() => pick.onLot(lot.id)}><Hit size={[stack.w, stack.h, stack.d]} /></Pick></group>
        <Label position={[0, stack.h + 0.62, 0]} priority={lot.status === "bad" ? 2 : 1} onPick={() => pick.onLot(lot.id)}>
          <p className="flex items-center gap-1.5 whitespace-nowrap font-semibold"><span aria-hidden className="size-2 rounded-full" style={{ background: color }} />{lot.id}</p>
          {lot.status !== "good" && <p className="whitespace-nowrap">{daysText(lot)}</p>}
        </Label>
      </>}
      {chosen && depth === 2 && <Label position={[0, stack.h + 0.25, 0]} priority={3}><span className="font-semibold">{lot.actionLabel}</span></Label>}
    </group>
    {last !== null && stack.cases[last] && <OpenCase key={last} parent={ref} slot={stack.cases[last]!} color={color} focused={chosen && depth >= 3 && caseIdx === last} solid={solid} n={last + 1} of={stack.n} lot={lot} />}
  </>;
}

/** A case that flies to the podium and lifts its lid on the leaf inside. */
function OpenCase({ parent, slot, color, focused, solid, n, of, lot }: { parent: RefObject<Group | null>; slot: V3; color: string; focused: boolean; solid: MeshLambertMaterial; n: number; of: number; lot: LotAgeing }) {
  const p = usePalette(), ref = useRef<Group>(null), lid = useRef<Group>(null), lidT = useRef(0), still = useReducedMotion();
  useFly(ref, { parent, slot, focused, podium: CASE_PODIUM, spawn: slot.join() });
  useFrame((_, dt) => {
    const arrived = !!ref.current && ref.current.position.distanceTo(CASE_PODIUM.pos) < 0.3;
    lidT.current += ((focused && arrived ? 1 : 0) - lidT.current) * (still ? 1 : damp(0.04, dt));
    if (lid.current) lid.current.rotation.x = -MathUtils.smoothstep(lidT.current, 0, 1) * 1.95;
  });
  const kraft = useMemo(() => new Color(p.cured).lerp(new Color(p.wall), 0.34), [p]), { h, d } = CASE;
  const items = useMemo<Item[]>(() => [{ pos: [0, 0, 0], color: kraft }], [kraft]);
  const band = useMemo<Item[]>(() => [{ pos: [0, 0, 0], color: new Color(color) }], [color]);
  // What the label says is what the lot record says.
  const tag = useMemo<Sign[]>(() => {
    const ink = "#171b22", soft = "#4a505c", left = TAG.x - TAG.w / 2 + 0.012, row = (text: string, y: number, size: number, c: string): Sign => ({ text, pos: [left, TAG.y + y, TAG.z], h: size, color: c, align: "left" });
    return [row(lot.id, 0.051, 0.026, ink), row(`Case ${n} of ${of}`, 0.024, 0.0135, ink), row(`${lot.gradeName}, crop ${lot.cropYear}`, 0.003, 0.0125, soft), ...(lot.windowCloses ? [row(`Window closes ${dayYear(lot.windowCloses)}`, -0.018, 0.0115, soft)] : [])];
  }, [lot, n, of]);
  const geo = useBuilt(caseOpen), bandGeo = useBuilt(caseBandOpen), lidGeo = useBuilt(caseLid), look = <primitive object={solid} attach="material" />;
  return <group ref={ref}>
    <Copies items={items} geometry={geo}>{look}</Copies>
    <group ref={lid} position={[0, h / 2, -d / 2]}><Copies items={items} geometry={lidGeo}>{look}</Copies></group>
    <Copies items={band} geometry={bandGeo} castShadow={false}>{look}</Copies>
    <Built draw={caseInside} material={solid} />
    <Signs items={tag} lit={0.15} />
  </group>;
}

/** One aisle as a rack row. On the overview it sits in its store's column; picked, it flies to the centre and its bays pull apart. */
function Row({ a, yard, slot, maxRisk, picked, solid, pick }: { a: Aisle; yard: RefObject<Group | null>; slot: V3; maxRisk: number; picked: Picked; solid: MeshLambertMaterial; pick: Pickers }) {
  const t = useTokens(), ref = useRef<Group>(null), floor = useRef<Group>(null), end = useRef<Group>(null), { depth } = picked, chosen = picked.aisle?.id === a.id;
  const stacks = useMemo(() => a.lots.map((l) => stackOf(l.currentKg)), [a]);
  const packed = useMemo(() => rowOf(stacks, 0.02), [stacks]), wide = useMemo(() => rowOf(stacks, 0.85), [stacks]);
  const lay = chosen && depth >= 1 ? wide : packed, s = Math.min(0.8, 5.4 / (wide.width + 1.6)), tall = Math.max(...stacks.map((x) => x.h)) + 0.1, deep = stacks[0]?.d ?? 0.9;
  const [podium, park, away] = useMemo(() => [spot([0, 0, 0], [0, 0, 0], s), spot([0, -4, -0.6], [0, 0, 0], s), spot([slot[0], -4, slot[2]], [0, 0, 0], ROW_SCALE)], [s, slot]);
  useFly(ref, { parent: yard, slot, slotScale: ROW_SCALE, focused: chosen && depth >= 1, podium, parked: depth >= 1 && (!chosen || depth >= 2), park: chosen ? park : away, spawn: a.id });
  const width = useDamped(lay.width, 0.012);
  useFrame(() => { floor.current?.scale.setX(width.current + 1.4); end.current?.position.setX(width.current / 2 + 0.45); });
  const barH = a.atRiskKg > 0 ? 0.25 + 1.5 * (a.atRiskKg / maxRisk) : 0.06;
  const risk = a.atRiskKg > 0 ? `${mt(a.atRiskKg)} at risk` : "None at risk";
  return <>
    {/* Starts in its slot, so the lots that hang off it place themselves right on the first frame. */}
    <group ref={ref} position={[...slot]} scale={ROW_SCALE}>
      <group ref={floor}><Built draw={walkway} material={solid} castShadow={false} /></group>
      {stacks.map((st, i) => <Bay key={a.lots[i]!.id} x={lay.xs[i]!} stack={st} solid={solid} />)}
      <group ref={end}>
        <Bar at={[0, 0, 0.1]} height={barH} width={0.28} color={statusColor(t, a.atRiskKg > 0 ? "bad" : "good")} />
        <group position={[0.42, 0, -0.1]} scale={0.7}><Built draw={hygrometer} material={solid} /></group>
        {depth === 0 && <Label position={[0, Math.max(barH, 1.5) + 0.4, 0]} priority={a.atRiskKg > 0 ? 2 : 1} onPick={() => pick.onAisle(a.id)}><span className="font-semibold">{a.id === "R" ? a.label : a.id}</span>{a.atRiskKg > 0 && <><br /><span className="text-ink-2">{risk}</span></>}</Label>}
        {chosen && depth === 1 && <>
          {a.atRiskKg > 0 && <Label position={[0, barH + 0.3, 0.1]} priority={2}><span className="font-semibold">{risk}</span></Label>}
        </>}
      </group>
      {depth === 0 && <group position={[0.25, tall / 2, 0]}><Pick size={[packed.width + 1.2, tall, deep + 0.3]} onPick={() => pick.onAisle(a.id)}><Hit size={[packed.width + 1.2, tall, deep + 0.3]} /></Pick></group>}
    </group>
    {a.lots.map((l, i) => <LotStack key={l.id} lot={l} stack={stacks[i]!} parent={ref} slot={[lay.xs[i]!, 0, 0]} row={chosen} chosen={chosen && picked.lot?.id === l.id} depth={depth} caseIdx={picked.caseIdx} solid={solid} pick={pick} />)}
  </>;
}

/** The lot's life on the floor: its ageing window, the planned use (red past the close), and today. */
function Timeline({ lot, on }: { lot: LotAgeing; on: boolean }) {
  const t = useTokens(), W = 5.2, Z = 2.55;
  if (!lot.windowOpens || !lot.windowCloses) return on ? <Label position={[0, 0.3, Z]}>{lot.reason}</Label> : null;
  const now = toMs(AS_OF), opens = toMs(lot.windowOpens), closes = toMs(lot.windowCloses), pFrom = lot.plannedFrom ? toMs(lot.plannedFrom) : null, pTo = lot.plannedTo ? toMs(lot.plannedTo) : null;
  const from = Math.min(opens, now - 30 * DAY_MS), to = Math.max(closes, pTo ?? closes, now) + 25 * DAY_MS;
  const x = (ms: number) => -W / 2 + ((ms - from) / (to - from)) * W;
  const seg = (a: number, b: number, y: number, h: number, d: number, color: string, opacity = 1) => b > a && <mesh position={[(x(a) + x(b)) / 2, y + h / 2, 0]} raycast={skip}><boxGeometry args={[x(b) - x(a), h, d]} /><meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} roughness={0.6} /></mesh>;
  const post = (ms: number, h: number, color: string) => <mesh position={[x(ms), h / 2, 0]} castShadow raycast={skip}><cylinderGeometry args={[0.025, 0.025, h, 8]} /><meshStandardMaterial color={color} /></mesh>;
  return <group position={[0, 0.005, Z]}>
    <Grow axis="x" on={on}>
      {seg(from, to, 0, 0.02, 0.1, t["line-strong"])}
      {seg(opens, closes, 0, 0.05, 0.3, statusColor(t, lot.status), 0.6)}
      {pFrom !== null && pTo !== null && seg(pFrom, Math.min(pTo, closes), 0.05, 0.04, 0.12, t.ink)}
      {pFrom !== null && pTo !== null && seg(Math.max(pFrom, closes), pTo, 0.05, 0.04, 0.12, t["bad-mark"])}
    </Grow>
    <Grow on={on}>{post(now, 0.6, t.accent)}{post(opens, 0.35, t["ink-2"])}{post(closes, 0.8, statusColor(t, lot.status))}{pTo !== null && post(pTo, 0.45, pTo > closes ? t["bad-mark"] : t.ink)}</Grow>
    {on && <>
      <Label position={[x(now), 0, 0.5]} priority={2}>Today</Label>
      <Label position={[x(closes), 0, 0.5]} priority={3}>Closes {day(lot.windowCloses)}</Label>
      {lot.plannedTo && pTo !== null && pTo > closes && <Label position={[x(pTo), 0, 1]} priority={1}>Planned use ends {day(lot.plannedTo)}</Label>}
    </>}
  </group>;
}

const GAUGE_H = 1.5;
/** A glass tube filled to the reading, with the allowed band behind it when there is one, and a ring at an upper limit. */
function Gauge({ x, z, value, min, max, band, limit, color, title, text, on, bulb, near }: { x: number; z: number; value: number | null; min: number; max: number; band?: readonly [number, number]; limit?: number; color: string; title: string; text: string; on: boolean; /** Round foot of a thermometer. */ bulb?: boolean; /** Puts the label a row nearer the viewer, so neighbours do not hide each other. */ near?: boolean }) {
  const t = useTokens(), H = GAUGE_H, at = (v: number) => MathUtils.clamp((v - min) / (max - min), 0, 1) * H, fill = value === null ? 0.001 : Math.max(0.02, at(value));
  const metal = <meshStandardMaterial color={t["scene-machine"]} roughness={0.3} metalness={0.6} />;
  return <group position={[x, 0, z]}>
    <Grow on={on} axis="all">
      <mesh position-y={0.02} castShadow raycast={skip}><cylinderGeometry args={[0.23, 0.25, 0.04, 32]} /><meshStandardMaterial color={t["scene-structure"]} roughness={0.5} metalness={0.3} /></mesh>
      <mesh position-y={0.05} raycast={skip}><cylinderGeometry args={[0.15, 0.19, 0.04, 32]} />{metal}</mesh>
      <mesh position-y={H + 0.075} castShadow raycast={skip}><cylinderGeometry args={[0.1, 0.135, 0.05, 32]} />{metal}</mesh>
      {/* Back rail that carries the scale. */}
      <mesh position={[0.17, H / 2 + 0.06, -0.02]} raycast={skip}><boxGeometry args={[0.018, H, 0.02]} />{metal}</mesh>
      <Grow on={on}>
        {band && <mesh position={[0, 0.06 + (at(band[0]) + at(band[1])) / 2, -0.15]} raycast={skip}><boxGeometry args={[0.36, at(band[1]) - at(band[0]), 0.02]} /><meshBasicMaterial color={t["good-mark"]} transparent opacity={0.45} toneMapped={false} /></mesh>}
        <mesh position-y={fill / 2 + 0.06} raycast={skip}><cylinderGeometry args={[0.085, 0.085, fill, 24]} /><meshStandardMaterial color={color} roughness={0.25} emissive={color} emissiveIntensity={0.18} /></mesh>
        {bulb && <mesh position-y={0.14} raycast={skip}><sphereGeometry args={[0.125, 24, 16]} /><meshStandardMaterial color={color} roughness={0.25} emissive={color} emissiveIntensity={0.18} /></mesh>}
        {limit !== undefined && <mesh position-y={0.06 + at(limit)} rotation-x={Math.PI / 2} raycast={skip}><torusGeometry args={[0.135, 0.012, 8, 32]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>}
        {/* A long tick every quarter of the scale, short ones between. */}
        {Array.from({ length: 21 }, (_, i) => i / 20).map((f, i) => <mesh key={i} position={[i % 5 ? 0.195 : 0.21, 0.06 + f * H, -0.01]} raycast={skip}><boxGeometry args={[i % 5 ? 0.03 : 0.06, 0.008, 0.008]} /><meshBasicMaterial color={i % 5 ? t["ink-3"] : t["ink-2"]} toneMapped={false} /></mesh>)}
      </Grow>
      <mesh position-y={H / 2 + 0.06} renderOrder={2} raycast={skip}><cylinderGeometry args={[0.12, 0.12, H, 32, 1, true]} /><meshStandardMaterial color={t["scene-light"]} transparent opacity={t.dark ? 0.18 : 0.28} roughness={0.1} depthWrite={false} /></mesh>
    </Grow>
    {on && <Label position={[0, 0, near ? 1.5 : 0.62]} priority={2} className="text-center"><span className="whitespace-nowrap text-ink-2">{title}</span><br /><span className="whitespace-nowrap text-sm font-semibold">{text}</span></Label>}
  </group>;
}
const COLUMN = new EdgesGeometry(new BoxGeometry(1, 1, 1));
/** One part of the risk score: points scored, inside an outline as tall as the most it can score. */
function Part({ x, z, height, full, color }: { x: number; z: number; height: number; full: number; color: string }) {
  const t = useTokens();
  return <group position={[x, 0, z]}>
    <mesh position-y={0.015} receiveShadow raycast={skip}><boxGeometry args={[0.42, 0.03, 0.42]} /><meshStandardMaterial color={t["scene-structure"]} roughness={0.5} metalness={0.3} /></mesh>
    <Bar at={[0, 0.03, 0]} height={height} width={0.28} color={color} />
    <lineSegments geometry={COLUMN} position-y={0.03 + full / 2} scale={[0.31, full, 0.31]} raycast={skip}><lineBasicMaterial color={t["ink-2"]} toneMapped={false} /></lineSegments>
    <mesh position-y={0.03 + full / 2} scale={[0.31, full, 0.31]} renderOrder={2} raycast={skip}><boxGeometry /><meshBasicMaterial color={t["scene-light"]} transparent opacity={0.07} depthWrite={false} /></mesh>
  </group>;
}
/** Store conditions and the risk score beside the open case. */
function Readings({ lot, on, solid }: { lot: LotAgeing; on: boolean; solid: MeshLambertMaterial }) {
  const t = useTokens(), [lo, hi] = lot.moistureRange, m = lot.moisturePct, Z = 1.3, H = GAUGE_H, step = 0.6, first = 1.28;
  const humid = lot.parts.find((p) => /humidity/i.test(p.label));
  const mColor = statusColor(t, m === null ? "neutral" : m < lo || m > hi ? "bad" : "good");
  const top = Math.max(1, ...lot.parts.map((p) => p.max));
  const signs = useMemo<Sign[]>(() => {
    const scale = (x: number, min: number, max: number, unit: string): Sign[] => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ text: `${Math.round((min + f * (max - min)) * 10) / 10}${f === 1 ? unit : ""}`, pos: [x + 0.26, 0.06 + f * H, Z], h: 0.055, color: t["ink-2"], align: "left" }));
    return [...scale(-2.75, lo - 4, hi + 4, "%"), ...scale(-2.05, 0, 100, "%"), ...scale(-1.35, 0, 40, " °C")];
  }, [lo, hi, t, H]);
  return <>
    <Grow on={on} axis="all"><group position={[0, 0, 1.45]} rotation-y={-0.28}><Built draw={stand} material={solid} /></group><Built draw={probe} material={solid} /><Signs items={signs} lit={0.9} /></Grow>
    <Gauge on={on} x={-2.75} z={Z} value={m} min={lo - 4} max={hi + 4} band={lot.moistureRange} color={mColor} title="Leaf moisture" text={m === null ? "No sample" : pct(m)} />
    <Gauge on={on} near x={-2.05} z={Z} value={lot.humidityPct} min={0} max={100} limit={lot.humidityMaxPct} color={statusColor(t, humid ? (humid.points > 0 ? "bad" : "good") : lot.humidityPct > lot.humidityMaxPct ? "bad" : "good")} title="Store humidity" text={pct(lot.humidityPct, 0)} />
    <Gauge on={on} bulb x={-1.35} z={Z} value={lot.tempC} min={0} max={40} color={t.accent} title="Store air" text={`${dec1(lot.tempC)} °C`} />
    <Grow on={on}>{lot.parts.map((p, i) => <Part key={p.label} x={first + i * step} z={Z - 0.1} height={Math.max(0.02, (p.points / top) * H)} full={(p.max / top) * H} color={statusColor(t, p.points === 0 ? "good" : p.points >= p.max ? "bad" : "warn")} />)}</Grow>
    {on && lot.parts.filter((p) => p.points > 0).map((p, i) => <Label key={p.label} position={[first + i * step, 0, Z + (i % 2 ? 1.3 : 0.52)]} priority={2} className="max-w-28 px-1.5 text-center"><span className="text-ink-2">{p.label.replace(/ in window$/, "")}</span><br /><span className="whitespace-nowrap text-sm font-semibold">{int(p.points)} of {int(p.max)}</span></Label>)}
    {on && lot.score !== null && <Label position={[first + step * 1.5, H + 0.4, Z - 0.1]} priority={2}>Risk score <span className="font-semibold">{int(lot.score)} of 100</span></Label>}
  </>;
}

const FORK: Spot[] = [spot([0.1, 0, 2.9], [0, Math.PI / 2 + 0.3, 0], 0.34), spot([-3.6, 0, 0.5], [0, 0.35, 0], 0.62), spot([-2.3, 0, -0.6], [0, 0.5, 0], 0.62), spot([-2.3, -5, -0.6], [0, 0.5, 0], 0.62)];
const WALKER: Spot[] = [spot([0.5, 0, -2.6], [0, 2.4, 0], 0.4), spot([3.6, 0, 0.6], [0, -2.5, 0], 0.75), spot([2.2, 0, -0.3], [0, -2.6, 0], 0.85), spot([3.5, 0, -0.5], [0, -2.5, 0], 1.05)];

/** Everything on the podium. Every lot is always mounted, so any step back retraces the same path. */
export function WarehouseScene({ aisles, picked, pick }: { aisles: Aisle[]; picked: Picked; pick: Pickers }) {
  const solid = useSurface(), yard = useRef<Group>(null), { slots, signs } = useMemo(() => yardOf(aisles), [aisles]);
  const maxRisk = Math.max(1, ...aisles.map((a) => a.atRiskKg)), { depth } = picked, lot = useLast(picked.lot);
  return <>
    <group ref={yard} />
    <Grow on={depth === 0} axis="all">
      {signs.map((s) => <group key={s.text}>
        <FloorText text={s.text} position={s.pos} height={0.26} tone="ink-2" align="center" />
        <group position={[s.pos[0] - 1.9, 0, s.pos[2]]} scale={0.5}><Built draw={hygrometer} material={solid} /></group>
      </group>)}
    </Grow>
    {aisles.map((a) => <Row key={a.id} a={a} yard={yard} slot={slots.get(a.id) ?? [0, 0, 0]} maxRisk={maxRisk} picked={picked} solid={solid} pick={pick} />)}
    <Prop draw={liftShape} solid={solid} to={FORK[Math.min(depth, 3)]!} />
    <Prop draw={workerShape} solid={solid} to={WALKER[Math.min(depth, 3)]!} />
    {lot && <Timeline key={`t-${lot.id}`} lot={lot} on={depth === 2 && picked.lot?.id === lot.id} />}
    {lot && <Readings key={`r-${lot.id}`} lot={lot} solid={solid} on={depth === 3 && picked.lot?.id === lot.id} />}
  </>;
}
