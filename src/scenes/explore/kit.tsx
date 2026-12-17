"use client";
/**
 * Shared pieces for the stop explorers: a studio podium, a staged camera and damped "fly to podium" motion.
 * Modelled on the finished-goods packaging explorer in factory-twin: the picked thing flies from where it sits
 * to the podium, the container it came from sinks away, and stepping back plays the same path in reverse.
 */
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Euler, PerspectiveCamera, Quaternion, Vector3, type Group } from "three";
import { useTokens } from "@/lib/tokens";
import { setCursor } from "@/scenes/shared/kit";
import { clearLabelArea, setLabelArea } from "@/scenes/shared/label-area";
import { useReducedMotion } from "@/store/prefs";

export type V3 = readonly [number, number, number];
/** A world placement an item can fly to. */
export interface Spot { pos: Vector3; quat: Quaternion; scale: Vector3 }
export const spot = (pos: V3, rot: V3 = [0, 0, 0], scale: number | V3 = 1): Spot => ({
  pos: new Vector3(...pos), quat: new Quaternion().setFromEuler(new Euler(...rot)), scale: typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale),
});
/** One camera shot per drill level. */
export interface Shot {
  pos: V3; target: V3;
  /** Width in scene units, across the view at the target, that must stay in sight. Where the free area is too narrow, the camera steps back along the same line. */
  fit?: number;
}
/**
 * Pixels of the canvas that overlays cover. `right` is the side panel, `top` and `bottom` the bars.
 * `left` and `leftBottom` are the title and fact cards in the top-left corner: their right edge and their bottom.
 */
export interface Frame { right: number; bottom: number; top: number; left: number; leftBottom: number }

/** How far the title column pushes the subject right: its share of the height it covers, and never more than a quarter of the free width. */
export const leftReserve = (f: Frame, width: number, height: number) => (f.left > 0 ? Math.min(f.left * Math.min(1, f.leftBottom / Math.max(1, height)), 0.25 * Math.max(0, width - f.right)) : 0);

/**
 * Where the camera stands for `shot`, stepping back so `fit` stays inside the free width.
 * `free` is the canvas width the overlays leave uncovered, `fov` the vertical field of view in degrees.
 */
export function fitShot(shot: Shot, free: number, height: number, fov: number): V3 {
  const [px, py, pz] = shot.pos, [tx, ty, tz] = shot.target;
  if (!shot.fit || free <= 0 || height <= 0) return shot.pos;
  const dist = Math.hypot(px - tx, py - ty, pz - tz), need = shot.fit / (2 * Math.tan((fov * Math.PI) / 360) * (free / height));
  const k = dist > 0 && need > dist ? need / dist : 1;
  return [tx + (px - tx) * k, ty + (py - ty) * k, tz + (pz - tz) * k];
}

/** Frame-rate independent damping factor. `rate` is how much is left after one second (smaller is faster). */
export const damp = (rate: number, dt: number) => 1 - Math.pow(rate, Math.min(dt, 0.1));

const _v = new Vector3(), _s = new Vector3();

/**
 * Moves `ref` between its packed slot (a point in `parent`'s space), the podium and an optional parked spot.
 * Put the flying group at the scene root, not inside the parent, so it can leave it.
 */
export function useFly(ref: RefObject<Group | null>, opts: {
  parent: RefObject<Group | null>; slot: V3; slotRot?: Quaternion; slotScale?: number;
  focused: boolean; podium: Spot; parked?: boolean; park?: Spot;
  /** Change this when a different item takes the slot, so the flight starts from the new slot. */
  spawn: string | number | null;
}) {
  const still = useReducedMotion();
  const o = useRef(opts);
  // Latest options for the frame loop, without restarting it on every render.
  useLayoutEffect(() => { o.current = opts; });
  const home = (out: Spot) => {
    const { parent, slot, slotRot, slotScale = 1 } = o.current, p = parent.current;
    if (!p) return false;
    p.updateWorldMatrix(true, false);
    out.pos.set(...slot).applyMatrix4(p.matrixWorld);
    p.getWorldQuaternion(out.quat); if (slotRot) out.quat.multiply(slotRot);
    p.getWorldScale(out.scale).multiplyScalar(slotScale);
    return true;
  };
  const [tmp] = useState<Spot>(() => ({ pos: new Vector3(), quat: new Quaternion(), scale: new Vector3() }));
  // Before paint, so a new flyer is never drawn for a frame at the origin.
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g || opts.spawn === null || !home(tmp)) return;
    g.position.copy(tmp.pos); g.quaternion.copy(tmp.quat); g.scale.copy(tmp.scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.spawn]);
  useFrame((_, dt) => {
    const g = ref.current, { focused, podium, parked, park } = o.current;
    if (!g) return;
    let to: Spot | null = parked && park ? park : focused ? podium : null;
    if (!to) { if (!home(tmp)) return; to = tmp; }
    // Gentle on the way out, a little quicker going back in, so stepping back feels crisp.
    const k = still ? 1 : damp(!focused && !parked ? 0.004 : 0.015, dt);
    g.position.lerp(to.pos, k); g.quaternion.slerp(to.quat, k); g.scale.lerp(to.scale, k);
  });
}

/** Damps a value toward a target every frame. Handy for lids, flaps, bars growing. */
export function useDamped(target: number, rate = 0.01, start = target) {
  const v = useRef(start), still = useReducedMotion();
  useFrame((_, dt) => { v.current += (target - v.current) * (still ? 1 : damp(rate, dt)); });
  return v;
}

/**
 * Eases the camera between one shot per level, with a slow float so the scene feels alive.
 * Every shot is framed for the overlays in `frame`: the picture slides so the target sits in the middle of what the side panel and
 * the title column leave free (the same view offset the valley uses), and labels keep out from under them.
 */
export function ShotCamera({ shot, frame }: { shot: Shot; frame: Frame }) {
  const camera = useThree((s) => s.camera), still = useReducedMotion();
  const width = useThree((s) => s.size.width), height = useThree((s) => s.size.height), host = useThree((s) => s.gl.domElement.parentElement);
  const target = useRef(new Vector3(...shot.target));
  const reserve = leftReserve(frame, width, height), free = Math.max(120, width - frame.right - reserve);
  const fov = camera instanceof PerspectiveCamera ? camera.fov : 38;
  const [gx, gy, gz] = fitShot(shot, free, height, fov);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const x = Math.round((frame.right - reserve) / 2);
    if (x) camera.setViewOffset(width, height, x, 0, width, height); else camera.clearViewOffset();
  }, [camera, width, height, frame.right, reserve]);
  useEffect(() => {
    if (!host) return;
    setLabelArea(host, { right: frame.right, bottom: frame.bottom, top: frame.top, left: frame.left, leftBottom: frame.leftBottom });
  }, [host, frame.right, frame.bottom, frame.top, frame.left, frame.leftBottom]);
  useEffect(() => () => { if (host) clearLabelArea(host); }, [host]);
  // The canvas starts the camera high and wide (see ExplorerShell), so the first shot is a glide down onto the podium.
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, k = still ? 1 : damp(0.035, dt);
    _v.set(gx + (still ? 0 : Math.sin(t * 0.4) * 0.08), gy + (still ? 0 : Math.sin(t * 0.55) * 0.05), gz);
    camera.position.lerp(_v, k);
    target.current.lerp(_s.set(...shot.target), k);
    camera.lookAt(target.current);
  });
  return null;
}

/** The podium every explorer stands on. `radius` is the floor disc, in scene units. */
export function Studio({ radius = 7, ring = 3.2 }: { radius?: number; ring?: number }) {
  const t = useTokens();
  return <group>
    <mesh position={[0, -0.02, 0]} rotation-x={-Math.PI / 2} receiveShadow raycast={() => null}>
      <circleGeometry args={[radius, 64]} /><meshStandardMaterial color={t["scene-ground"]} roughness={0.6} metalness={0.1} />
    </mesh>
    <mesh position={[0, 0.002, 0]} rotation-x={-Math.PI / 2} raycast={() => null}>
      <ringGeometry args={[ring, ring + 0.06, 96]} /><meshBasicMaterial color={t.accent} transparent opacity={0.45} toneMapped={false} />
    </mesh>
    <hemisphereLight args={[t["scene-light"], t["scene-ground"], t.dark ? 0.6 : 0.7]} />
    <directionalLight position={[4, 8, 5]} intensity={t.dark ? 1.6 : 1.9} color={t["scene-light"]} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}
      shadow-camera-left={-radius} shadow-camera-right={radius} shadow-camera-top={radius} shadow-camera-bottom={-radius} />
    <directionalLight position={[-5, 4, -3]} intensity={0.5} color={t["scene-fill"]} />
    <ContactShadows position={[0, 0.004, 0]} opacity={t.dark ? 0.6 : 0.4} scale={radius * 2} blur={2.4} far={4} resolution={512} />
    <Environment key={String(t.dark)} resolution={64} frames={1} environmentIntensity={t.dark ? 0.45 : 0.4}>
      <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color={t["scene-light"]} />
      <Lightformer intensity={1.2} position={[-6, 2, 4]} rotation-y={Math.PI / 3} scale={[8, 3, 1]} color={t["scene-fill"]} />
    </Environment>
  </group>;
}

/** A clickable group with a soft hover halo. The halo never takes the pointer, so it cannot steal its own hover. */
export function Pick({ size, onPick, disabled, children, halo = true }: { size: V3; onPick: () => void; disabled?: boolean; children: ReactNode; halo?: boolean }) {
  const t = useTokens(), [over, setOver] = useState(false);
  useEffect(() => () => { if (over) setCursor(false); }, [over]);
  const on = !disabled && over;
  return <group
    onClick={disabled ? undefined : (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); setCursor(false); setOver(false); onPick(); }}
    onPointerOver={disabled ? undefined : (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setCursor(true); setOver(true); }}
    onPointerOut={disabled ? undefined : () => { setCursor(false); setOver(false); }}>
    {children}
    {halo && on && <mesh scale={1.06} raycast={() => null}><boxGeometry args={[...size]} /><meshBasicMaterial color={t.accent} transparent opacity={0.2} depthWrite={false} /></mesh>}
  </group>;
}

/** A data bar standing on the floor: height is the value, colour is the status. Grows in when it appears. */
export function Bar({ at, height, width = 0.4, depth, color, limit }: { at: V3; height: number; width?: number; depth?: number; color: string; /** Height of a target or limit line. */ limit?: number }) {
  const t = useTokens(), g = useRef<Group>(null), h = useDamped(height, 0.02, 0);
  const [grow] = useState(() => ({ v: 0 }));
  useFrame(() => { if (!g.current) return; grow.v = h.current; g.current.scale.y = Math.max(0.001, grow.v); g.current.position.y = grow.v / 2; });
  const d = depth ?? width;
  return <group position={[...at]}>
    <group ref={g}><mesh castShadow raycast={() => null}><boxGeometry args={[width, 1, d]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh></group>
    {limit !== undefined && <mesh position-y={limit} raycast={() => null}><boxGeometry args={[width * 1.6, 0.025, d * 1.6]} /><meshBasicMaterial color={t.ink} toneMapped={false} /></mesh>}
  </group>;
}
/** Colour for a status, from the theme. */
export const statusColor = (t: ReturnType<typeof useTokens>, s: "good" | "warn" | "bad" | "neutral") => (s === "good" ? t["good-mark"] : s === "warn" ? t["warn-mark"] : s === "bad" ? t["bad-mark"] : t["line-strong"]);
