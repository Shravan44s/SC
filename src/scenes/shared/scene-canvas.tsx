"use client";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { ACESFilmicToneMapping, Color, PerspectiveCamera, Spherical, Vector3 } from "three";
import { useTokens } from "@/lib/tokens";
import { useReducedMotion } from "@/store/prefs";
import { labelArea } from "./label-area";
import { resolveDpr, useQuality } from "./quality";

export type Vec3 = readonly [number, number, number];
export interface View { position: Vec3; target: Vec3 }

/**
 * Keeps frames coming only while something moves. Scenes render on demand, so an animated part must
 * call this. Stops when `active` is false, the tab is hidden, or the user prefers reduced motion.
 */
export function useMotion(active: boolean, step: (dt: number, time: number) => void) {
  const still = useReducedMotion();
  const invalidate = useThree((s) => s.invalidate);
  const on = active && !still;
  useEffect(() => { if (on) invalidate(); }, [on, invalidate]);
  useFrame((s, dt) => { if (!on) return; step(Math.min(dt, 0.05), s.clock.elapsedTime); invalidate(); });
}

/** A camera move: distance, height and bearing around a point, and the point itself. */
interface Flight { from: Spherical; to: Spherical; fromT: Vector3; toT: Vector3; t: number; time: number; hop: number }
const _o = new Vector3(), _s = new Spherical();
const around = (position: Vector3, target: Vector3) => new Spherical().setFromVector3(_o.copy(position).sub(target));

/** Moves the camera to `view` whenever it changes. Users can interrupt by dragging. */
function CameraRig({ view: wanted, limits, fitAspect, pad, time }: { view: View; limits: Limits; fitAspect?: number; pad: Pad; time: number }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const still = useReducedMotion();
  const flight = useRef<Flight | null>(null);
  // On a canvas narrower than fitAspect, step back so the same width stays in frame.
  const width = useThree((s) => s.size.width), height = useThree((s) => s.size.height);
  const clearW = Math.max(120, width - pad.right), clearH = Math.max(120, height - pad.bottom - pad.top);
  const back = fitAspect ? Math.min(3.2, Math.max(1, fitAspect / (clearW / clearH)) * (height / clearH)) : 1;
  // Slide the picture so the subject sits in the middle of the uncovered area. It eases over when a panel changes width, and jumps only when the window does.
  const slide = useRef({ x: 0, y: 0, w: 0, h: 0 }), slideX = pad.right / 2, slideY = (pad.bottom - pad.top) / 2;
  useEffect(() => { labelArea.right = pad.right; labelArea.bottom = pad.bottom; labelArea.top = pad.top; invalidate(); }, [pad.right, pad.bottom, pad.top, width, height, invalidate]);
  useFrame((_, dt) => {
    const s = slide.current, fresh = s.w !== width || s.h !== height, near = Math.abs(s.x - slideX) + Math.abs(s.y - slideY) < 0.4;
    if (!(camera instanceof PerspectiveCamera) || (!fresh && near && s.x === slideX && s.y === slideY)) return;
    const k = fresh || near || still ? 1 : 1 - Math.exp(-5 * Math.min(dt, 0.05));
    s.x += (slideX - s.x) * k; s.y += (slideY - s.y) * k; if (k === 1) { s.x = slideX; s.y = slideY; } s.w = width; s.h = height;
    camera.setViewOffset(width, height, s.x, s.y, width, height); invalidate();
  });
  const [tx, ty, tz] = wanted.target;
  const px = tx + (wanted.position[0] - tx) * back, py = ty + (wanted.position[1] - ty) * back, pz = tz + (wanted.position[2] - tz) * back;
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const at = new Vector3(px, py, pz), toT = new Vector3(tx, ty, tz);
    if (still) { camera.position.copy(at); c.target.copy(toT); c.update(); }
    else {
      const from = around(camera.position, c.target), to = around(at, toT), far = Math.max(from.radius, to.radius);
      // Take the short way round.
      to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
      flight.current = {
        from, to, fromT: c.target.clone(), toT, t: 0, time,
        // Between two sites side by side the camera rises on the way. Going in or out is a straight push.
        hop: Math.min(1.4, Math.max(0, (c.target.distanceTo(toT) / far) * 0.6 - 0.35)),
      };
    }
    invalidate();
  }, [px, py, pz, tx, ty, tz, camera, invalidate, still, time]);
  useFrame((_, dt) => {
    const f = flight.current, c = controls.current;
    if (!f || !c) return;
    f.t = Math.min(1, f.t + Math.min(dt, 0.05) / f.time);
    const k = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), arc = Math.sin(k * Math.PI);
    // Distance changes by ratio, so the zoom feels even all the way in, and the aim keeps pace with it, so the site grows from where it stands.
    const r = f.from.radius * (f.to.radius / f.from.radius) ** k, span = f.to.radius - f.from.radius;
    c.target.lerpVectors(f.fromT, f.toT, Math.abs(span) > f.to.radius * 0.2 ? (r - f.from.radius) / span : k);
    _s.set(r * (1 + f.hop * arc), f.from.phi + (f.to.phi - f.from.phi) * k, f.from.theta + (f.to.theta - f.from.theta) * k);
    camera.position.setFromSpherical(_s).add(c.target);
    c.update();
    if (f.t >= 1) flight.current = null;
    invalidate();
  });
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.06} rotateSpeed={0.7} zoomSpeed={0.8} panSpeed={0.8} onStart={() => { flight.current = null; }}
    minDistance={limits.min} maxDistance={limits.max * back} maxPolarAngle={limits.maxPolar} enablePan={limits.pan} autoRotate={false} />;
}
/** Pixels along each edge that panels cover. */
export interface Pad { right: number; bottom: number; top: number }
const NO_PAD: Pad = { right: 0, bottom: 0, top: 0 };
export interface Limits { min: number; max: number; maxPolar: number; pan: boolean }

function QualityBinding() {
  const quality = useQuality((s) => s.quality);
  const setDpr = useThree((s) => s.setDpr);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { setDpr(resolveDpr(quality.maxDpr)); invalidate(); }, [quality, setDpr, invalidate]);
  return null;
}
/**
 * Watches frame times and moves the quality tier. Scenes draw on demand, so a long gap usually means nothing
 * was moving. Only back-to-back frames count, plus an unbroken run of very slow ones.
 */
function Governor() {
  const g = useRef({ last: 0, born: 0, samples: [] as number[], crawl: 0, raised: false, settled: false });
  useFrame(() => {
    const s = g.current, now = performance.now(), gap = now - s.last;
    s.last = now;
    s.born ||= now;
    if (now - s.born < 2500) return; // Shader compilation says nothing about the running frame rate.
    if (gap > 250) { s.samples.length = 0; s.crawl++; if (s.crawl < 10) return; s.crawl = 0; useQuality.getState().down(); return; }
    if (gap < 60) s.crawl = 0;
    if (s.samples.push(gap) < 90) return;
    const median = s.samples.sort((a, b) => a - b)[45]!, { quality, down, up } = useQuality.getState();
    s.samples.length = 0;
    // The lowest tier gets more patience, because the next step is leaving 3D.
    if (median > (quality.tier === "low" ? 55 : 34)) { s.settled ||= s.raised; down(); } else if (median < 18.5 && !s.settled && quality.tier !== "high") { s.raised = true; up(); }
  });
  return null;
}
function Background({ color }: { color: string }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { scene.background = new Color(color); invalidate(); }, [scene, color, invalidate]);
  return null;
}
/** Lights, reflections and shadows for both themes. `extent` is half the width that should receive shadows. */
function Lighting({ extent }: { extent: number }) {
  const t = useTokens();
  return <>
    <hemisphereLight args={[t["scene-light"], t["scene-ground"], t.dark ? 0.6 : 0.5]} />
    <directionalLight position={[extent * 0.8, extent * 1.5, extent * 0.6]} intensity={t.dark ? 1.7 : 2} color={t["scene-light"]} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      shadow-camera-left={-extent} shadow-camera-right={extent} shadow-camera-top={extent} shadow-camera-bottom={-extent} shadow-camera-near={0.1} shadow-camera-far={extent * 5} />
    <directionalLight position={[-extent, extent * 0.7, -extent]} intensity={t.dark ? 0.9 : 0.35} color={t["scene-fill"]} />
    {/* Built from shapes, not an HDR file, so nothing is downloaded. */}
    <Environment key={String(t.dark)} resolution={64} frames={1} environmentIntensity={t.dark ? 0.45 : 0.35}>
      <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color={t["scene-light"]} />
      <Lightformer intensity={1.2} position={[-6, 2, 4]} rotation-y={Math.PI / 3} scale={[8, 3, 1]} color={t["scene-fill"]} />
      <Lightformer intensity={0.8} position={[6, 2, -4]} rotation-y={-Math.PI / 1.5} scale={[8, 3, 1]} color={t["scene-light"]} />
    </Environment>
  </>;
}
/**
 * Shadows are drawn once and kept, because almost nothing that casts one moves. Anything that changes the scene
 * for good calls refreshShadows(). Redrawing them every frame doubled the cost of a frame.
 */
const shadowWaiters = new Set<() => void>();
export const refreshShadows = () => shadowWaiters.forEach((f) => f());
function StillShadows() {
  const gl = useThree((s) => s.gl), invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    const again = () => { gl.shadowMap.needsUpdate = true; invalidate(); };
    shadowWaiters.add(again);
    again();
    return () => { shadowWaiters.delete(again); };
  }, [gl, invalidate]);
  return null;
}

/**
 * The one canvas every scene uses. Children are plain three.js objects; lights, camera, quality and effects come with it. Import this only from scene files, never from a page.
 */
export default function SceneCanvas({ children, view, extent = 20, paused = false, limits, fov = 40, onMiss, fitAspect, pad = NO_PAD, flight = 1.5, light, near = 0.05, start: first }: { children: ReactNode; view: View; extent?: number; limits?: Partial<Limits>; fov?: number; onMiss?: () => void; /** Width to height ratio the view was composed for. */ fitAspect?: number; pad?: Pad; /** Seconds a camera move takes. */ flight?: number; /** Replaces the studio background and lights. */ light?: ReactNode; near?: number; /** Where the camera begins before it flies to the view. */ start?: Vec3; /** Stop drawing while another view covers this one. */ paused?: boolean }) {
  const tokens = useTokens();
  const start = useQuality((s) => s.start);
  useEffect(() => start(), [start]);
  const full: Limits = { min: extent * 0.15, max: extent * 4, maxPolar: Math.PI / 2.08, pan: true, ...limits };
  return <Canvas frameloop={paused ? "never" : "demand"} shadows dpr={1} camera={{ position: first ? [...first] : [view.position[0] * 1.25, view.position[1] * 1.25, view.position[2] * 1.25], fov, near, far: extent * 20 }}
    gl={{ antialias: true, powerPreference: "high-performance", toneMapping: ACESFilmicToneMapping }} onPointerMissed={onMiss} style={{ touchAction: "none" }}>
    <QualityBinding /><Governor /><StillShadows />
    {light ?? <><Background color={tokens["scene-bg"]} /><Lighting extent={extent} /></>}
    <CameraRig view={view} limits={full} fitAspect={fitAspect} pad={pad} time={flight} />
    <Suspense fallback={null}>{children}</Suspense>
  </Canvas>;
}
