"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MathUtils, ShaderMaterial } from "three";
import { useMotion } from "@/scenes/shared/scene-canvas";
import type { Stop } from "@/lib/places";
import { RIVER_HALF, landY, riverGap, roadGap, roadZ } from "./land-map";
import { SITE } from "./layout";
import { usePalette } from "./palette";

/** Distance to the edge of a site's land, below zero inside. The road and the river cut it short. */
function edge(s: Stop, x: number, z: number) {
  const { x: cx, z: cz, hw, hd } = SITE[s], R = 3, qx = Math.abs(x - cx) - hw - 0.3 + R, qz = Math.abs(z - cz) - hd - 0.3 + R;
  const box = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R;
  const round = (a: number, b: number) => { const k = 4, h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (h * h * k) / 4; };
  return round(round(box, 4.2 - (z < roadZ(x) ? roadGap(x, z) : -roadGap(x, z))), RIVER_HALF + 1.6 - riverGap(x, z));
}
/** The edge as evenly spaced points, found by walking out from the middle of the site. */
function outline(s: Stop, n: number) {
  const { x: cx, z: cz } = SITE[s], raw: [number, number][] = [];
  for (let i = 0; i < 1440; i++) {
    const a = (i / 1440) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let lo = 0, hi = 60;
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (edge(s, cx + dx * m, cz + dz * m) < 0) lo = m; else hi = m; }
    raw.push([dx * lo, dz * lo]);
  }
  const at = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i]!, b = raw[(i + 1) % raw.length]!; at.push(at[i]! + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const out: [number, number][] = []; let j = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / n) * at[raw.length]!; while (at[j + 1]! < d) j++;
    const a = raw[j]!, b = raw[(j + 1) % raw.length]!, k = (d - at[j]!) / (at[j + 1]! - at[j]! || 1); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  return out;
}
/** Bands that follow the edge, each from one side to the other: how far out, how high, how strong, and whether it is the line itself. */
const BANDS = [
  [[-2.6, 0, 0, 0], [0, 0, 0.4, 0]], [[0, 0, 0.4, 0], [1.3, 0, 0, 0]],
  [[0, 0, 0.46, 0], [0, 1, 0, 0]],
  [[-0.15, 0, 1, 1], [0.15, 0, 1, 1]],
] as const;
function frame(s: Stop) {
  const N = 420, pts = outline(s, N), { x: cx, z: cz } = SITE[s], pos: number[] = [], fx: number[] = [], idx: number[] = [];
  for (const band of BANDS) {
    const first = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const [x, z] = pts[i % N]!, a = pts[(i + N - 2) % N]!, b = pts[(i + 2) % N]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
      for (const [out, up, power, line] of band) { const px = x + nx * out, pz = z + nz * out; pos.push(px, landY(cx + px, cz + pz) + (line ? 0.17 : 0.14), pz); fx.push(power, up, line, i / N); }
      if (i < N) { const k = first + i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
  }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("aFx", new BufferAttribute(new Float32Array(fx), 4)); g.setIndex(idx);
  return g;
}

/** Marks a site's land from the valley: a fine line, a low curtain of light that fades as it rises, and a glint that travels round. It lifts under the pointer. */
export function Zone({ stop, over }: { stop: Stop; over: boolean }) {
  const p = usePalette(), invalidate = useThree((s) => s.invalidate), mat = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => frame(stop), [stop]);
  const uniforms = useMemo(() => ({ uColor: { value: new Color(p.night ? "#7c9cff" : "#3d6bff") }, uOver: { value: 0 }, uTime: { value: 0 } }), [p]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => invalidate(), [over, invalidate]);
  useMotion(true, (dt) => { const u = mat.current?.uniforms.uTime; if (u) u.value += dt; });
  useFrame((_, dt) => {
    const u = mat.current?.uniforms.uOver, to = over ? 1 : 0; if (!u || u.value === to) return;
    u.value = Math.abs(u.value - to) < 0.005 ? to : MathUtils.damp(u.value, to, 9, Math.min(dt, 0.05)); invalidate();
  });
  return <mesh geometry={geometry} raycast={() => null} renderOrder={2} frustumCulled={false}>
    <shaderMaterial key={String(p.night)} ref={mat} uniforms={uniforms} transparent depthWrite={false} side={DoubleSide} toneMapped={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4}
      vertexShader={`attribute vec4 aFx; varying vec4 vFx; uniform float uOver;
        void main() { vFx = aFx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0., aFx.y * (2.4 + uOver * 1.8), 0.), 1.); }`}
      fragmentShader={`varying vec4 vFx; uniform vec3 uColor; uniform float uOver, uTime;
        void main() {
          // The glint has a sharp front and a long tail. It is off until time runs, so reduced motion never shows it.
          float glint = pow(fract(vFx.w - uTime * .07), 14.) * step(.0001, uTime);
          float soft = vFx.x * mix(vFx.x / .46, 1., .4) * (1. + uOver * .55 + glint * .9);
          vec3 c = mix(uColor, vec3(1.), mix(.12 + glint * .35, .35 + glint * .65 + uOver * .25, vFx.z));
          gl_FragColor = vec4(c, min(1., mix(soft, 1., vFx.z)));
          #include <colorspace_fragment>
        }`} />
  </mesh>;
}
