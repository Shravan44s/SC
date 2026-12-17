"use client";
import { Edges } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { BoxGeometry, CylinderGeometry, MathUtils, type Group, type Mesh, type MeshStandardMaterial } from "three";
import { useTokens } from "@/lib/tokens";
import { Copies, Model, mix, setCursor, useCartonTexture, type Item, type Kit } from "@/scenes/shared/kit";
import { useReducedMotion } from "@/store/prefs";
import { damp, type Spot, type V3 } from "../kit";
import { CASE, CASE_LAYER, CASE_ON_PALLET, CASE_SLOTS, CIG_R, CIG_SLOTS, OUTER, OUTER_IN_CASE, OUTER_SLOTS, PACK, PACK_BODY, PACK_LIE, PACK_SLOTS, PALLET, WALL } from "./layout";

const ease = (v: number) => MathUtils.smoothstep(v, 0, 1);
/** Cardboard, a touch darker at night so it does not glow. */
export const useKraft = () => (useTokens().dark ? "#8a6a49" : "#c8a077");

/**
 * 0 to 1, damped: how far a lid or flap is open. It only opens once its box has landed on its podium spot,
 * so the box never flies with its flaps out, and closes before it flies back.
 */
export function useOpening(self: RefObject<Group | null>, at: Spot, on: boolean, near = 0.35) {
  const v = useRef(0), still = useReducedMotion();
  useFrame((_, dt) => {
    const g = self.current, landed = !!g && g.position.distanceTo(at.pos) < near;
    v.current += ((on && landed ? 1 : 0) - v.current) * (still ? 1 : damp(0.04, dt));
  });
  return v;
}

/** Hover and pick for instanced copies: `ids[i]` is the slot behind instance i. */
function usePicks(ids: number[], enabled: boolean, onPick: (slot: number) => void) {
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => () => setCursor(false), []);
  if (!enabled) return { hover: null, handlers: {} };
  return {
    hover,
    handlers: {
      onOver: (i: number) => { if (hover !== ids[i]) { setHover(ids[i]!); setCursor(true); } },
      onOut: () => { setHover(null); setCursor(false); },
      onPick: (i: number) => { setHover(null); setCursor(false); onPick(ids[i]!); },
    },
  };
}
function Halo({ at, size, rot }: { at: V3; size: V3; rot?: V3 }) {
  const t = useTokens();
  return <mesh position={[...at]} rotation={rot ? [...rot] : undefined} scale={1.08} raycast={() => null}><boxGeometry args={[...size]} /><meshBasicMaterial color={t.accent} transparent opacity={0.28} depthWrite={false} /></mesh>;
}
/** A box geometry owned by one component and disposed with it. */
function useBox(size: V3) {
  const g = useMemo(() => new BoxGeometry(...size), [size]);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}

/* ── Pallet ─────────────────────────────────────────────── */
const drawPallet = (k: Kit) => {
  const [w, h, d] = PALLET;
  for (let i = 0; i < 5; i++) k.box("wood", [w, 0.05, 0.26], [0, h - 0.025, -d / 2 + 0.13 + i * ((d - 0.26) / 4)], 0.01);
  for (const x of [-w / 2 + 0.14, 0, w / 2 - 0.14]) k.box("wood", [0.24, h - 0.1, d], [x, 0.04 + (h - 0.1) / 2, 0], 0.01);
  for (const z of [-d / 2 + 0.12, 0, d / 2 - 0.12]) k.box("wood", [w, 0.04, 0.22], [0, 0.02, z], 0.01);
};
const CASE_SMALL: V3 = [CASE[0] * CASE_ON_PALLET, CASE[1] * CASE_ON_PALLET, CASE[2] * CASE_ON_PALLET];

/**
 * One SKU's pallet. `ghost` is the demand column (outline) and a status line at what shipped,
 * both in case layers; the cases themselves fill bottom-up to what shipped.
 */
export function Pallet({ cases, skip, ghost, pickable, onPick, wrap }: {
  cases: number; skip: number | null; ghost: { plan: number; shipped: number; color: string } | null; pickable: boolean; onPick: (slot: number) => void;
  /** Stretch film round the load. It unwinds (fades) once you start taking cases off. */
  wrap: boolean;
}) {
  const t = useTokens(), kraft = useKraft(), tex = useCartonTexture(), geo = useBox(CASE_SMALL), still = useReducedMotion();
  const film = useRef<MeshStandardMaterial>(null), filmMesh = useRef<Mesh>(null);
  useFrame((_, dt) => {
    const m = film.current; if (!m) return;
    m.opacity += ((wrap ? 0.3 : 0) - m.opacity) * (still ? 1 : damp(0.05, dt));
    if (filmMesh.current) filmMesh.current.visible = m.opacity > 0.01;
  });
  const layers = Math.ceil(cases / 6), loadH = layers * CASE_LAYER;
  const ids = useMemo(() => Array.from({ length: cases }, (_, i) => i).filter((i) => i !== skip), [cases, skip]);
  const items = useMemo<Item[]>(() => ids.map((i) => ({ pos: CASE_SLOTS[i]! })), [ids]);
  const { hover, handlers } = usePicks(ids, pickable, onPick);
  const planH = (ghost?.plan ?? 0) * CASE_LAYER, shipH = (ghost?.shipped ?? 0) * CASE_LAYER;
  return <group>
    <Model draw={drawPallet} />
    <Copies items={items} geometry={geo} {...handlers}><meshStandardMaterial map={tex} color={kraft} roughness={0.9} /></Copies>
    {hover !== null && <Halo at={CASE_SLOTS[hover]!} size={CASE_SMALL} />}
    {cases > 0 && <mesh ref={filmMesh} position={[0, PALLET[1] + loadH / 2 + 0.01, 0]} raycast={() => null} renderOrder={2}>
      <boxGeometry args={[CASE_SMALL[0] * 3.08, loadH + 0.02, CASE_SMALL[2] * 2.08]} /><meshStandardMaterial ref={film} color="#dfe7ee" roughness={0.15} metalness={0.1} transparent opacity={wrap ? 0.3 : 0} depthWrite={false} />
    </mesh>}
    {ghost && planH > 0 && <mesh position={[0, PALLET[1] + planH / 2, 0]} raycast={() => null}>
      <boxGeometry args={[PALLET[0] + 0.06, planH, PALLET[2] + 0.06]} /><meshBasicMaterial color={t.ink} transparent opacity={0.04} depthWrite={false} />
      <Edges color={t.ink} />
    </mesh>}
    {/* What shipped: a status-coloured band round the column, open in the middle so the load stays visible. */}
    {ghost && <group position-y={PALLET[1] + shipH}>{([[0, PALLET[2] / 2 + 0.06, PALLET[0] + 0.16, 0.05], [0, -PALLET[2] / 2 - 0.06, PALLET[0] + 0.16, 0.05], [PALLET[0] / 2 + 0.06, 0, 0.05, PALLET[2] + 0.16], [-PALLET[0] / 2 - 0.06, 0, 0.05, PALLET[2] + 0.16]] as const).map(([x, z, w, d]) =>
      <mesh key={`${x}${z}`} position={[x, 0, z]} raycast={() => null}><boxGeometry args={[w, 0.06, d]} /><meshBasicMaterial color={ghost.color} toneMapped={false} /></mesh>)}</group>}
  </group>;
}

/* ── Master case ────────────────────────────────────────── */
const OUTER_SMALL: V3 = [OUTER[0] * OUTER_IN_CASE, OUTER[1] * OUTER_IN_CASE, OUTER[2] * OUTER_IN_CASE];

/** Open-top case with four flaps: the short end flaps fold back first, the long ones follow. Outers inside. */
export function CaseModel({ open, skip, color, pickable, onPick }: { open: RefObject<number>; skip: number | null; color: string; pickable: boolean; onPick: (slot: number) => void }) {
  const kraft = useKraft(), tex = useCartonTexture(), geo = useBox(OUTER_SMALL);
  const za = useRef<Group>(null), zb = useRef<Group>(null), xa = useRef<Group>(null), xb = useRef<Group>(null);
  const ids = useMemo(() => OUTER_SLOTS.map((_, i) => i).filter((i) => i !== skip), [skip]);
  const items = useMemo<Item[]>(() => ids.map((i) => ({ pos: OUTER_SLOTS[i]! })), [ids]);
  const { hover, handlers } = usePicks(ids, pickable, onPick);
  useFrame(() => {
    const f = open.current, ends = ease(Math.min(1, f * 1.3)), long = ease(Math.max(0, (f - 0.18) / 0.82));
    if (za.current) za.current.rotation.x = long * 3.3; // the front flap lies right back, so its lit inside faces you
    if (zb.current) zb.current.rotation.x = -long * 2.45;
    if (xa.current) xa.current.rotation.z = -ends * 2.3;
    if (xb.current) xb.current.rotation.z = ends * 2.3;
  });
  const [W, H, D] = CASE;
  const wall = (size: V3, pos: V3, printed = false) => <mesh position={[...pos]} castShadow raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial map={printed ? tex : null} color={kraft} roughness={0.9} /></mesh>;
  return <group>
    {wall([W, WALL, D], [0, -H / 2 + WALL / 2, 0])}
    {wall([W, H, WALL], [0, 0, D / 2 - WALL / 2], true)}
    {wall([W, H, WALL], [0, 0, -D / 2 + WALL / 2], true)}
    {/* Shipping label, print-free: a white patch with blank lines where the address and barcode would be. */}
    <group position={[W * 0.26, -H * 0.12, D / 2 + 0.003]}>
      <mesh raycast={() => null}><planeGeometry args={[0.62, 0.4]} /><meshStandardMaterial color="#f7f7f4" roughness={0.8} /></mesh>
      {[0.1, 0.02, -0.06].map((y, i) => <mesh key={y} position={[-0.06 - i * 0.03, y, 0.002]} raycast={() => null}><planeGeometry args={[0.42 - i * 0.06, 0.035]} /><meshBasicMaterial color="#9aa0a6" /></mesh>)}
      <mesh position={[0, -0.14, 0.002]} raycast={() => null}><planeGeometry args={[0.5, 0.06]} /><meshBasicMaterial color="#3b3f44" /></mesh>
    </group>
    {wall([WALL, H, D], [W / 2 - WALL / 2, 0, 0])}
    {wall([WALL, H, D], [-W / 2 + WALL / 2, 0, 0])}
    <group ref={za} position={[0, H / 2, D / 2]}>{wall([W, WALL, D / 2 + 0.02], [0, WALL / 2, -D / 4])}</group>
    <group ref={zb} position={[0, H / 2, -D / 2]}>{wall([W, WALL, D / 2 + 0.02], [0, WALL / 2, D / 4])}</group>
    <group ref={xa} position={[W / 2, H / 2, 0]}>{wall([W / 3, WALL, D - 0.04], [-W / 6, WALL / 2 + 0.005, 0])}</group>
    <group ref={xb} position={[-W / 2, H / 2, 0]}>{wall([W / 3, WALL, D - 0.04], [W / 6, WALL / 2 + 0.005, 0])}</group>
    <Copies items={items} geometry={geo} {...handlers}><meshStandardMaterial map={tex} color={mix(color, "#ffffff", 0.3)} roughness={0.7} /></Copies>
    {hover !== null && <Halo at={OUTER_SLOTS[hover]!} size={OUTER_SMALL} />}
  </group>;
}

/* ── Outer (a carton of 10 packs) ───────────────────────── */
/** Packs a hair smaller than their slot, so you can see where one ends and the next begins. */
const PACK_IN: V3 = [PACK[0] - 0.03, PACK[1] - 0.02, PACK[2] - 0.01];
/** The pale band round each pack, where PackModel has it. */
function useSeal() {
  const g = useMemo(() => new BoxGeometry(PACK_IN[0] + 0.004, 0.12, PACK_IN[2] + 0.004).translate(0, -PACK[1] / 2 + 0.2, 0), []);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}
/** A tray with a lid hinged at the back. Ten packs lie inside in two layers. */
export function OuterModel({ open, skip, color, pickable, onPick }: { open: RefObject<number>; skip: number | null; color: string; pickable: boolean; onPick: (slot: number) => void }) {
  const kraft = useKraft(), geo = useBox(PACK_IN), seal = useSeal(), lid = useRef<Group>(null);
  const ids = useMemo(() => PACK_SLOTS.map((_, i) => i).filter((i) => i !== skip), [skip]);
  const items = useMemo<Item[]>(() => ids.map((i) => ({ pos: PACK_SLOTS[i]!, rot: PACK_LIE })), [ids]);
  const { hover, handlers } = usePicks(ids, pickable, onPick);
  const film = useRef<MeshStandardMaterial>(null), filmMesh = useRef<Mesh>(null);
  useFrame(() => {
    if (lid.current) lid.current.rotation.x = -ease(open.current) * 1.9;
    // The clear overwrap tears away before the lid lifts.
    const f = Math.max(0, 1 - open.current * 3);
    if (film.current) film.current.opacity = 0.28 * f;
    if (filmMesh.current) filmMesh.current.visible = f > 0.01;
  });
  const [W, H, D] = OUTER, sleeve = mix(color, "#ffffff", 0.3);
  const part = (size: V3, pos: V3, c: string) => <mesh position={[...pos]} castShadow raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial color={c} roughness={0.65} /></mesh>;
  return <group>
    {part([W, WALL, D], [0, -H / 2 + WALL / 2, 0], kraft)}
    {part([W, H - 0.04, WALL], [0, -0.02, D / 2 - WALL / 2], kraft)}
    {part([W, H - 0.04, WALL], [0, -0.02, -D / 2 + WALL / 2], kraft)}
    {part([WALL, H - 0.04, D], [W / 2 - WALL / 2, -0.02, 0], color)}
    {part([WALL, H - 0.04, D], [-W / 2 + WALL / 2, -0.02, 0], color)}
    <group ref={lid} position={[0, H / 2, -D / 2]}>
      {part([W, WALL, D], [0, WALL / 2, D / 2], sleeve)}
      {part([W, 0.15, WALL], [0, -0.07, D - WALL / 2], color)}
    </group>
    <mesh ref={filmMesh} raycast={() => null} renderOrder={2}><boxGeometry args={[W + 0.03, H + 0.03, D + 0.03]} /><meshStandardMaterial ref={film} color="#e6edf3" roughness={0.1} transparent opacity={0.28} depthWrite={false} /></mesh>
    {/* Tear strip round the overwrap. */}
    <mesh position={[0, H / 2 - 0.08, D / 2 + 0.017]} raycast={() => null}><boxGeometry args={[W + 0.03, 0.025, 0.004]} /><meshBasicMaterial color="#d6b25e" transparent opacity={0.8} /></mesh>
    <Copies items={items} geometry={geo} {...handlers}><meshStandardMaterial color={color} roughness={0.5} /></Copies>
    <Copies items={items} geometry={seal}><meshStandardMaterial color={mix(color, "#ffffff", 0.8)} roughness={0.55} /></Copies>
    {hover !== null && <Halo at={PACK_SLOTS[hover]!} size={PACK} rot={PACK_LIE} />}
  </group>;
}

/* ── Pack ───────────────────────────────────────────────── */
const BODY_LEN = 0.58, TIP_LEN = 0.22;
/** Flip-top pack, plain: a colour and a blank band where a real pack would carry its artwork. 20 sticks, 7/6/7. */
export function PackModel({ open, skip, color, pickable, onPick }: { open: RefObject<number>; skip: number | null; color: string; pickable: boolean; onPick: (slot: number) => void }) {
  const t = useTokens(), lid = useRef<Group>(null);
  const body = useMemo(() => new CylinderGeometry(CIG_R, CIG_R, BODY_LEN, 12), []), tip = useMemo(() => new CylinderGeometry(CIG_R, CIG_R, TIP_LEN, 12), []);
  useEffect(() => () => { body.dispose(); tip.dispose(); }, [body, tip]);
  const ids = useMemo(() => CIG_SLOTS.map((_, i) => i).filter((i) => i !== skip), [skip]);
  const { hover, handlers } = usePicks(ids, pickable, onPick);
  // The stick under the pointer rises a little, as if you had it between two fingers.
  const [bodies, tips] = useMemo(() => {
    const at = (dy: number) => ids.map((i): Item => { const [x, y, z] = CIG_SLOTS[i]!; return { pos: [x, y + dy + (i === hover ? 0.09 : 0), z] }; });
    return [at(-0.11), at(0.29)];
  }, [ids, hover]);
  useFrame(() => { if (lid.current) lid.current.rotation.x = -ease(open.current) * 1.95; });
  const [W, H, D] = PACK, top = -H / 2 + PACK_BODY, band = mix(color, "#ffffff", 0.8), paper = t.dark ? "#e9e6df" : "#fbfaf6";
  const part = (size: V3, pos: V3, c: string, metal = 0) => <mesh position={[...pos]} castShadow raycast={() => null}><boxGeometry args={[...size]} /><meshStandardMaterial color={c} roughness={metal ? 0.3 : 0.55} metalness={metal} /></mesh>;
  return <group>
    {part([W, PACK_BODY, D], [0, -H / 2 + PACK_BODY / 2, 0], color)}
    {part([W + 0.002, 0.12, D + 0.002], [0, -H / 2 + 0.2, 0], band)}
    {/* Foil liner standing proud of the body, round the sticks, and the inner frame at the front. */}
    {part([W - 0.04, 0.07, 0.012], [0, top + 0.035, D / 2 - 0.03], "#c9ccd1", 0.75)}
    {part([W - 0.04, 0.07, 0.012], [0, top + 0.035, -D / 2 + 0.03], "#c9ccd1", 0.75)}
    {part([0.012, 0.07, D - 0.06], [W / 2 - 0.03, top + 0.035, 0], "#c9ccd1", 0.75)}
    {part([0.012, 0.07, D - 0.06], [-W / 2 + 0.03, top + 0.035, 0], "#c9ccd1", 0.75)}
    {part([W - 0.05, 0.1, 0.01], [0, top - 0.03, D / 2 + 0.002], band)}
    <group ref={lid} position={[0, top, -D / 2]}>
      {part([W, WALL, D], [0, 0.24, D / 2], color)}
      {part([W, 0.26, WALL], [0, 0.13, D - WALL / 2], color)}
      {part([W, 0.26, WALL], [0, 0.13, WALL / 2], color)}
      {part([WALL, 0.26, D], [W / 2 - WALL / 2, 0.13, D / 2], color)}
      {part([WALL, 0.26, D], [-W / 2 + WALL / 2, 0.13, D / 2], color)}
      {part([W + 0.004, 0.02, WALL + 0.004], [0, 0.005, D - WALL / 2], band)}
    </group>
    <Copies items={bodies} geometry={body} {...handlers}><meshStandardMaterial color={paper} roughness={0.6} /></Copies>
    <Copies items={tips} geometry={tip} {...handlers}><meshStandardMaterial color="#c08a4e" roughness={0.75} /></Copies>
  </group>;
}
