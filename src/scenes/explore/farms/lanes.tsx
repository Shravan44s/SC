"use client";
import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Shape, ShapeGeometry, Vector3, type Curve } from "three";
import { useTokens } from "@/lib/tokens";
import { MovingCopies } from "@/scenes/shared/kit";
import type { V3 } from "../kit";

/* ── Lanes: a painted strip on the hall floor, and arrows that travel the way the leaf goes ── */
export const route = (points: V3[]) => new CatmullRomCurve3(points.map((q) => new Vector3(...q)), false, "centripetal");
const _p = new Vector3(), _t = new Vector3();
/** Where something is after `k` (0 to 1) of the way along a lane, and which way it faces. Models face +z. */
function along(c: Curve<Vector3>, k: number, y = 0): { pos: V3; rot: V3 } {
  c.getPointAt(k, _p); c.getTangentAt(k, _t);
  return { pos: [_p.x, y, _p.z], rot: [0, Math.atan2(_t.x, _t.z), 0] };
}
function ribbon(c: Curve<Vector3>, width: number, side = 0): BufferGeometry {
  const n = 48, pos = new Float32Array((n + 1) * 6), nor = new Float32Array((n + 1) * 6), idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    c.getPointAt(i / n, _p); c.getTangentAt(i / n, _t); const l = Math.hypot(_t.x, _t.z) || 1, nx = _t.z / l, nz = -_t.x / l;
    pos.set([_p.x + nx * (side + width / 2), 0, _p.z + nz * (side + width / 2), _p.x + nx * (side - width / 2), 0, _p.z + nz * (side - width / 2)], i * 6); nor.set([0, 1, 0, 0, 1, 0], i * 6);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
const arrow = () => { const s = new Shape(); s.moveTo(0, 0.5); s.lineTo(0.42, 0); s.lineTo(0.42, -0.34); s.lineTo(0, 0.14); s.lineTo(-0.42, -0.34); s.lineTo(-0.42, 0); s.closePath(); return new ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI); };
/** A lane along `curve`. `gap` is the distance between its moving arrows. */
export function Lane({ curve, width = 0.34, gap = 0.55, speed = 0.16, arrows = true }: { curve: Curve<Vector3>; width?: number; gap?: number; speed?: number; arrows?: boolean }) {
  const t = useTokens();
  const geo = useMemo(() => ({ bed: ribbon(curve, width), left: ribbon(curve, 0.025, width / 2), right: ribbon(curve, 0.025, -width / 2), arrow: arrow() }), [curve, width]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const len = useMemo(() => curve.getLength(), [curve]), n = Math.max(2, Math.round(len / gap));
  return <group>
    <mesh geometry={geo.bed} position-y={0.008} receiveShadow raycast={() => null}><meshStandardMaterial color={t["accent-soft"]} roughness={0.9} /></mesh>
    {[geo.left, geo.right].map((g, i) => <mesh key={i} geometry={g} position-y={0.011} receiveShadow raycast={() => null}><meshStandardMaterial color={t["line-strong"]} roughness={0.9} /></mesh>)}
    {arrows && <MovingCopies count={n} geometry={geo.arrow} place={(i, time) => {
      // Arrows shrink away at both ends instead of popping in and out.
      const k = (i / n + (time * speed) / len) % 1, s = width * 0.62 * Math.min(1, Math.min(k, 1 - k) * 9);
      return { ...along(curve, k, 0.02), scale: [s, 1, s] };
    }}><meshBasicMaterial color={t.accent} toneMapped={false} /></MovingCopies>}
  </group>;
}
