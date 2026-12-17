"use client";
import { Edges } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import type { Group } from "three";
import type { PlanRow, Status } from "@/lib/contracts";
import { pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Label } from "@/scenes/shared/label";
import { Model, type Kit } from "@/scenes/shared/kit";
import type { Mason } from "@/scenes/valley/build-mason";
import { useBuilt, useSurface } from "@/scenes/valley/build-parts";
import { boxTruck } from "@/scenes/valley/build-props";
import { useReducedMotion } from "@/store/prefs";
import { Bar, Pick, damp, statusColor, type V3 } from "../kit";
import { LINEUP_GAP, LINEUP_SCALE, MAX_CASES, PALLET, PER } from "./layout";
import { Pallet } from "./packaging";

/** Sinks a group below the floor and brings it back, hiding it once it is out of sight. */
export function useSink(ref: RefObject<Group | null>, down: boolean, depth = -6) {
  const still = useReducedMotion();
  useFrame((_, dt) => {
    const g = ref.current; if (!g) return;
    g.position.y += ((down ? depth : 0) - g.position.y) * (still ? 1 : damp(0.03, dt));
    g.visible = g.position.y > depth + 0.4;
  });
}

const Dot = ({ status }: { status: Status }) => <span aria-hidden className={`mr-1 inline-block size-2 rounded-full ${status === "bad" ? "bg-bad-mark" : status === "warn" ? "bg-warn-mark" : status === "good" ? "bg-good-mark" : "bg-line-strong"}`} />;

/* ── Dispatch docks ─────────────────────────────────────── */
/** One dock: loading platform, back wall with two roller doors, canopy, bumpers and loads waiting. */
const drawDock = (k: Kit) => {
  k.box("slab", [2.5, 0.34, 1.3], [0, 0.17, -0.35], 0.03);
  k.box("structure", [2.7, 1.7, 0.16], [0, 0.85, -1.05], 0.02);
  for (const x of [-0.55, 0.55]) {
    k.box("dark", [0.9, 1.0, 0.04], [x, 0.84, -0.96], 0.01);
    for (let i = 0; i < 6; i++) k.box("steel", [0.9, 0.012, 0.05], [x, 0.4 + i * 0.16, -0.95], 0);
    k.box("dark", [0.12, 0.14, 0.08], [x - 0.36, 0.22, 0.32], 0.02).box("dark", [0.12, 0.14, 0.08], [x + 0.36, 0.22, 0.32], 0.02);
  }
  k.box("structure", [2.8, 0.06, 0.8], [0, 1.62, -0.66], 0.01);
  for (const x of [-1.32, 1.32]) k.cyl("steel", 0.025, 0.025, 1.6, [x, 0.8, -0.3]);
};
/** The delivery truck, reversed onto the left door. */
const drawTruck = (k: Mason) => { boxTruck(k); };
const TRUCK = 0.42;
const drawLoads = (k: Kit) => { for (const [x, z] of [[0.38, -0.62], [0.88, -0.62]] as const) k.box("wood", [0.42, 0.06, 0.34], [x, 0.37, z], 0.01).box("machine", [0.4, 0.34, 0.32], [x, 0.57, z], 0.02); };

/** Attainment dial on the dock wall: the arc is shipped against demand, in the status colour. */
function Gauge({ at, value, color }: { at: V3; value: number; color: string }) {
  const t = useTokens(), arc = Math.max(0.02, Math.min(1, value / 100)) * Math.PI * 2;
  return <group position={[...at]} rotation-z={Math.PI / 2}>
    <mesh raycast={() => null}><circleGeometry args={[0.2, 32]} /><meshStandardMaterial color={t["scene-structure"]} /></mesh>
    <mesh position-z={0.005} raycast={() => null}><torusGeometry args={[0.16, 0.025, 8, 48]} /><meshBasicMaterial color={t["line-strong"]} toneMapped={false} /></mesh>
    <mesh position-z={0.012} scale={[-1, 1, 1]} raycast={() => null}><torusGeometry args={[0.16, 0.032, 8, 48, arc]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
  </group>;
}

export interface Dock { id: string; name: string; row: PlanRow | null }
const DOCK_X = [-3.1, 0, 3.1], DOCK_TURN = [0.22, 0, -0.22];

/** The three regional docks. Each has a bar: the outline is demand, the fill is what shipped, coloured by status. */
export function Docks({ docks, active, onPick, holder }: { docks: Dock[]; active: boolean; onPick: (id: string) => void; holder: RefObject<Group | null> }) {
  const t = useTokens(), max = Math.max(1, ...docks.map((d) => d.row?.plan ?? 0)), H = 2, truck = useBuilt(drawTruck), solid = useSurface();
  useSink(holder, !active);
  return <group ref={holder}>{docks.map((d, i) => {
    const r = d.row, color = statusColor(t, r?.status ?? "neutral"), demand = r ? (r.plan / max) * H : 0, shipped = r ? (r.actual / max) * H : 0;
    return <group key={d.id} position={[DOCK_X[i] ?? 0, 0, i === 1 ? -0.5 : 0]} rotation-y={DOCK_TURN[i] ?? 0}>
      <Pick size={[2.8, 2, 3.6]} onPick={() => onPick(d.id)} disabled={!active} halo={false}>
        <mesh position={[0, 1, 0.6]}><boxGeometry args={[2.8, 2, 3.6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
        <Model draw={drawDock} />
        <Model draw={drawLoads} />
        <mesh geometry={truck} material={solid} position={[-0.55, 0, 1.55]} rotation-y={-Math.PI / 2} scale={TRUCK} castShadow receiveShadow raycast={() => null} />
      </Pick>
      {r && <>
        <Bar at={[0.7, 0, 0.75]} height={active ? shipped : 0} width={0.42} color={color} limit={demand} />
        <mesh position={[0.7, demand / 2, 0.75]} raycast={() => null}><boxGeometry args={[0.5, demand, 0.5]} /><meshBasicMaterial color={t.ink} transparent opacity={0.05} depthWrite={false} /><Edges color={t.ink} /></mesh>
        <Gauge at={[0.55, 1.45, -0.96]} value={r.attainmentPct} color={color} />
      </>}
      {active && <Label position={[0, 2.45, 0]} priority={3} onPick={() => onPick(d.id)}>
        <p className="font-semibold">{d.name}</p>
        {r && r.status !== "good" && <p className="tabular-nums text-ink-2"><Dot status={r.status} />{pct(r.attainmentPct)}</p>}
      </Label>}
    </group>;
  })}</group>;
}

/* ── A region's SKUs, one pallet each ───────────────────── */
export interface SkuRow { skuId: string; name: string; plan: number; actual: number; attainmentPct: number; status: Status; statusLabel: string; blend: { name: string } }
/** Cases on a pallet, in the region's own scale: the SKU with most demand fills 4 layers (24 cases). */
export const casesFor = (s: SkuRow, max: number) => (s.actual > 0 ? Math.max(1, Math.min(MAX_CASES, Math.round((PER.cases * s.actual) / max))) : 0);
export const lineupX = (i: number, n: number) => (i - (n - 1) / 2) * LINEUP_GAP;
/** Scene width of a row of `n` pallets, end pallets and a margin for their labels included. */
export const rowWidth = (n: number) => ((Math.max(1, n) - 1) * LINEUP_GAP + PALLET[0] + 0.2) * LINEUP_SCALE * 1.25;

export function Lineup({ skus, held, active, shown, onPick, holder }: {
  skus: SkuRow[]; held: string | null; active: boolean; /** Above the floor at all (Region level). */ shown: boolean; onPick: (id: string) => void; holder: RefObject<Group | null>;
}) {
  const t = useTokens(), max = Math.max(1e-9, ...skus.map((s) => s.plan));
  // Starts below the floor (position-y below) and rises in, so arriving at a region never pops.
  useSink(holder, !shown);
  return <group ref={holder} position-y={-6} scale={LINEUP_SCALE}>{skus.map((s, i) => {
    const x = lineupX(i, skus.length), color = statusColor(t, s.status);
    return <group key={s.skuId} position-x={x}>
      <Pick size={[PALLET[0] + 0.2, 3, PALLET[2] + 0.2]} onPick={() => onPick(s.skuId)} disabled={!active}>
        <mesh position-y={1.5}><boxGeometry args={[PALLET[0] + 0.2, 3, PALLET[2] + 0.2]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
      </Pick>
      {s.skuId !== held && <Pallet cases={casesFor(s, max)} skip={null} ghost={{ plan: (4 * s.plan) / max, shipped: (4 * s.actual) / max, color }} pickable={false} onPick={() => {}} wrap />}
      {active && <Label position={[0, 2.6 * (s.plan / max) + 1.5, 0]} priority={2} onPick={() => onPick(s.skuId)}>
        <p className="font-semibold">{s.name}</p>{s.status !== "good" && <p className="tabular-nums text-ink-2"><Dot status={s.status} />{pct(s.attainmentPct)}</p>}
      </Label>}
    </group>;
  })}</group>;
}
