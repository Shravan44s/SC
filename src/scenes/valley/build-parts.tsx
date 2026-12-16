"use client";
import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from "three";
import { setCursor } from "@/scenes/shared/kit";
import { refreshShadows, useMotion } from "@/scenes/shared/scene-canvas";
import { useReducedMotion } from "@/store/prefs";
import { Mason, surfaceMaterial } from "./build-mason";
import { usePalette, type Palette } from "./palette";

type V = readonly [number, number, number];
const skip = () => null;

/** One shared look per stop, rebuilt with the theme. */
export function useSurface(fade = false): MeshLambertMaterial {
  const p = usePalette();
  const m = useMemo(() => surfaceMaterial(p, fade), [p, fade]);
  useEffect(() => () => m.dispose(), [m]);
  return m;
}
/** Geometry is built once per model and theme, then kept, so coming back to a stop costs nothing. */
const kept = new WeakMap<(k: Mason) => void, Map<Palette, BufferGeometry>>();
function built(draw: (k: Mason) => void, p: Palette): BufferGeometry {
  let byTheme = kept.get(draw);
  if (!byTheme) kept.set(draw, (byTheme = new Map()));
  let g = byTheme.get(p);
  if (!g) { const k = new Mason(p); draw(k); g = k.build(); g.computeBoundingSphere(); byTheme.set(p, g); }
  return g;
}
/** `draw` must be a module function: the result is kept against it. */
export function useBuilt(draw: (k: Mason) => void): BufferGeometry { const p = usePalette(); return useMemo(() => built(draw, p), [p, draw]); }
/** A whole model in one draw call. `draw` must be a module function. */
export function Built({ draw, material, castShadow = true }: { draw: (k: Mason) => void; material: MeshLambertMaterial; castShadow?: boolean }) {
  return <mesh geometry={useBuilt(draw)} material={material} castShadow={castShadow} receiveShadow raycast={skip} />;
}

/* ── Painted text ────────────────────────────────────────── */
export interface Sign { text: string; pos: V; /** Letter height. */ h: number; turn?: number; /** Lie on the floor. */ flat?: boolean; color: string; plate?: string; align?: "center" | "left" }
const ROW = 72;
/** All lettering of one stop in one texture and one draw call. */
export function Signs({ items, lit = 0 }: { items: Sign[]; lit?: number }) {
  const { geometry, material, texture } = useMemo(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!, font = `700 46px 'Hanken Grotesk Variable', system-ui, sans-serif`;
    g.font = font;
    // Pack words left to right, so few signs need only a small texture.
    const cells: { x: number; y: number; w: number }[] = [];
    let x = 0, y = 0;
    for (const s of items) { const w = Math.min(1020, Math.ceil(g.measureText(s.text).width) + (s.plate ? 44 : 16)); if (x + w > 1024) { x = 0; y += ROW; } cells.push({ x, y, w }); x += w; }
    c.width = 1024; c.height = Math.max(ROW, y + ROW);
    g.font = font; g.textBaseline = "middle"; g.textAlign = "center";
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], ix: number[] = [], o = new Object3D();
    const q = new PlaneGeometry(1, 1), verts = q.attributes.position!;
    items.forEach((s, i) => {
      const { x, y, w } = cells[i]!, hh = s.h * (ROW / 46), ww = (hh * w) / ROW;
      if (s.plate) { g.fillStyle = s.plate; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, ROW - 4, 9); g.fill(); }
      g.fillStyle = s.color; g.fillText(s.text, x + w / 2, y + ROW / 2 + 3, w - 8);
      o.position.set(0, 0, 0); o.scale.set(ww, hh, 1); o.rotation.set(s.flat ? -Math.PI / 2 : 0, 0, 0); o.updateMatrix();
      const turn = s.turn ?? 0, shift = s.align === "left" ? ww / 2 : 0, start = pos.length / 3, v = o.position;
      for (let j = 0; j < 4; j++) {
        v.fromBufferAttribute(verts as BufferAttribute, j).applyMatrix4(o.matrix); v.x += shift;
        pos.push(s.pos[0] + v.x * Math.cos(turn) + v.z * Math.sin(turn), s.pos[1] + v.y, s.pos[2] - v.x * Math.sin(turn) + v.z * Math.cos(turn));
        if (s.flat) nor.push(0, 1, 0); else nor.push(Math.sin(turn), 0, Math.cos(turn));
        uv.push((x + (j % 2) * w) / 1024, 1 - (y + (j > 1 ? ROW : 0)) / c.height);
      }
      ix.push(start, start + 2, start + 1, start + 2, start + 3, start + 1);
    });
    q.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geometry.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geometry.setIndex(ix);
    const texture = new CanvasTexture(c); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
    const material = new MeshLambertMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: "#ffffff", emissiveMap: texture, emissiveIntensity: lit });
    return { geometry, material, texture };
  }, [items, lit]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); texture.dispose(); }, [geometry, material, texture]);
  if (!items.length) return null;
  return <mesh geometry={geometry} material={material} receiveShadow raycast={skip} renderOrder={1} />;
}

/* ── Opening roofs ───────────────────────────────────────── */
const OPEN_TIME = 0.8;
/** Runs `apply` with 0 (closed) to 1 (open) over 0.8 s. Returns true while the inside can be seen. */
function useOpening(active: boolean, apply: (k: number) => void): boolean {
  const still = useReducedMotion(), goal = active ? 1 : 0;
  // Where the roof last came to rest. -1 while it moves.
  const [rest, setRest] = useState(0);
  const k = useRef(0), moving = rest !== goal && !still;
  useMotion(moving, (dt) => {
    if (rest !== -1) setRest(-1);
    k.current = goal ? Math.min(1, k.current + dt / OPEN_TIME) : Math.max(0, k.current - dt / OPEN_TIME);
    apply(k.current * k.current * (3 - 2 * k.current));
    if (k.current === goal) setRest(goal);
  });
  useLayoutEffect(() => { if (still) { k.current = goal; apply(goal); } }, [still, goal, apply]);
  return active || moving;
}
/**
 * Prepares an interior in small steps: one model per step while the page is idle, sooner if you are already there.
 * Returns true once everything is built and the parts can be mounted.
 */
function useReady(active: boolean, models: readonly ((k: Mason) => void)[]): boolean {
  const p = usePalette(), [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready) return;
    let n = 0, timer = 0, idle = 0;
    const step = () => { const m = models[n++]; if (m) { built(m, p); queue(); } else setReady(true); };
    const queue = () => { if (!active && "requestIdleCallback" in window) idle = requestIdleCallback(step, { timeout: 1500 }); else timer = window.setTimeout(step, 8); };
    if (active) queue(); else timer = window.setTimeout(queue, 1600);
    return () => { clearTimeout(timer); if (idle) cancelIdleCallback(idle); };
  }, [ready, active, models, p]);
  return ready;
}
/**
 * The part of a building that lifts away: roof and near walls. Solid while closed, faded only as it moves, then hidden.
 * The inside stays mounted but invisible between visits.
 */
export function Lid({ active, draw, signs, lift = 5, solid, models, inside }: { active: boolean; draw: (k: Mason) => void; signs?: Sign[]; lift?: number; solid: MeshLambertMaterial; /** Everything `inside` is built from. */ models: readonly ((k: Mason) => void)[]; inside: ReactNode }) {
  const group = useRef<Group>(null), roof = useRef<Mesh>(null), glass = useSurface(true), geometry = useBuilt(draw);
  const apply = useMemo(() => (k: number) => {
    const g = group.current, r = roof.current;
    if (!g || !r) return;
    g.position.y = k * lift; g.visible = k < 0.8;
    r.material = k === 0 ? solid : glass;
    glass.opacity = Math.max(0, 1 - k * 1.25);
    // Lettering has its own material, so it leaves as the roof starts to fade.
    if (g.children[1]) g.children[1].visible = k < 0.2;
  }, [lift, solid, glass]);
  const open = useOpening(active, apply), ready = useReady(active, models);
  // The kept shadow map is redrawn once the roof is out of the way, and again when it is back.
  useEffect(() => { refreshShadows(); }, [open, ready]);
  return <>
    <group ref={group}><mesh ref={roof} geometry={geometry} material={solid} castShadow={!open} receiveShadow raycast={skip} />{signs && <Signs items={signs} />}</group>
    {/* Never drawn. Lets the fading version of the surface compile with everything else. */}
    <mesh geometry={UNIT} material={glass} visible={false} raycast={skip} />
    {ready && <group visible={open}>{inside}</group>}
  </>;
}

/* ── Moving things ───────────────────────────────────────── */
const o3 = new Object3D();
/** Instances always carry a colour, so every one of them shares a single compiled shader. */
const WHITE = new Color(1, 1, 1);
/** Copies travelling along a path of straight runs. Nothing is allocated per frame. */
export function Flow({ path, count, speed, geometry, material, active, scatter = 0, tumble = false }: { path: V[]; count: number; speed: number; geometry: BufferGeometry; material: MeshLambertMaterial; active: boolean; /** Sideways spread. */ scatter?: number; tumble?: boolean }) {
  const ref = useRef<InstancedMesh>(null), run = useRef(0);
  const legs = useMemo(() => { let at = 0; return path.slice(1).map((b, i) => { const a = path[i]!, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), leg = { a, b, len, from: at, turn: Math.atan2(-(b[2] - a[2]), b[0] - a[0]), tilt: Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])) }; at += len; return leg; }); }, [path]);
  const total = legs.reduce((s, l) => s + l.len, 0);
  const draw = () => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      const r1 = ((i * 73) % 101) / 101 - 0.5, r2 = ((i * 37) % 89) / 89, s = ((i + (tumble ? r2 * 0.8 : 0)) * (total / count) + run.current * speed) % total;
      let l = legs[0]!;
      for (const x of legs) if (s >= x.from) l = x;
      const k = (s - l.from) / l.len, side = r1 * scatter;
      o3.position.set(l.a[0] + (l.b[0] - l.a[0]) * k + Math.sin(l.turn) * side, l.a[1] + (l.b[1] - l.a[1]) * k, l.a[2] + (l.b[2] - l.a[2]) * k + Math.cos(l.turn) * side);
      o3.rotation.set(0, l.turn + (tumble ? r2 * 6 : 0), tumble ? r1 * 0.5 : l.tilt, "YXZ"); o3.scale.setScalar(tumble ? 0.7 + r2 * 0.7 : 1); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => { const m = ref.current; if (m && !m.instanceColor) for (let i = 0; i < count; i++) m.setColorAt(i, WHITE); draw(); });
  useMotion(active, (dt) => { run.current += dt; draw(); });
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} receiveShadow frustumCulled={false} raycast={skip} />;
}
/** Faint steam above a stack. Mount it only while you are at the stop. */
export function Steam({ from, p }: { from: V[]; p: Palette }) {
  const ref = useRef<InstancedMesh>(null), run = useRef(3);
  const EACH = 11, count = from.length * EACH;
  const { geometry, material, texture } = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.5, "rgba(255,255,255,.35)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const texture = new CanvasTexture(c);
    return { texture, geometry: new PlaneGeometry(1, 1), material: new MeshBasicMaterial({ map: texture, color: p.night ? "#8b93a8" : "#ffffff", transparent: true, opacity: p.night ? 0.13 : 0.3, depthWrite: false }) };
  }, [p]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); texture.dispose(); }, [geometry, material, texture]);
  const camera = useThree((s) => s.camera);
  useMotion(true, (dt) => {
    run.current += dt;
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      const s = from[Math.floor(i / EACH)]!, k = ((i % EACH) / EACH + run.current * 0.09) % 1, size = (0.5 + k * 2.4) * Math.min(1, k * 8) * Math.min(1, (1 - k) * 3);
      o3.position.set(s[0] + k * k * 3.4 + Math.sin(i * 2.1 + k * 4) * 0.22, s[1] + k * 4.6, s[2] - k * 0.9 + Math.cos(i * 1.7) * 0.2); o3.quaternion.copy(camera.quaternion); o3.scale.setScalar(Math.max(0.001, size)); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} frustumCulled={false} raycast={skip} renderOrder={3} />;
}

/* ── Selecting ───────────────────────────────────────────── */
/** Invisible box that takes the pointer for a model. Costs no draw call. */
export function Target({ at, size, onPick, onHover }: { at: V; size: V; onPick: () => void; onHover?: (on: boolean) => void }) {
  useEffect(() => () => setCursor(false), []);
  return <mesh position={[...at]} scale={[...size]} visible={false} geometry={UNIT} onClick={(e) => { e.stopPropagation(); onPick(); }} onPointerOver={(e) => { e.stopPropagation(); setCursor(true); onHover?.(true); }} onPointerOut={() => { setCursor(false); onHover?.(false); }}><meshBasicMaterial /></mesh>;
}
const UNIT = new BoxGeometry(1, 1, 1);
