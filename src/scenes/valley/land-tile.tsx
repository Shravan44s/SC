"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { BufferAttribute, BufferGeometry, Color, type Group, type Material, type Mesh, type MeshBasicMaterial } from "three";
import type { Stop } from "@/lib/places";
import { refreshShadows } from "@/scenes/shared/scene-canvas";
import { useReducedMotion } from "@/store/prefs";
import { clamp } from "./land-kit";
import { RIVER_HALF, landY, riverGap, roadGap, roadZ } from "./land-map";
import { SITE } from "./layout";
import { usePalette, type Palette } from "./palette";

/** How far a stop rises when it is pointed at, and how dark the ground right at its foot gets. The foot only hides from the sky: the sun's own shadow does the rest. */
const RISE = 1.7, SHADE = 0.2;

/** Distance to the edge of a site's land, below zero inside. The road and the river cut it short. */
function edge(s: Stop, x: number, z: number) {
  const { x: cx, z: cz, hw, hd } = SITE[s], R = 3, qx = Math.abs(x - cx) - hw - 0.3 + R, qz = Math.abs(z - cz) - hd - 0.3 + R;
  const box = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R;
  const round = (a: number, b: number) => { const k = 4, h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (h * h * k) / 4; };
  return round(round(box, 4.2 - (z < roadZ(x) ? roadGap(x, z) : -roadGap(x, z))), RIVER_HALF + 1.6 - riverGap(x, z));
}
/** The site's land as a block: its top in world coordinates, as the painted ground expects, and a cut face of turf and soil below it. */
function block(s: Stop, p: Palette) {
  const N = 288, { x: cx, z: cz } = SITE[s], rim: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let lo = 0, hi = 60;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (edge(s, cx + dx * m, cz + dz * m) < 0) lo = m; else hi = m; }
    rim.push([dx * lo, dz * lo]);
  }
  const mesh = (pos: number[], col: number[], idx: number[], n = 3) => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new BufferAttribute(new Float32Array(col), n)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const grass = new Color(p.grass), rings = [0.5, 0.8, 0.93, 1], pos = [cx, landY(cx, cz), cz], col = [grass.r, grass.g, grass.b], idx: number[] = [];
  rings.forEach((k, j) => rim.forEach(([x, z], i) => {
    const n = (i + 1) % N, at = 1 + j * N, under = at - N;
    pos.push(cx + x * k, landY(cx + x * k, cz + z * k), cz + z * k); col.push(grass.r, grass.g, grass.b);
    if (j) idx.push(under + i, under + n, at + i, at + i, under + n, at + n); else idx.push(0, at + n, at + i);
  }));
  // Always deeper than the rise, so there is never a gap under the block.
  const soil = new Color(p.soil), face: readonly (readonly [number, Color])[] = [[0, grass.clone().multiplyScalar(0.72)], [-0.4, grass.clone().lerp(soil, 0.6).multiplyScalar(0.6)], [-0.55, soil], [-RISE - 1.4, soil.clone().multiplyScalar(0.62)]];
  const sp: number[] = [], sc: number[] = [], si: number[] = [];
  face.forEach(([y, c], j) => rim.forEach(([x, z], i) => {
    const n = (i + 1) % N, at = j * N, up = at - N;
    sp.push(cx + x, landY(cx + x, cz + z) + y, cz + z); sc.push(c.r, c.g, c.b);
    if (j) si.push(up + i, up + n, at + i, at + i, up + n, at + n);
  }));
  // Shade on the ground around the foot: darkest where the block meets it, gone a few steps out.
  const fp: number[] = [], fc: number[] = [], fi: number[] = [];
  ([[-0.3, 1], [0.5, 0.62], [1.4, 0.22], [2.8, 0]] as const).forEach(([out, dark], j) => rim.forEach(([x, z], i) => {
    const n = (i + 1) % N, at = j * N, up = at - N, a = rim[(i + N - 2) % N]!, b = rim[(i + 2) % N]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, px = cx + x + ((b[1] - a[1]) / l) * out, pz = cz + z - ((b[0] - a[0]) / l) * out;
    fp.push(px, landY(px, pz) + 0.07, pz); fc.push(0, 0, 0, dark);
    if (j) fi.push(up + i, up + n, at + i, at + i, up + n, at + n);
  }));
  return { top: mesh(pos, col, idx), side: mesh(sp, sc, si), shade: mesh(fp, fc, fi, 4) };
}

/** A critically damped pull toward `to`, solved exactly, so it lands the same at any frame rate and never overshoots. It keeps its speed when the goal changes midway. */
export function pull(at: { k: number; v: number }, to: number, rate: number, dt: number) {
  const off = at.k - to, b = at.v + rate * off, e = Math.exp(-rate * dt);
  at.k = clamp(to + (off + b * dt) * e); at.v = (b - rate * (off + b * dt)) * e;
  if (Math.abs(at.k - to) < 0.0015 && Math.abs(at.v) < 0.02) { at.k = to; at.v = 0; }
}
/** Up in about half a second, down a little slower. */
const UP = 10.5, DOWN = 8;

/**
 * A stop on its own piece of land. Pointed at, the whole piece rises a little out of the valley as one, with everything on it.
 * At rest it draws nothing of its own, because the valley's ground is already there. Reduced motion keeps it at rest.
 * The valley keeps one drawing of the sun's shadows, so it is redrawn on every step of the way: the shadows travel with the piece, and slide out from under it as it rises.
 */
export function Raised({ stop, up, ground, children }: { stop: Stop; up: boolean; /** The valley's ground, so the piece matches it exactly. */ ground: Material; children: ReactNode }) {
  const p = usePalette(), still = useReducedMotion(), invalidate = useThree((s) => s.invalidate), { x, z } = SITE[stop];
  const whole = useRef<Group>(null), land = useRef<Group>(null), foot = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null), at = useRef({ k: 0, v: 0 }), fresh = useRef(3), to = up && !still ? 1 : 0;
  const { top, side, shade } = useMemo(() => block(stop, p), [stop, p]);
  useEffect(() => () => { top.dispose(); side.dispose(); shade.dispose(); }, [top, side, shade]);
  useEffect(() => invalidate(), [to, invalidate]);
  // Ahead of the labels, so a label moves in the same frame as its stop.
  useFrame((_, dt) => {
    const a = at.current, g = whole.current, l = land.current, f = foot.current;
    if (!g || !l || !f) return;
    // Drawn for its first frames, where it matches the ground, so the first hover does not stop to set it up.
    if (fresh.current > 0 && --fresh.current === 0 && a.k === 0) l.visible = f.visible = false;
    if (a.k === to && a.v === 0) return;
    if (still) { a.k = to; a.v = 0; } else pull(a, to, to ? UP : DOWN, Math.min(dt, 1 / 30));
    g.position.y = RISE * a.k; l.visible = f.visible = a.k > 0; f.material.opacity = SHADE * a.k;
    // Asks for the next frame as well.
    refreshShadows();
  }, -1);
  return <>
    <group ref={whole}>
      {children}
      <group ref={land} position={[-x, 0, -z]}>
        <mesh geometry={top} material={ground} receiveShadow raycast={() => null} />
        <mesh geometry={side} castShadow receiveShadow raycast={() => null}><meshLambertMaterial vertexColors /></mesh>
      </group>
    </group>
    <mesh ref={foot} geometry={shade} position={[-x, 0, -z]} raycast={() => null} renderOrder={1}><meshBasicMaterial vertexColors transparent opacity={0} depthWrite={false} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} /></mesh>
  </>;
}
