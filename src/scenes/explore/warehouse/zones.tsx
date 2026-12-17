"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import type { LotAgeing, Status } from "@/lib/contracts";
import { mt, pct } from "@/lib/format";
import { DRY_STORE_MAX_HUMIDITY } from "@/lib/thresholds";
import { useTokens } from "@/lib/tokens";
import { Label } from "@/scenes/shared/label";
import { useReducedMotion } from "@/store/prefs";
import { Pick, statusColor, type V3 } from "../kit";

/** One store, as the floor sees it: its lots, its air and whether it is dry enough. */
export interface Zone { id: string; name: string; lots: LotAgeing[]; kg: number; humidity: number; temp: number; status: Status }
/** Humidity column: 100% stands this tall. */
const HUM_H = 2.2;
const ZONE_W = 2.6, ZONE_D = 2.2, GAP = 0.9;
const zoneX = (i: number, n: number) => (i - (n - 1) / 2) * (ZONE_W + GAP);

/** Groups lots by store, with stock-weighted humidity and temperature. A store wetter than the dry limit is flagged. */
export function zonesOf(lots: LotAgeing[]): Zone[] {
  const by = new Map<string, LotAgeing[]>();
  for (const l of lots) if (l.currentKg > 0) by.set(l.warehouse, [...(by.get(l.warehouse) ?? []), l]);
  return [...by].map(([name, ls]) => {
    const kg = ls.reduce((a, l) => a + l.currentKg, 0), w = (f: (l: LotAgeing) => number) => ls.reduce((a, l) => a + f(l) * l.currentKg, 0) / Math.max(1, kg);
    const humidity = Math.round(w((l) => l.humidityPct)), max = ls[0]!.humidityMaxPct;
    return { id: name, name, lots: ls, kg, humidity, temp: Math.round(w((l) => l.tempC) * 10) / 10, status: humidity > max ? "bad" : humidity > max - 3 ? "warn" : "good" } satisfies Zone;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** A forklift that carries one pallet from a wet store to the dry one, over and over, while the move is still to do. */
function Forklift({ from, to, label }: { from: V3; to: V3; label: string }) {
  const t = useTokens(), g = useRef<Group>(null), still = useReducedMotion();
  useFrame(({ clock }) => {
    if (!g.current) return;
    // Out, pause, back: a 7 second loop, laden on the way out.
    const c = still ? 0.5 : (clock.elapsedTime % 7) / 7, k = c < 0.45 ? c / 0.45 : c < 0.55 ? 1 : 1 - (c - 0.55) / 0.45, e = k * k * (3 - 2 * k);
    g.current.position.set(from[0] + (to[0] - from[0]) * e, 0, from[2] + (to[2] - from[2]) * e + Math.sin(e * Math.PI) * 0.6);
    g.current.rotation.y = c < 0.5 ? -Math.PI / 2 : Math.PI / 2;
    const load = g.current.getObjectByName("load");
    if (load) load.visible = c < 0.5;
  });
  return <group ref={g}>
    <mesh position={[0, 0.22, 0]} castShadow><boxGeometry args={[0.36, 0.26, 0.5]} /><meshStandardMaterial color={t["warn-mark"]} roughness={0.5} /></mesh>
    <mesh position={[0, 0.48, -0.08]} castShadow><boxGeometry args={[0.3, 0.26, 0.26]} /><meshStandardMaterial color={t["scene-machine"]} transparent opacity={0.6} /></mesh>
    <mesh position={[0, 0.45, 0.3]} castShadow><boxGeometry args={[0.3, 0.7, 0.04]} /><meshStandardMaterial color={t["scene-machine"]} /></mesh>
    <mesh name="load" position={[0, 0.3, 0.46]} castShadow><boxGeometry args={[0.32, 0.3, 0.3]} /><meshStandardMaterial color={t.leaf} roughness={0.8} /></mesh>
    <Label position={[0, 1.1, 0]} priority={4}><p className="whitespace-nowrap font-semibold">{label}</p></Label>
  </group>;
}

/**
 * The stores side by side. Each floor holds one pallet per 10 MT, the column is the air's humidity against the dry limit
 * (the ring), and a forklift carries every lot the plan says to move into the driest store.
 */
export function ZonesScene({ zones, picked, onPick }: { zones: Zone[]; picked: string | null; onPick: (id: string) => void }) {
  const t = useTokens(), n = zones.length;
  const dry = [...zones].filter((z) => z.status === "good").sort((a, b) => a.humidity - b.humidity)[0];
  const moves = useMemo(() => zones.flatMap((z, i) => z.lots.filter((l) => l.action === "transfer").map((l) => ({ l, i }))), [zones]);
  const dryIndex = dry ? zones.indexOf(dry) : -1;
  return <group>
    {zones.map((z, i) => {
      const x = zoneX(i, n), pallets = Math.max(1, Math.min(16, Math.round(z.kg / 10_000))), color = statusColor(t, z.status), on = picked === z.id;
      return <group key={z.id} position={[x, 0, 0]}>
        <Pick size={[ZONE_W, 0.1, ZONE_D]} onPick={() => onPick(z.id)}>
          <mesh position-y={0.02} receiveShadow><boxGeometry args={[ZONE_W, 0.04, ZONE_D]} /><meshStandardMaterial color={t["scene-structure"]} roughness={0.8} /></mesh>
        </Pick>
        <mesh position={[0, 0.045, ZONE_D / 2 - 0.03]} raycast={() => null}><boxGeometry args={[ZONE_W, 0.02, 0.05]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
        {on && <mesh position-y={0.05} rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[1.5, 1.58, 48]} /><meshBasicMaterial color={t.accent} toneMapped={false} /></mesh>}
        {Array.from({ length: pallets }, (_, k) => <mesh key={k} position={[-ZONE_W / 2 + 0.45 + (k % 4) * 0.42, 0.22, -ZONE_D / 2 + 0.4 + Math.floor(k / 4) * 0.42]} castShadow raycast={() => null}>
          <boxGeometry args={[0.34, 0.34, 0.34]} /><meshStandardMaterial color={t.leaf} roughness={0.85} /></mesh>)}
        {/* The air: a glass column filled to the humidity, with a ring at the dry limit. */}
        <group position={[ZONE_W / 2 - 0.35, 0.04, ZONE_D / 2 - 0.4]}>
          <mesh position-y={HUM_H / 2} raycast={() => null}><cylinderGeometry args={[0.16, 0.16, HUM_H, 20]} /><meshStandardMaterial color={t["scene-machine"]} transparent opacity={0.25} /></mesh>
          <mesh position-y={(z.humidity / 100) * HUM_H / 2} raycast={() => null}><cylinderGeometry args={[0.13, 0.13, (z.humidity / 100) * HUM_H, 20]} /><meshStandardMaterial color={color} roughness={0.4} /></mesh>
          <mesh position-y={(DRY_STORE_MAX_HUMIDITY / 100) * HUM_H} rotation-x={Math.PI / 2} raycast={() => null}><torusGeometry args={[0.22, 0.02, 8, 32]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>
        </group>
        <Label position={[0, HUM_H + 0.5, 0]} priority={on ? 5 : z.status === "bad" ? 3 : 2}>
          <p className="whitespace-nowrap font-semibold">{z.name}</p>
          <p className="whitespace-nowrap tabular-nums text-ink-2">{pct(z.humidity, 0)} humidity, {z.temp} °C</p>
          <p className="whitespace-nowrap tabular-nums text-ink-2">{mt(z.kg)} in {z.lots.length} {z.lots.length === 1 ? "lot" : "lots"}</p>
        </Label>
      </group>;
    })}
    {dryIndex >= 0 && moves.map(({ l, i }, k) => <Forklift key={l.id} from={[zoneX(i, n), 0, ZONE_D / 2 + 0.5 + k * 0.3]} to={[zoneX(dryIndex, n), 0, ZONE_D / 2 + 0.5 + k * 0.3]} label={`${l.id} to ${zones[dryIndex]!.name}`} />)}
  </group>;
}
export const ZONES_SHOT = { pos: [0, 5.2, 9.6] as const, target: [0, 0.9, 0.4] as const, fit: 3 * (ZONE_W + GAP) + 0.6 };
