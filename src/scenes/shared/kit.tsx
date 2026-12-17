"use client";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, SRGBColorSpace, TorusGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useTokens, type Tokens } from "@/lib/tokens";
import { useMotion, type Vec3 } from "./scene-canvas";

/* ── Theme materials ─────────────────────────────────────── */
export type Finish = "machine" | "steel" | "dark" | "structure" | "glass" | "accent" | "leaf" | "leafDeep" | "paper" | "ground" | "slab" | "line" | "screen" | "wood";
export const mix = (a: string, b: string, k: number) => `#${new Color(a).lerp(new Color(b), k).getHexString()}`;

export function finish(t: Tokens, f: Finish): { color: string; roughness: number; metalness: number; opacity?: number; emissive?: string; glow?: number } {
  const deep = t.dark ? mix(t["scene-structure"], t["scene-bg"], 0.62) : mix(t["scene-structure"], t.ink, 0.62);
  switch (f) {
    case "machine": return { color: t["scene-machine"], roughness: 0.42, metalness: 0.12 };
    case "steel": return { color: mix(t["scene-machine"], t["scene-structure"], 0.4), roughness: 0.3, metalness: 0.65 };
    case "dark": return { color: deep, roughness: 0.55, metalness: 0.3 };
    case "structure": return { color: t["scene-structure"], roughness: 0.55, metalness: 0.35 };
    case "glass": return { color: mix(t["scene-fill"], t["scene-light"], 0.35), roughness: 0.08, metalness: 0.1, opacity: t.dark ? 0.2 : 0.32 };
    case "accent": return { color: t.accent, roughness: 0.45, metalness: 0.1 };
    case "leaf": return { color: t.leaf, roughness: 0.9, metalness: 0 };
    case "leafDeep": return { color: t["leaf-deep"], roughness: 0.95, metalness: 0 };
    case "wood": return { color: mix(t["leaf-deep"], t["scene-structure"], 0.35), roughness: 0.95, metalness: 0 };
    case "paper": return { color: t.dark ? t.ink : t.surface, roughness: 0.7, metalness: 0 };
    case "ground": return { color: t["scene-ground"], roughness: 0.95, metalness: 0 };
    case "slab": return { color: mix(t["scene-ground"], t.dark ? t["scene-structure"] : t.surface, t.dark ? 0.16 : 0.55), roughness: 0.85, metalness: 0 };
    case "line": return { color: mix(t["scene-ground"], t["scene-structure"], 0.55), roughness: 0.9, metalness: 0 };
    case "screen": return { color: deep, roughness: 0.3, metalness: 0, emissive: t.accent, glow: t.dark ? 0.9 : 0.6 };
  }
}
export function FinishMaterial({ of }: { of: Finish }) {
  const m = finish(useTokens(), of);
  return <meshStandardMaterial color={m.color} roughness={m.roughness} metalness={m.metalness} transparent={m.opacity !== undefined} opacity={m.opacity ?? 1} depthWrite={m.opacity === undefined} emissive={m.emissive ?? "#000000"} emissiveIntensity={m.glow ?? 0} />;
}

/* ── Merged models: one draw call per finish, however many parts ── */
type V = readonly [number, number, number];
export class Kit {
  private parts = new Map<Finish, BufferGeometry[]>();
  private base = new Matrix4();

  add(f: Finish, geo: BufferGeometry, pos: V = [0, 0, 0], rot: V = [0, 0, 0]): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.applyMatrix4(new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(1, 1, 1)).premultiply(this.base));
    const list = this.parts.get(f);
    if (list) list.push(g); else this.parts.set(f, [g]);
    return this;
  }
  /** Bevelled box, centred on `pos`. Radius 0 gives a plain box for thin or distant parts. */
  box(f: Finish, size: V, pos: V, r = 0.05, rot?: V): this {
    const radius = Math.min(r, Math.min(...size) * 0.45);
    return this.add(f, radius > 0.004 ? new RoundedBoxGeometry(...size, 2, radius) : new BoxGeometry(...size), pos, rot);
  }
  /** Cylinder along Y unless rotated. */
  cyl(f: Finish, r0: number, r1: number, h: number, pos: V, rot?: V, seg = 20, open = false): this { return this.add(f, new CylinderGeometry(r0, r1, h, seg, 1, open), pos, rot); }
  ring(f: Finish, r: number, tube: number, pos: V, rot?: V): this { return this.add(f, new TorusGeometry(r, tube, 8, 28), pos, rot); }
  /** Runs `draw` with every part moved by `pos` and turned by `turn` around Y. */
  at(pos: V, turn: number, draw: (k: Kit) => void): this {
    const saved = this.base.clone();
    this.base.multiply(new Matrix4().makeRotationY(turn).setPosition(...pos));
    draw(this);
    this.base.copy(saved);
    return this;
  }
  build(): [Finish, BufferGeometry][] { return [...this.parts].map(([f, g]) => { const m = mergeGeometries(g)!; g.forEach((x) => x.dispose()); return [f, m]; }); }
}
const NO_SHADOW = new Set<Finish>(["glass", "ground", "line", "slab", "screen"]);
export function Model({ draw }: { /** Must be stable: a module function or memoised. */ draw: (k: Kit) => void }) {
  const built = useMemo(() => { const k = new Kit(); draw(k); return k.build(); }, [draw]);
  useEffect(() => () => built.forEach(([, g]) => g.dispose()), [built]);
  return <>{built.map(([f, g]) => <mesh key={f} geometry={g} castShadow={!NO_SHADOW.has(f)} receiveShadow={f !== "glass"} raycast={() => null} renderOrder={f === "glass" ? 2 : 0}><FinishMaterial of={f} /></mesh>)}</>;
}

/* ── Instances ───────────────────────────────────────────── */
export interface Item { pos: V; rot?: V; scale?: V; color?: Color }
const dummy = new Object3D();
function write(m: InstancedMesh, i: number, it: Item) {
  dummy.position.set(...it.pos); dummy.rotation.set(...(it.rot ?? [0, 0, 0])); dummy.scale.set(...(it.scale ?? [1, 1, 1])); dummy.updateMatrix();
  m.setMatrixAt(i, dummy.matrix);
}
/** `raycast` is always given, never left out: when a prop goes away the renderer clears it, and a mesh with no raycast makes every click in the scene throw. */
const NO_RAYCAST = () => null;
/** Many copies of one shape in one draw call. Pointer handlers receive the item index. */
export function Copies({ items, geometry, children, onOver, onOut, onPick, castShadow = true }: { items: Item[]; geometry: BufferGeometry; children: ReactNode; onOver?: (i: number) => void; onOut?: () => void; onPick?: (i: number) => void; castShadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    items.forEach((it, i) => { write(m, i, it); if (it.color) m.setColorAt(i, it.color); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [items, invalidate]);
  if (!items.length) return null;
  const on = (f?: (i: number) => void) => f && ((e: ThreeEvent<PointerEvent> | ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined) f(e.instanceId); });
  return <instancedMesh key={items.length} ref={ref} args={[geometry, undefined, items.length]} castShadow={castShadow} receiveShadow onPointerMove={on(onOver)} onPointerOut={onOut} onClick={on(onPick)} raycast={onOver || onPick ? InstancedMesh.prototype.raycast : NO_RAYCAST}>{children}</instancedMesh>;
}
/** Copies that move. `place` writes item `i` for a running time in seconds; it stays at time 0 with reduced motion. */
export function MovingCopies({ count, geometry, place, children, active = true }: { count: number; geometry: BufferGeometry; place: (i: number, time: number) => Item; children: ReactNode; active?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const clock = useRef(0);
  const draw = () => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) write(m, i, place(i, clock.current));
    m.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(draw);
  useMotion(active, (dt) => { clock.current += dt; draw(); });
  return <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]} castShadow frustumCulled={false} raycast={() => null}>{children}</instancedMesh>;
}

/* ── Small pieces ────────────────────────────────────────── */
/** Text painted flat on the floor. Drawn to a canvas with the page font, so no font file is fetched. */
export function FloorText({ text, position, height = 0.8, tone = "ink-3", align = "left" }: { text: string; position: Vec3; height?: number; tone?: "ink" | "ink-2" | "ink-3"; align?: "left" | "center" }) {
  const t = useTokens();
  const { texture, ratio } = useMemo(() => {
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const font = "600 96px 'Montserrat Variable', system-ui, sans-serif";
    g.font = font;
    c.width = Math.ceil(g.measureText(text).width) + 16; c.height = 128;
    g.font = font; g.fillStyle = t[tone]; g.textBaseline = "middle"; g.fillText(text, 8, 66);
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
    return { texture, ratio: c.width / c.height };
  }, [text, t, tone]);
  useEffect(() => () => texture.dispose(), [texture]);
  const w = height * ratio;
  return <mesh position={[position[0] + (align === "left" ? w / 2 : 0), position[1], position[2]]} rotation-x={-Math.PI / 2} raycast={() => null}><planeGeometry args={[w, height]} /><meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} /></mesh>;
}
/** Soft pool of light on the floor, for status. */
export function FloorGlow({ position, size, color, opacity = 0.5 }: { position: Vec3; size: [number, number]; color: string; opacity?: number }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(255,255,255,.45)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new CanvasTexture(c);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={[...position]} rotation-x={-Math.PI / 2} raycast={() => null}><planeGeometry args={size} /><meshBasicMaterial map={texture} color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} /></mesh>;
}
/** The plain ground a scene stands on. Fades into the background, so there is no horizon line. */
export function Ground({ size }: { size: number }) {
  const t = useTokens();
  const alpha = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!, r = g.createRadialGradient(128, 128, 40, 128, 128, 127);
    r.addColorStop(0, "#fff"); r.addColorStop(1, "#000");
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    return new CanvasTexture(c);
  }, []);
  useEffect(() => () => alpha.dispose(), [alpha]);
  return <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]} receiveShadow raycast={() => null} renderOrder={-1}><planeGeometry args={[size * 2, size * 2]} /><meshStandardMaterial color={t["scene-ground"]} roughness={0.95} alphaMap={alpha} transparent depthWrite={false} /></mesh>;
}
export const setCursor = (on: boolean) => { document.body.style.cursor = on ? "pointer" : ""; };

/** Carton face: faint edge wear, two straps and a blank tag. White base, so instance colours tint it. */
export function useCartonTexture() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(34, 0, 5, 128); g.fillRect(89, 0, 5, 128);
    g.strokeStyle = "rgba(0,0,0,.14)"; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128);
    g.fillStyle = "#fff"; g.fillRect(48, 70, 32, 22); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(52, 75, 24, 2.5); g.fillRect(52, 81, 16, 2.5);
    const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; x.anisotropy = 4;
    return x;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
