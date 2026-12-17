"use client";
/**
 * Shared pieces for the stop explorers: a studio podium, a staged camera and damped "fly to podium" motion.
 * Modelled on the finished-goods packaging explorer in factory-twin: the picked thing flies from where it sits
 * to the podium, the container it came from sinks away, and stepping back plays the same path in reverse.
 */
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Euler, PerspectiveCamera, Quaternion, Spherical, Vector3, type Group } from "three";
import { useTokens } from "@/lib/tokens";
import { Model, setCursor, type Kit } from "@/scenes/shared/kit";
import { clearLabelArea, setLabelArea } from "@/scenes/shared/label-area";
import { useReducedMotion } from "@/store/prefs";
import { applyView, attachControls, newView, resetView, type View } from "./camera-controls";
import { drawHall } from "./hall";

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
  /** Lowest and highest corner of everything this level shows. When given, the whole box is fitted into the part of the screen no card, panel or bar covers. */
  box?: readonly [V3, V3];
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

/** Height of the breadcrumb pill and the hint pill with their gaps, which sit inside the bars' padding. */
const PILL = 56;
/** Room around the subject for the labels that stand over and beside it. */
const AIR = { x: 34, top: 46, bottom: 20 }, SNUG = { x: 14, top: 22, bottom: 4 };
export interface Framing { pos: V3; /** Pixels the picture slides left and up. */ x: number; y: number }
/**
 * Places the camera so `shot.box` fills the free area without running under anything. The free area is either right of the title
 * column or below it, whichever lets the camera stand closer. The viewing angle of the shot is kept.
 */
export function frameBox(shot: Shot & { box: readonly [V3, V3] }, f: Frame, width: number, height: number, fov: number): Framing {
  const target = new Vector3(...shot.target), dir = new Vector3(...shot.pos).sub(target), far = dir.length(); dir.normalize();
  const right = new Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), F = height / 2 / Math.tan((fov * Math.PI) / 360);
  const [lo, hi] = shot.box, corners = [lo[0], hi[0]].flatMap((x) => [lo[1], hi[1]].flatMap((y) => [lo[2], hi[2]].map((z) => { const v = new Vector3(x, y, z).sub(target); return [v.dot(right), v.dot(up), v.dot(dir)] as const; })));
  const seen = (d: number) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y, z] of corners) { const k = F / Math.max(0.05, d - z); x0 = Math.min(x0, x * k); x1 = Math.max(x1, x * k); y0 = Math.min(y0, -y * k); y1 = Math.max(y1, -y * k); } return { x0, x1, y0, y1 }; };
  const air = width < 768 ? SNUG : AIR;
  const area = (left: number, top: number) => { const x0 = left + air.x, x1 = width - f.right - air.x, y0 = top + air.top, y1 = height - f.bottom - PILL - air.bottom; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(120, x1 - x0), h: Math.max(110, y1 - y0) }; };
  const beside = area(f.left, f.top + PILL), below = area(0, Math.max(f.top + PILL, f.leftBottom));
  const near = Math.max(far * 0.62, ...corners.map(([, , z]) => z + 0.6));
  const solve = (a: typeof beside) => { let lowD = near, highD = 80; for (let i = 0; i < 26; i++) { const d = (lowD + highD) / 2, s = seen(d); if (s.x1 - s.x0 > a.w || s.y1 - s.y0 > a.h) lowD = d; else highD = d; } return highD; };
  const db = solve(beside), dl = solve(below), side = beside.w >= 240 && db <= dl, a = side ? beside : below, d = side ? db : dl, s = seen(d);
  return { pos: [target.x + dir.x * d, target.y + dir.y * d, target.z + dir.z * d], x: width / 2 + (s.x0 + s.x1) / 2 - a.x, y: height / 2 + (s.y0 + s.y1) / 2 - a.y };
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

/** How the first shot settles: `frames` drawn before the interior is shown, then `wait` while it starts to dissolve in, then `time` seconds of slow push. */
const ARRIVE = { frames: 4, wait: 0.2, time: 1.5 }, SETTLED = ARRIVE.wait + ARRIVE.time;
const _a = new Spherical();
/**
 * Eases the camera between one shot per level, with a slow float so the scene feels alive.
 * Every shot is framed for the overlays in `frame`: the picture slides so the target sits in the middle of what the side panel and
 * the title column leave free (the same view offset the valley uses), and labels keep out from under them.
 */
export function ShotCamera({ shot, frame, view, onDrawn }: { /** Called once the first frames are drawn. */ onDrawn?: () => void; shot: Shot; frame: Frame; /** Your own zoom, turn and move, kept by the caller so its buttons can change them. */ view?: RefObject<View> }) {
  const camera = useThree((s) => s.camera), still = useReducedMotion();
  const width = useThree((s) => s.size.width), height = useThree((s) => s.size.height), host = useThree((s) => s.gl.domElement.parentElement);
  const target = useRef(new Vector3(...shot.target));
  const own = useRef<View>(null), [fallback] = useState(newView);
  useEffect(() => {
    own.current = view?.current ?? fallback;
    return host ? attachControls(host, own.current) : undefined;
  }, [host, view, fallback]);
  // Each level opens on its own shot; what you changed on the last one does not carry over.
  const key = `${shot.pos.join()}|${shot.target.join()}`;
  useEffect(() => { resetView(view?.current ?? fallback); }, [key, view, fallback]);
  const reserve = leftReserve(frame, width, height), free = Math.max(120, width - frame.right - reserve);
  const fov = camera instanceof PerspectiveCamera ? camera.fov : 38;
  const { pos: [gx, gy, gz], x: slideX, y: slideY } = useMemo<Framing>(() => (shot.box ? frameBox({ ...shot, box: shot.box }, frame, width, height, fov) : { pos: fitShot(shot, free, height, fov), x: Math.round((frame.right - reserve) / 2), y: 0 }), [shot, frame, width, height, fov, free, reserve]);
  const slide = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => () => { if (camera instanceof PerspectiveCamera) camera.clearViewOffset(); }, [camera]);
  useEffect(() => {
    if (!host) return;
    setLabelArea(host, { right: frame.right, bottom: frame.bottom + PILL - 8, top: frame.top + PILL - 8, left: frame.left, leftBottom: frame.leftBottom });
  }, [host, frame.right, frame.bottom, frame.top, frame.left, frame.leftBottom]);
  useEffect(() => () => { if (host) clearLabelArea(host); }, [host]);
  // Arriving carries on the push the valley camera began: straight in along the shot's own line, slowing to a stop.
  const arrive = useRef({ at: 0, frames: 0 });
  useFrame(({ clock }, dt) => {
    const v = own.current, moved = !!v && (v.held || v.zoom !== 1 || v.turn !== 0 || v.tilt !== 0 || v.pan.lengthSq() > 0);
    const t = clock.elapsedTime, k = still || v?.held ? 1 : damp(moved ? 0.0005 : 0.035, dt);
    // The slow float stops once you take the camera, so what you lined up stays put.
    const drift = still || moved ? 0 : 1;
    _v.set(gx + drift * Math.sin(t * 0.4) * 0.08, gy + drift * Math.sin(t * 0.55) * 0.05, gz);
    _s.set(...shot.target);
    const a = arrive.current;
    if (a.frames < ARRIVE.frames && ++a.frames === ARRIVE.frames) onDrawn?.();
    if (moved || still) a.at = SETTLED;
    if (a.at < SETTLED) {
      if (a.frames >= ARRIVE.frames) a.at += Math.min(dt, 0.05);
      const left = (1 - Math.min(1, Math.max(0, (a.at - ARRIVE.wait) / ARRIVE.time))) ** 3;
      _a.setFromVector3(_v.sub(_s)); _a.radius *= 1 + 0.28 * left; _a.phi *= 1 - 0.08 * left;
      camera.position.setFromSpherical(_a).add(_s); target.current.copy(_s); camera.lookAt(_s);
      slide.current = { x: slideX, y: slideY, w: width, h: height }; if (camera instanceof PerspectiveCamera) camera.setViewOffset(width, height, slideX, slideY, width, height);
      return;
    }
    if (v) applyView(v, _v, _s);
    camera.position.lerp(_v, k);
    target.current.lerp(_s, k);
    camera.lookAt(target.current);
    // The picture slides with the camera, so a level with more cards eases over instead of jumping.
    if (!(camera instanceof PerspectiveCamera)) return;
    const s = slide.current;
    if (!s) slide.current = { x: slideX, y: slideY, w: width, h: height };
    else { if (Math.abs(s.x - slideX) < 0.2 && Math.abs(s.y - slideY) < 0.2 && s.w === width && s.h === height) return; s.x += (slideX - s.x) * k; s.y += (slideY - s.y) * k; s.w = width; s.h = height; }
    camera.setViewOffset(width, height, slide.current!.x, slide.current!.y, width, height);
  });
  return null;
}

/** The floor every explorer stands on: inside a building, or open ground for the farms. `radius` sets its size, in scene units. */
export function Studio({ radius = 7, outdoor = false }: { radius?: number; outdoor?: boolean }) {
  const t = useTokens();
  const hall = useCallback((k: Kit) => drawHall(k, radius), [radius]);
  return <group>
    {outdoor ? <mesh position={[0, -0.02, 0]} rotation-x={-Math.PI / 2} receiveShadow raycast={() => null}>
      <circleGeometry args={[radius, 64]} /><meshStandardMaterial color={t["scene-ground"]} roughness={0.9} />
    </mesh> : <Model key={radius} draw={hall} />}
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

/**
 * A clickable group with a soft hover halo. The halo never takes the pointer, so it cannot steal its own hover.
 * `Model` and most parts ignore the pointer, so a group made only of those needs `hit`: an invisible box of `size` to click on.
 */
export function Pick({ size, onPick, disabled, children, halo = true, hit }: { size: V3; onPick: () => void; disabled?: boolean; children: ReactNode; halo?: boolean; hit?: boolean }) {
  const t = useTokens(), [over, setOver] = useState(false);
  useEffect(() => () => { if (over) setCursor(false); }, [over]);
  const on = !disabled && over;
  return <group
    onClick={disabled ? undefined : (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); setCursor(false); setOver(false); onPick(); }}
    onPointerOver={disabled ? undefined : (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setCursor(true); setOver(true); }}
    onPointerOut={disabled ? undefined : () => { setCursor(false); setOver(false); }}>
    {children}
    {hit && <mesh><boxGeometry args={[...size]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>}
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
