"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BoxGeometry, type Mesh } from "three";
import type { Status } from "@/lib/contracts";
import { pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { Model, MovingCopies, type Item, type Kit } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { useReducedMotion } from "@/store/prefs";
import { Pick, statusColor, type V3 } from "./kit";
import { drawOperator, drawStation } from "./machines";

/** What a station looks like. Plain shapes, so every stop can build its line from the same parts. */
export type StationShape = "drum" | "hood" | "tower" | "press" | "scale" | "table" | "probe" | "store";
export interface Station {
  id: string; name: string; shape: StationShape;
  /** Share of what comes in that this station loses, in percent. Its bin fills to this. */
  lossPct: number; lossLabel: string; status: Status;
  /** Share of the time it stands still, 0 to 1. A station that stops shows a red light and holds the belt. */
  stopShare?: number;
}
/** Belt length and how high it runs. */
const LEN = 8.4, BELT_Y = 0.42, BELT_W = 0.5;
const SPEED = 0.55;
/** Pieces of leaf on the belt at the start; fewer after each station, in step with its loss. */
const PIECES = 64;
const leafGeo = new BoxGeometry(0.11, 0.025, 0.08);

const xOf = (i: number, n: number) => -LEN / 2 + ((i + 0.5) / n) * LEN;

function Shape({ shape, color, beacon }: { shape: StationShape; color: string; beacon: string | null }) {
  const light = useRef<Mesh>(null), still = useReducedMotion();
  useFrame(({ clock }) => { if (light.current) light.current.visible = still || Math.sin(clock.elapsedTime * 5) > -0.2; });
  return <group>
    <Model key={shape} draw={drawStation(shape)} />
    {/* Status strip on the floor in front, so a glance down the line shows where it hurts. */}
    <mesh position={[0, 0.012, 0.58]} raycast={() => null}><boxGeometry args={[0.9, 0.012, 0.07]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
    {beacon && <mesh ref={light} position={[0.3, 1.72, 0.2]} raycast={() => null}><sphereGeometry args={[0.07, 12, 12]} /><meshBasicMaterial color={beacon} toneMapped={false} /></mesh>}
  </group>;
}

/** The fixed parts of the line: belt bed, side rails, legs and rollers. */
function drawConveyor(k: Kit) {
  const l = LEN + 1;
  k.box("dark", [l, 0.05, BELT_W], [0, BELT_Y - 0.03, 0], 0.01);
  for (const z of [-BELT_W / 2 - 0.02, BELT_W / 2 + 0.02]) k.box("steel", [l, 0.09, 0.035], [0, BELT_Y - 0.01, z], 0.01);
  for (let i = 0; i <= 40; i++) k.cyl("steel", 0.022, 0.022, BELT_W - 0.02, [-l / 2 + (i / 40) * l, BELT_Y - 0.065, 0], [Math.PI / 2, 0, 0], 8);
  for (let i = 0; i <= 8; i++) {
    const x = -l / 2 + 0.1 + (i / 8) * (l - 0.2);
    for (const z of [-BELT_W / 2, BELT_W / 2]) k.box("structure", [0.05, BELT_Y - 0.06, 0.05], [x, (BELT_Y - 0.06) / 2, z], 0.01);
    k.box("structure", [0.04, 0.04, BELT_W], [x, 0.14, 0], 0.005);
  }
  for (const x of [-l / 2, l / 2]) k.cyl("steel", 0.07, 0.07, BELT_W + 0.1, [x, BELT_Y - 0.045, 0], [Math.PI / 2, 0, 0], 14);
}

/** An open bin in front of a station. The red fill is the share it loses, against the worst on the line. */
function Bin({ at, fill, color }: { at: V3; fill: number; color: string }) {
  const t = useTokens(), h = 0.5, inner = Math.max(0.01, fill * (h - 0.04));
  return <group position={[...at]}>
    <mesh position={[0, 0.012, 0]} raycast={() => null}><boxGeometry args={[0.52, 0.024, 0.52]} /><meshStandardMaterial color={t["scene-structure"]} roughness={0.6} /></mesh>
    {[[-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22]].map(([x, z], k) => <mesh key={`rim${k}`} position={[x!, h, z!]} raycast={() => null}><boxGeometry args={[x ? 0.04 : 0.48, 0.03, z ? 0.04 : 0.48]} /><meshStandardMaterial color={t["scene-structure"]} roughness={0.4} metalness={0.4} /></mesh>)}
    {[[-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22]].map(([x, z], k) => <mesh key={k} position={[x!, h / 2, z!]} castShadow raycast={() => null}><boxGeometry args={[x ? 0.02 : 0.46, h, z ? 0.02 : 0.46]} /><meshStandardMaterial color={t["scene-structure"]} transparent opacity={0.55} roughness={0.6} /></mesh>)}
    <mesh position={[0, 0.02 + inner / 2, 0]} raycast={() => null}><boxGeometry args={[0.42, inner, 0.42]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
  </group>;
}

/**
 * A process line as a belt through its stations. Leaf moves left to right and thins out after each station in step with
 * what that station loses; the loss drops into the bin in front. A station that stops shows a light and holds the belt
 * for its share of the time. Picking a station hands its id back.
 */
export function ProcessFlow({ stations, picked, onPick, active = true }: { stations: Station[]; picked: string | null; onPick: (id: string) => void; active?: boolean }) {
  const t = useTokens(), n = stations.length;
  const worst = Math.max(0.1, ...stations.map((s) => s.lossPct));
  // What is left after each station, as a share of what went in. A piece past station i shows only if its rank is under that share.
  const left = useMemo(() => { let k = 1; return stations.map((s) => (k *= 1 - s.lossPct / 100)); }, [stations]);
  const held = stations.reduce((a, s) => Math.max(a, s.stopShare ?? 0), 0);
  // Belt time runs slower while any station is stopped, so the line visibly pauses for the stop share of the time.
  const time = useRef(0);
  useFrame((_, dt) => { const cycle = (performance.now() / 1000) % 6, stopped = cycle < held * 6; time.current += Math.min(dt, 0.1) * (stopped ? 0 : 1); });
  const place = (i: number): Item => {
    const u = ((i / PIECES) + (time.current * SPEED) / LEN) % 1, x = -LEN / 2 - 0.4 + u * (LEN + 0.8);
    const past = stations.reduce((c, _s, k) => (x > xOf(k, n) ? k : c), -1);
    const rank = ((i * 37) % PIECES) / PIECES, gone = past >= 0 && rank > left[past]!;
    const wob = Math.sin(i * 7.3) * 0.12;
    return { pos: [x, gone ? -5 : BELT_Y + 0.03, wob], rot: [0, i * 0.7, 0] };
  };
  return <group>
    <Model draw={drawConveyor} />
    <MovingCopies count={PIECES} geometry={leafGeo} place={place} active={active}><meshStandardMaterial color={t.leaf} roughness={0.8} /></MovingCopies>
    {stations.map((s, i) => {
      const x = xOf(i, n), color = statusColor(t, s.status), on = picked === s.id;
      const beacon = (s.stopShare ?? 0) > 0.02 ? t["bad-mark"] : null;
      return <group key={s.id} position={[x, 0, 0]}>
        <group position={[0, 0.85, -0.05]}><Pick size={[0.95, 1.7, 0.95]} onPick={() => onPick(s.id)}><group position-y={-0.85}><Shape shape={s.shape} color={color} beacon={beacon} /></group></Pick></group>
        {i % 2 === 1 && <group position={[0.5, 0, -0.62]} rotation-y={-0.4}><Model draw={drawOperator} /></group>}
        {on && <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[0.62, 0.7, 48]} /><meshBasicMaterial color={t.accent} toneMapped={false} /></mesh>}
        {s.lossPct > 0 && <Bin at={[0, 0, 0.85]} fill={s.lossPct / worst} color={t["bad-mark"]} />}
        <Label position={[0, 2.12, 0]} priority={on ? 5 : s.status === "bad" ? 3 : s.status === "warn" ? 2 : 1} onPick={() => onPick(s.id)}>
          <p className="whitespace-nowrap font-semibold">{s.name}</p>
          {(s.status === "bad" || s.status === "warn") && s.lossPct > 0 && <p className={`whitespace-nowrap tabular-nums ${s.status === "bad" ? "text-bad" : "text-warn"}`}>{pct(s.lossPct)} {s.lossLabel}</p>}
          {beacon && <p className="whitespace-nowrap tabular-nums text-bad">Stopped {pct((s.stopShare ?? 0) * 100)}</p>}
        </Label>
      </group>;
    })}
  </group>;
}
/** Camera for a whole line, centred on the belt. */
export const FLOW_SHOT = { pos: [0, 4.6, 9.4] as const, target: [0, 0.8, 0] as const, box: [[-LEN / 2 - 0.6, 0, -0.5], [LEN / 2 + 0.6, 2, 1.1]] as const };
