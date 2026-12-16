"use client";
/**
 * Factory A drawn small enough for the podium: a production line (makers then packers), its machines,
 * a batch case of packs and a flip-top pack of 20. Sizes for the case, pack and cigarettes follow the
 * packaging explorer in factory-twin, so the same flights read the same way here.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, MathUtils, SRGBColorSpace, type Group, type Mesh } from "three";
import type { LineView, Status } from "@/lib/contracts";
import { useTokens, type Tokens } from "@/lib/tokens";
import { Copies, mix, Model, MovingCopies, setCursor, useCartonTexture, type Item, type Kit } from "@/scenes/shared/kit";
import { useReducedMotion } from "@/store/prefs";
import { damp, statusColor, type Spot, type V3 } from "../kit";

export type Machine = LineView["machines"][number];

/* ── Sizes ───────────────────────────────────────────────── */
export const LINE_W = 2.7, LINE_D = 1.0;
/** Machines stand in flow order along the line, makers first. */
export const machineX = (i: number, n: number) => (i - (n - 1) / 2) * 1.25;
export const CASE: V3 = [3.0, 1.0, 1.1];
export const PACK: V3 = [0.56, 0.88, 0.23];
const WALL = 0.04, CIG_R = 0.036;
/** 5 across, 4 deep, standing: 20 packs to a case. */
export const PACK_SLOTS: V3[] = Array.from({ length: 20 }, (_, i) => [((i % 5) - 2) * 0.57, -CASE[1] / 2 + WALL + PACK[1] / 2, (Math.floor(i / 5) - 1.5) * 0.245] as const);
/** 7/6/7 rows, the usual way 20 sticks pack. */
const CIG_SLOTS: V3[] = ([[-0.07, 7], [0, 6], [0.07, 7]] as const).flatMap(([z, n]) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * 0.076, -0.02, z] as const));

/* ── Small helpers ───────────────────────────────────────── */
/** A texture painted on a canvas with the page font. Disposed when it changes or unmounts. */
function usePrint(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, key: string) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d")!);
    const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; x.anisotropy = 8;
    return x;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, w, h]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
const FONT = "'Hanken Grotesk Variable', system-ui, sans-serif";

/** Damps 0 → 1 while `on`, and back. Everything that appears grows in through this, so nothing pops. */
export function useGrow(on: boolean, rate = 0.03) {
  const v = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => { const to = on ? 1 : 0; v.current = still ? to : v.current + (to - v.current) * damp(rate, dt); });
  return v;
}
/** A data bar that grows from the floor when shown and shrinks away when not. */
export function GrowBar({ at, height, width = 0.14, color, limit, shown = true }: { at: V3; height: number; width?: number; color: string; limit?: number; shown?: boolean }) {
  const t = useTokens(), g = useRef<Group>(null), cap = useRef<Mesh>(null), k = useGrow(shown);
  const h = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => {
    h.current = still ? height : h.current + (height - h.current) * damp(0.03, dt);
    const y = Math.max(0.001, h.current * k.current);
    if (g.current) { g.current.scale.y = y; g.current.position.y = y / 2; g.current.visible = k.current > 0.01; }
    if (cap.current) { cap.current.visible = k.current > 0.5; }
  });
  return <group position={[...at]}>
    <group ref={g}><mesh castShadow raycast={() => null}><boxGeometry args={[width, 1, width]} /><meshStandardMaterial color={color} roughness={0.45} /></mesh></group>
    {limit !== undefined && <mesh ref={cap} position-y={limit} raycast={() => null}><boxGeometry args={[width * 1.8, 0.022, width * 1.8]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>}
  </group>;
}

/* ── Machines ────────────────────────────────────────────── */
// Module functions so Model builds each shape once per mount.
function cabinet(k: Kit, w: number, h: number) {
  k.box("dark", [w + 0.04, 0.08, 0.64], [0, 0.04, 0], 0.02).box("machine", [w, h, 0.56], [0, 0.08 + h / 2, 0], 0.04).box("steel", [w + 0.04, 0.035, 0.6], [0, 0.1 + h, 0], 0.01);
  // Door seams, handles and a vent grille on the front.
  for (const x of [-w / 3, 0, w / 3]) k.box("dark", [0.006, h - 0.1, 0.006], [x, 0.08 + h / 2, 0.281], 0);
  for (const x of [-w / 6, w / 6]) k.box("steel", [0.012, 0.08, 0.02], [x + 0.05, 0.1 + h * 0.6, 0.29], 0.004);
  for (let i = 0; i < 4; i++) k.box("dark", [0.16, 0.01, 0.006], [-w / 2 + 0.14, 0.16 + i * 0.03, 0.281], 0);
}
function maker(k: Kit) {
  cabinet(k, 0.96, 0.42);
  // Tobacco feed: a square hopper with leaf showing at the top.
  k.box("structure", [0.32, 0.26, 0.38], [-0.28, 0.66, -0.06], 0.03).cyl("steel", 0.24, 0.12, 0.28, [-0.28, 0.93, -0.06], [0, Math.PI / 4, 0], 4).cyl("leafDeep", 0.2, 0.2, 0.02, [-0.28, 1.05, -0.06], [0, Math.PI / 4, 0], 4);
  // Garniture: the paper rod runs along the front to the cutter.
  k.box("dark", [0.7, 0.05, 0.12], [0.06, 0.57, 0.18], 0.01).cyl("paper", 0.014, 0.014, 0.72, [0.06, 0.61, 0.18], [0, 0, Math.PI / 2], 10)
    .cyl("steel", 0.075, 0.075, 0.1, [0.42, 0.63, 0.18], [Math.PI / 2, 0, 0], 20);
  // Filter tipping drums behind.
  for (const [x, r] of [[0.18, 0.06], [0.32, 0.07], [0.45, 0.05]] as const) k.cyl("steel", r, r, 0.3, [x, 0.66, -0.06], [Math.PI / 2, 0, 0], 18).cyl("dark", r * 0.4, r * 0.4, 0.32, [x, 0.66, -0.06], [Math.PI / 2, 0, 0], 10);
  // Guard over the rod: glass in a steel frame.
  k.box("glass", [0.8, 0.24, 0.015], [0.06, 0.68, 0.275], 0).box("steel", [0.82, 0.02, 0.02], [0.06, 0.8, 0.275], 0.005);
  for (const x of [-0.34, 0.46]) k.box("steel", [0.02, 0.26, 0.02], [x, 0.68, 0.275], 0.005);
  // Operator screen on an arm.
  k.cyl("steel", 0.012, 0.012, 0.36, [0.5, 0.72, 0.32], undefined, 8).box("dark", [0.2, 0.14, 0.03], [0.5, 0.94, 0.33], 0.01).box("screen", [0.17, 0.11, 0.005], [0.5, 0.94, 0.348], 0);
}
function packer(k: Kit) {
  cabinet(k, 0.84, 0.46);
  // Glass hood over the folding turret.
  k.box("glass", [0.66, 0.32, 0.46], [0.02, 0.76, -0.02], 0);
  for (const [x, z] of [[-0.31, -0.24], [0.35, -0.24], [-0.31, 0.2], [0.35, 0.2]] as const) k.box("steel", [0.02, 0.32, 0.02], [x, 0.76, z], 0.005);
  k.box("steel", [0.68, 0.02, 0.48], [0.02, 0.93, -0.02], 0.005);
  k.cyl("steel", 0.13, 0.13, 0.08, [-0.06, 0.74, -0.02], [Math.PI / 2, 0, 0], 20).cyl("dark", 0.05, 0.05, 0.1, [-0.06, 0.74, -0.02], [Math.PI / 2, 0, 0], 10).box("structure", [0.2, 0.12, 0.2], [0.2, 0.66, -0.02], 0.02);
  // Foil and film reels hung on the side.
  k.cyl("steel", 0.14, 0.14, 0.05, [-0.46, 0.5, 0.06], [0, 0, Math.PI / 2], 24).cyl("dark", 0.04, 0.04, 0.07, [-0.46, 0.5, 0.06], [0, 0, Math.PI / 2], 10)
    .cyl("glass", 0.11, 0.11, 0.05, [-0.46, 0.5, -0.18], [0, 0, Math.PI / 2], 24).cyl("dark", 0.035, 0.035, 0.07, [-0.46, 0.5, -0.18], [0, 0, Math.PI / 2], 10);
  // Outfeed chute where finished packs leave.
  k.box("dark", [0.26, 0.03, 0.16], [0.5, 0.45, 0.2], 0.01, [0, 0, -0.25]);
  k.cyl("steel", 0.012, 0.012, 0.36, [-0.36, 0.72, 0.32], undefined, 8).box("dark", [0.2, 0.14, 0.03], [-0.36, 0.94, 0.33], 0.01).box("screen", [0.17, 0.11, 0.005], [-0.36, 0.94, 0.348], 0);
}
const MACHINE_H = { maker: 1.06, packer: 0.96 };
const LIGHT_X = { maker: -0.5, packer: 0.42 };
/**
 * A maker or packer. Its status shows three ways: the band round its waist, the lit lamp on its stack light
 * (green, amber, red from the top down like the real thing) and the glow of its screen.
 */
export function MachineModel({ m }: { m: Machine }) {
  const t = useTokens(), w = m.kind === "maker" ? 0.98 : 0.86, c = statusColor(t, m.status), lx = LIGHT_X[m.kind];
  const lamp = (s: Status, y: number) => { const on = s === m.status; const col = statusColor(t, s); return <mesh key={s} position={[lx, y, -0.24]} raycast={() => null}><cylinderGeometry args={[0.03, 0.03, 0.05, 14]} /><meshStandardMaterial color={on ? col : mix(col, t["scene-machine"], 0.75)} emissive={on ? col : "#000000"} emissiveIntensity={on ? 1.1 : 0} roughness={0.3} /></mesh>; };
  return <group>
    <Model draw={m.kind === "maker" ? maker : packer} />
    <mesh position={[0, 0.42, 0]} raycast={() => null}><boxGeometry args={[w + 0.006, 0.045, 0.566]} /><meshStandardMaterial color={c} roughness={0.5} /></mesh>
    {/* Stack light on a short pole at the back corner. */}
    <mesh position={[lx, 0.66, -0.24]} raycast={() => null}><cylinderGeometry args={[0.01, 0.01, 0.4, 8]} /><meshStandardMaterial color={t["scene-structure"]} metalness={0.6} roughness={0.3} /></mesh>
    {lamp("bad", 0.88)}{lamp("warn", 0.93)}{lamp("good", 0.98)}
    {/* Emergency stop: always red, it is a safety colour, not data. */}
    <mesh position={[m.kind === "maker" ? -0.36 : 0.3, 0.38, 0.29]} rotation-x={Math.PI / 2} raycast={() => null}><cylinderGeometry args={[0.025, 0.025, 0.025, 14]} /><meshStandardMaterial color={t["bad-mark"]} roughness={0.4} /></mesh>
  </group>;
}
export const MACHINE_BOX = (m: Machine): V3 => [m.kind === "maker" ? 1.02 : 0.9, MACHINE_H[m.kind], 0.66];

function bed(k: Kit) {
  k.box("slab", [LINE_W, 0.06, LINE_D], [0, 0.03, 0], 0.03);
  // Conveyor along the front: belt, side rails and legs.
  k.box("dark", [LINE_W - 0.1, 0.025, 0.12], [0, 0.36, 0.4], 0.005);
  for (const z of [0.335, 0.465]) k.box("steel", [LINE_W - 0.1, 0.035, 0.012], [0, 0.375, z], 0.004);
  for (let x = -1.2; x <= 1.21; x += 0.4) k.box("steel", [0.025, 0.3, 0.025], [x, 0.2, 0.34], 0.005).box("steel", [0.025, 0.3, 0.025], [x, 0.2, 0.46], 0.005);
  k.box("structure", [0.06, 0.06, 0.14], [-LINE_W / 2 + 0.05, 0.36, 0.4], 0.01).box("structure", [0.06, 0.06, 0.14], [LINE_W / 2 - 0.05, 0.36, 0.4], 0.01);
}
/** The line's bed: slab, conveyor with packs riding it, walkway lines and a status strip along the front. */
export function LineBed({ status, running = true }: { status: Status; running?: boolean }) {
  const t = useTokens();
  const geo = useMemo(() => new BoxGeometry(0.05, 0.07, 0.025), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const span = LINE_W - 0.2, n = 12;
  return <group>
    <Model draw={bed} />
    <MovingCopies count={n} geometry={geo} active={running} place={(i, time) => ({ pos: [((((i / n) + time * 0.06) % 1) - 0.5) * span, 0.41, 0.4] })}>
      <meshStandardMaterial color={t.dark ? mix(t.surface, t.ink, 0.75) : t.surface} roughness={0.5} />
    </MovingCopies>
    {[-1, 1].map((s) => <mesh key={s} position={[0, 0.061, s * (LINE_D / 2 - 0.04)]} rotation-x={-Math.PI / 2} raycast={() => null}><planeGeometry args={[LINE_W - 0.1, 0.025]} /><meshBasicMaterial color={t["warn-mark"]} transparent opacity={0.7} toneMapped={false} /></mesh>)}
    <mesh position={[0, 0.04, LINE_D / 2 + 0.01]} raycast={() => null}><boxGeometry args={[LINE_W, 0.05, 0.03]} /><meshBasicMaterial color={statusColor(t, status)} toneMapped={false} /></mesh>
  </group>;
}

/** Share of plan made, as a standing dial: a faint full turn, the made part in its status colour, and a tick at 100%. */
export function Ring({ at, value, status, r = 0.28 }: { at: V3; value: number; status: Status; r?: number }) {
  const t = useTokens(), arc = Math.max(0.02, Math.min(1, value / 100)) * Math.PI * 2, ref = useRef<Mesh>(null), k = useGrow(true, 0.05);
  useFrame(() => { if (ref.current) ref.current.scale.setScalar(Math.max(0.001, k.current)); });
  return <group position={[...at]}>
    <mesh position-y={-at[1] / 2} raycast={() => null}><cylinderGeometry args={[0.015, 0.015, at[1], 8]} /><meshStandardMaterial color={t["scene-structure"]} metalness={0.5} roughness={0.4} /></mesh>
    <mesh raycast={() => null}><torusGeometry args={[r, 0.022, 8, 48]} /><meshBasicMaterial color={t["line-strong"]} transparent opacity={0.55} /></mesh>
    {/* Starts at twelve o'clock and runs clockwise, like a dial. */}
    <mesh ref={ref} rotation={[0, Math.PI, Math.PI / 2]} raycast={() => null}><torusGeometry key={arc} args={[r, 0.05, 10, 64, arc]} /><meshStandardMaterial color={statusColor(t, status)} roughness={0.4} /></mesh>
    <mesh position-y={r} raycast={() => null}><boxGeometry args={[0.012, 0.14, 0.012]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>
  </group>;
}

/* ── Opening lids ────────────────────────────────────────── */
/** 0 closed to 1 open. Opens once the thing has reached its podium spot, closes as soon as it leaves. */
function useOpen(ref: RefObject<Group | null>, open: boolean, podium: Spot, near = 0.3) {
  const v = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => {
    const g = ref.current, there = !!g && g.position.distanceTo(podium.pos) < near;
    const to = open && there ? 1 : 0;
    v.current = still ? to : v.current + (to - v.current) * damp(0.06, dt);
  });
  return v;
}

/* ── Batch case ──────────────────────────────────────────── */
export interface CasePrint { id: string; blend: string; day: string; waste: string; flag: string | null }
/** Shipping label for the case front, from the batch's own figures. */
function useCaseLabel(p: CasePrint, t: Tokens) {
  return usePrint(512, 256, (g) => {
    g.fillStyle = "#fbfaf7"; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 6; g.strokeRect(3, 3, 506, 250);
    g.fillStyle = "#1d1d1b"; g.font = `700 64px ${FONT}`; g.fillText(p.id, 26, 80);
    g.font = `500 34px ${FONT}`; g.fillStyle = "#4a4a46"; g.fillText(`${p.blend} · ${p.day}`, 26, 132); g.fillText(`Waste ${p.waste}`, 26, 178);
    // A barcode-like strip, drawn from the id so it is stable. It encodes nothing.
    let x = 26; for (const ch of p.id) { const w = 2 + (ch.charCodeAt(0) % 5); g.fillStyle = "#1d1d1b"; g.fillRect(x, 200, w, 40); x += w + 4; }
    if (p.flag) { g.fillStyle = t["bad-mark"]; g.fillRect(330, 196, 160, 48); g.fillStyle = "#fff"; g.font = `700 28px ${FONT}`; g.fillText(p.flag, 344, 230); }
  }, `${p.id}|${p.blend}|${p.day}|${p.waste}|${p.flag}|${t["bad-mark"]}`);
}
/** An open-top shipping case of 20 packs. Flaps fold out once it reaches the podium. */
export function BatchCase({ self, open, podium, tint, print, hidden, pickable, onPick }: {
  self: RefObject<Group | null>; open: boolean; podium: Spot; tint: string; print: CasePrint;
  /** Pack slot that has flown out, so it is not drawn twice. */ hidden: number | null; pickable: boolean; onPick: (i: number) => void;
}) {
  const t = useTokens(), [W, H, D] = CASE;
  const flaps = useRef<(Group | null)[]>([]), lift = useOpen(self, open, podium, 0.25);
  useFrame(() => {
    const e = MathUtils.smoothstep(lift.current, 0, 1), l = MathUtils.smoothstep(Math.max(0, (lift.current - 0.15) / 0.85), 0, 1), f = flaps.current;
    // End flaps fold first, the long ones follow, like a case being opened by hand.
    if (f[2]) f[2].rotation.z = -e * 2.2; if (f[3]) f[3].rotation.z = e * 2.2;
    if (f[0]) f[0].rotation.x = l * 2.4; if (f[1]) f[1].rotation.x = -l * 2.4;
  });
  const kraftTex = useCartonTexture(), label = useCaseLabel(print, t);
  const kraft = mix(mix(t["scene-structure"], t.surface, 0.5), t["warn-mark"], 0.18);
  const wall = (size: V3, pos: V3) => <mesh position={[...pos]} castShadow raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial color={kraft} map={kraftTex} roughness={0.9} /></mesh>;
  const tape = (size: V3, pos: V3) => <mesh position={[...pos]} raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial color={mix(kraft, "#ffffff", 0.35)} roughness={0.35} transparent opacity={0.85} /></mesh>;
  const packGeo = useMemo(() => new BoxGeometry(...PACK), []), foilGeo = useMemo(() => new BoxGeometry(PACK[0] * 0.9, 0.02, PACK[2] * 0.9), []);
  useEffect(() => () => { packGeo.dispose(); foilGeo.dispose(); }, [packGeo, foilGeo]);
  const packs = useMemo<Item[]>(() => PACK_SLOTS.map((p, i) => ({ pos: p, scale: i === hidden ? [0.001, 0.001, 0.001] : [1, 1, 1] })), [hidden]);
  const film = useMemo<Item[]>(() => PACK_SLOTS.map((p, i) => ({ pos: [p[0], p[1] + PACK[1] / 2 + 0.005, p[2]], scale: i === hidden ? [0.001, 0.001, 0.001] : [1, 1, 1] })), [hidden]);
  return <>
    {wall([W, WALL, D], [0, -H / 2 + WALL / 2, 0])}
    {wall([W, H, WALL], [0, 0, D / 2 - WALL / 2])}{wall([W, H, WALL], [0, 0, -D / 2 + WALL / 2])}
    {wall([WALL, H, D], [W / 2 - WALL / 2, 0, 0])}{wall([WALL, H, D], [-W / 2 + WALL / 2, 0, 0])}
    {/* The batch's status runs round the case like a printed band, and its label is on the front. */}
    <mesh position={[0, -H / 2 + 0.14, 0]} raycast={() => null}><boxGeometry args={[W + 0.012, 0.1, D + 0.012]} /><meshStandardMaterial color={tint} roughness={0.6} /></mesh>
    <mesh position={[W / 4, 0.08, D / 2 + 0.004]} raycast={() => null}><planeGeometry args={[1.1, 0.55]} /><meshStandardMaterial map={label} roughness={0.7} /></mesh>
    {tape([0.16, H * 0.5, 0.006], [0, H * 0.25, D / 2 + 0.003])}{tape([0.16, H * 0.5, 0.006], [0, H * 0.25, -D / 2 - 0.003])}
    <group ref={(g) => { flaps.current[0] = g; }} position={[0, H / 2, D / 2]}>{wall([W, WALL, D / 2], [0, WALL / 2, -D / 4])}{tape([0.16, 0.006, D / 2], [0, WALL + 0.003, -D / 4])}</group>
    <group ref={(g) => { flaps.current[1] = g; }} position={[0, H / 2, -D / 2]}>{wall([W, WALL, D / 2], [0, WALL / 2, D / 4])}{tape([0.16, 0.006, D / 2], [0, WALL + 0.003, D / 4])}</group>
    <group ref={(g) => { flaps.current[2] = g; }} position={[W / 2, H / 2, 0]}>{wall([W / 4, WALL, D - 0.04], [-W / 8, -WALL / 2, 0])}</group>
    <group ref={(g) => { flaps.current[3] = g; }} position={[-W / 2, H / 2, 0]}>{wall([W / 4, WALL, D - 0.04], [W / 8, -WALL / 2, 0])}</group>
    <Copies items={packs} geometry={packGeo} onPick={pickable ? onPick : undefined} onOver={pickable ? () => setCursor(true) : undefined} onOut={pickable ? () => setCursor(false) : undefined}>
      <meshStandardMaterial color={t.dark ? mix(t.surface, t.ink, 0.75) : t.surface} roughness={0.45} />
    </Copies>
    {/* The accent tear strip across each pack top, so the packs read as packs from above. */}
    <Copies items={film} geometry={foilGeo} castShadow={false}><meshStandardMaterial color={t.accent} roughness={0.4} /></Copies>
  </>;
}

/* ── Pack and sticks ─────────────────────────────────────── */
/** Pack front artwork: plain, no brand, the blend and stick count from the data. */
function usePackFront(blend: string, t: Tokens) {
  return usePrint(256, 300, (g) => {
    g.fillStyle = t.dark ? "#d9d6cf" : "#fbfaf7"; g.fillRect(0, 0, 256, 300);
    g.fillStyle = t.accent; g.fillRect(0, 150, 256, 56);
    g.fillStyle = "#1d1d1b"; g.font = `700 40px ${FONT}`; g.textAlign = "center"; g.fillText(blend, 128, 100);
    g.fillStyle = "#ffffff"; g.font = `600 30px ${FONT}`; g.fillText("20", 128, 190);
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(24, 234, 208, 46);
    g.fillStyle = "#4a4a46"; g.font = `500 18px ${FONT}`; g.fillText("Illustrative pack", 128, 263);
  }, `${blend}|${t.accent}|${t.dark}`);
}
/** A plain flip-top pack: card shell, foil liner, inner collar and a hinged lid that opens to show 20 sticks. */
export function Pack({ self, open, podium, blend }: { self: RefObject<Group | null>; open: boolean; podium: Spot; blend: string }) {
  const t = useTokens(), [PW, PH, PD] = PACK, bodyH = 0.62, hinge = -PH / 2 + bodyH, lidH = PH - bodyH;
  const lid = useRef<Group>(null), lift = useOpen(self, open, podium);
  useFrame(() => { if (lid.current) lid.current.rotation.x = -MathUtils.smoothstep(lift.current, 0, 1) * 1.95; });
  const card = t.dark ? "#d9d6cf" : "#fbfaf7", foil = mix(t["scene-machine"], "#d8d8d8", 0.6), front = usePackFront(blend, t);
  const geos = useMemo(() => ({ paper: new CylinderGeometry(CIG_R, CIG_R, 0.62, 16), tip: new CylinderGeometry(CIG_R, CIG_R, 0.22, 16), end: new CylinderGeometry(CIG_R * 0.92, CIG_R * 0.92, 0.004, 16), band: new CylinderGeometry(CIG_R * 1.01, CIG_R * 1.01, 0.008, 16) }), []);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  const at = (dy: number) => CIG_SLOTS.map(([x, y, z]): Item => ({ pos: [x, y + dy, z] }));
  const [paper, tips, ends, bands] = useMemo(() => [at(-0.11), at(0.31), at(0.42), at(0.205)], []);
  const face = (size: V3, pos: V3, color = card) => <mesh position={[...pos]} castShadow raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>;
  return <>
    {/* Open-top body: floor, four walls, and the printed front. */}
    {face([PW, 0.02, PD], [0, -PH / 2 + 0.01, 0])}
    {face([PW, bodyH, 0.015], [0, -PH / 2 + bodyH / 2, PD / 2 - 0.0075])}{face([PW, bodyH, 0.015], [0, -PH / 2 + bodyH / 2, -PD / 2 + 0.0075])}
    {face([0.015, bodyH, PD], [PW / 2 - 0.0075, -PH / 2 + bodyH / 2, 0])}{face([0.015, bodyH, PD], [-PW / 2 + 0.0075, -PH / 2 + bodyH / 2, 0])}
    <mesh position={[0, -PH / 2 + bodyH / 2, PD / 2 + 0.001]} raycast={() => null}><planeGeometry args={[PW, bodyH]} /><meshStandardMaterial map={front} roughness={0.45} /></mesh>
    {/* Foil liner folded back over the sticks, and the card collar in front of it. */}
    {face([PW - 0.035, 0.2, 0.006], [0, hinge + 0.06, -PD / 2 + 0.03], foil)}
    {face([0.006, 0.16, PD - 0.04], [PW / 2 - 0.02, hinge + 0.04, 0], foil)}{face([0.006, 0.16, PD - 0.04], [-PW / 2 + 0.02, hinge + 0.04, 0], foil)}
    {face([PW - 0.03, 0.12, 0.008], [0, hinge + 0.03, PD / 2 - 0.02])}
    <group ref={lid} position={[0, hinge, -PD / 2]}>
      {face([PW, lidH, 0.015], [0, lidH / 2, PD - 0.0075])}
      {face([PW, 0.015, PD], [0, lidH, PD / 2])}
      {face([PW, lidH, 0.015], [0, lidH / 2, 0.0075])}
      {face([0.015, lidH, PD], [PW / 2 - 0.0075, lidH / 2, PD / 2])}{face([0.015, lidH, PD], [-PW / 2 + 0.0075, lidH / 2, PD / 2])}
      {face([PW + 0.004, 0.05, 0.004], [0, lidH - 0.07, PD + 0.001], t.accent)}
    </group>
    {/* Sticks: white paper, cork tipping with a thin line where it joins, and the white filter face on top. */}
    <Copies items={paper} geometry={geos.paper} castShadow={false}><meshStandardMaterial color="#f6f3ec" roughness={0.75} /></Copies>
    <Copies items={tips} geometry={geos.tip} castShadow={false}><meshStandardMaterial color={mix("#c98a4b", "#e2b27a", 0.4)} roughness={0.8} /></Copies>
    <Copies items={bands} geometry={geos.band} castShadow={false}><meshStandardMaterial color={mix(t.accent, "#c8a24a", 0.6)} roughness={0.3} metalness={0.5} /></Copies>
    <Copies items={ends} geometry={geos.end} castShadow={false}><meshStandardMaterial color="#efece4" roughness={0.95} /></Copies>
  </>;
}

/* ── Batch stacks ────────────────────────────────────────── */
export const STACK_SCALE = 0.15;
/** Where batch `i` of `n` stands on the shelf, and where its top carton sits, in the shelf's space. */
export function stack(i: number, n: number, cartons: number): { x: number; top: V3 } {
  const x = (i - (n - 1) / 2) * 0.58;
  return { x, top: [x, (cartons - 0.5) * CASE[1] * STACK_SCALE, 1.7] };
}
/** All the cartons under the batch tops, in one draw call. Top cartons are drawn by their own pickable meshes. */
export function StackBodies({ items }: { items: Item[] }) {
  const geo = useMemo(() => new BoxGeometry(CASE[0] * STACK_SCALE, CASE[1] * STACK_SCALE * 0.96, CASE[2] * STACK_SCALE), []), map = useCartonTexture();
  useEffect(() => () => geo.dispose(), [geo]);
  return <Copies items={items} geometry={geo}><meshStandardMaterial map={map} roughness={0.9} /></Copies>;
}
export const tone = (c: string) => new Color(c);
