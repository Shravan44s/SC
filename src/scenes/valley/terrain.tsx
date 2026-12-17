"use client";
import { stopOn } from "@/lib/features";
import { useThree } from "@react-three/fiber";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping, type InstancedMesh, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { Copies, type Item } from "@/scenes/shared/kit";
import { useQuality } from "@/scenes/shared/quality";
import { refreshShadows, useMotion } from "@/scenes/shared/scene-canvas";
import { house, paints, truck } from "./land-farm";
import { blend, Mass, paint, rng, smooth, type V3 } from "./land-kit";
import { FIELDS, MAP, RIVER_HALF, ROAD_LENGTH, ROAD_POINTS, fieldColors, free, landY, paintGround, riverGap, riverX, roadAt, roadGap, roadS, roadZ, type RoadPoint } from "./land-map";
import { GrassMaterial, LeafMaterial, MassMaterial, groundDetail, useTicks } from "./land-material";
import { araucaria, bloom, broadleaf, bush, cropRow, farTree, gum, meadow, tuft } from "./land-plants";
import { SITE } from "./layout";
import { usePalette, type Palette } from "./palette";
import { River } from "./water";

/* ── Ground ──────────────────────────────────────────────── */
/** Grid lines: fine where people look, wide toward the horizon. */
function lines(from: number, to: number, spans: [number, number, number][], step: number) {
  const a = spans[0]![0], b = spans[spans.length - 1]![1], left: number[] = [], out: number[] = [];
  for (let x = a, s = step; x > from; s *= 1.22) { x = Math.max(from, x - s); left.push(x); }
  out.push(...left.reverse());
  for (const [p, q, s] of spans) for (let x = p; x < q - 0.01; x += s) out.push(x);
  out.push(b);
  for (let x = b, s = step; x < to; s *= 1.22) { x = Math.min(to, x + s); out.push(x); }
  return out;
}
function groundGeometry(p: Palette) {
  const xs = lines(-560, 580, [[-212, -40, 7], [-40, 4, 1.5], [4, 232, 7]], 8), zs = lines(-460, 430, [[-152, 104, 4.6]], 7), nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  const grass = new Color(p.grass), hill = new Color(p.hill), forest = new Color(p.forest), c = new Color();
  for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++, o += 3) {
    const x = xs[i]!, z = zs[j]!, y = landY(x, z);
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    c.copy(grass).lerp(hill, smooth(2, 16, y)).lerp(forest, 0.75 * smooth(0.1, 0.8, woods(x, z)) * smooth(4, 14, y));
    col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
  }
  const at = (i: number, j: number) => pos[(j * nx + i) * 3 + 1]!;
  for (let j = 0, o = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, o += 3) {
    const a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), d = Math.max(0, j - 1), e = Math.min(nz - 1, j + 1);
    const gx = (at(b, j) - at(a, j)) / (xs[b]! - xs[a]!), gz = (at(i, e) - at(i, d)) / (zs[e]! - zs[d]!), l = Math.hypot(gx, 1, gz);
    nor[o] = -gx / l; nor[o + 1] = 1 / l; nor[o + 2] = -gz / l;
    if (i < nx - 1 && j < nz - 1) { const q = j * nx + i; idx[k++] = q; idx[k++] = q + nx; idx[k++] = q + 1; idx[k++] = q + 1; idx[k++] = q + nx; idx[k++] = q + nx + 1; }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setAttribute("color", new BufferAttribute(col, 3)); g.setIndex(new BufferAttribute(idx, 1));
  return g;
}
/** Where woodland grows, from -1 to 1. */
const woods = (x: number, z: number) => Math.sin(x * 0.033 + 2) * Math.cos(z * 0.041 + 0.5) * 0.6 + Math.sin(x * 0.011 + z * 0.027) * 0.5 + 0.15;

/** The painted ground. Shared with the pieces of land that rise out of it, so the two always match. */
export function useGroundMaterial() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const map = useMemo(() => paintGround(p, (detail > 0.5 ? 1536 : 768) / MAP[2]), [p, detail]);
  const grain = useMemo(() => groundDetail(), []);
  useEffect(() => () => map.dispose(), [map]); useEffect(() => () => grain.dispose(), [grain]);
  const material = useMemo(() => {
    const dry = blend(p.grassDry, p.grass, 0.2);
    const m = new MeshLambertMaterial({ vertexColors: true });
    m.customProgramCacheKey = () => `land-ground${p.night}`;
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      s.uniforms.uMap = { value: map }; s.uniforms.uGrain = { value: grain }; s.uniforms.uDry = { value: dry };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vLand;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = position.xz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vLand; uniform sampler2D uMap; uniform sampler2D uGrain; uniform vec3 uDry;")
        .replace("#include <color_fragment>", `
          vec2 m = (vLand - vec2(${MAP[0].toFixed(1)}, ${MAP[1].toFixed(1)})) / vec2(${MAP[2].toFixed(1)}, ${MAP[3].toFixed(1)});
          vec2 edge = smoothstep(vec2(0.), vec2(.07), m) * smoothstep(vec2(0.), vec2(.07), 1. - m);
          float wide = texture2D(uGrain, vLand * .0047).r, mid = texture2D(uGrain, vLand.yx * .031 + .3).r, fine = texture2D(uGrain, vLand * .23).r;
          float blade = texture2D(uGrain, vLand * vec2(.62, .47)).r, clump = texture2D(uGrain, vLand.yx * .087 + .6).r;
          vec3 wild = mix(vColor.rgb, uDry, smoothstep(.45, .72, wide) * .5);
          vec3 land = mix(wild, texture2D(uMap, m).rgb, edge.x * edge.y);
          // Only where it is green: lush hollows, sun-bleached rises and clumps that catch the light.
          float green = smoothstep(.0, .06, land.g - max(land.r, land.b));
          land = mix(land, land * vec3(.66, .9, .6), green * smoothstep(.5, .3, clump) * .75);
          land = mix(land, land * vec3(1.3, 1.16, .8), green * smoothstep(.54, .72, clump + (mid - .5) * .4) * .6);
          land *= mix(1., .55 + .9 * blade, .35 + green * .4);
          diffuseColor.rgb = land * (.42 + 1.1 * fine) * (.5 + .9 * mid) * (.62 + .66 * wide) * ${p.night ? "1.4" : ".9"};`);
    };
    return m;
  }, [p, map, grain]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
function Ground({ material }: { material: Material }) {
  const p = usePalette(), geometry = useMemo(() => groundGeometry(p), [p]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} receiveShadow raycast={() => null} />;
}

/* ── Road, bridge, poles, fences and far farms ───────────── */
function roadside(p: Palette) {
  const r = rng(15), m = new Mass(r, false, true), q = paints(p), tar = paint(p.road, { vary: 0.05 }), verge = paint(blend(p.yard, p.soil, 0.45), { vary: 0.1 }), white = paint(p.roadLine, { vary: 0.03 });
  const side = (a: RoadPoint, o: number, y: number): V3 => [a.x - a.dz * o, a.y + y, a.z + a.dx * o];
  const pts = ROAD_POINTS.filter((_, i) => i % 2 === 0);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, strip = (k: typeof tar, o0: number, o1: number, y0: number, y1: number) => m.quad(k, side(a, o1, y1), side(b, o1, y1), side(b, o0, y0), side(a, o0, y0));
    strip(tar, -2.2, 2.2, 0, 0); strip(verge, -3.1, -2.2, -0.12, -0.01); strip(verge, 2.2, 3.1, -0.01, -0.12);
    strip(white, -2.02, -1.9, 0.02, 0.02); strip(white, 1.9, 2.02, 0.02, 0.02); if (i % 2) strip(white, -0.08, 0.08, 0.02, 0.02);
  }
  // Spurs up to each yard, flared where they meet the road.
  for (const k of (["plant", "warehouse", "factory", "markets"] as const).filter(stopOn)) {
    const s = SITE[k], x = s.x, z0 = s.z + s.hd, z1 = roadZ(x) - 1.5, c = tar;
    if (z1 < z0) continue;
    const rows: [number, number][] = [[z0 - 0.6, 2], [z0 + (z1 - z0) * 0.5, 2.2], [z1 - (z1 - z0) * 0.2, 3.1], [z1, 4.6]];
    for (let i = 1; i < rows.length; i++) { const [a, w] = rows[i - 1]!, [b, v] = rows[i]!; m.quad(c, [x - w, 0.035, a], [x - v, 0.035, b], [x + v, 0.035, b], [x + w, 0.035, a]); }
  }
  // Bridge.
  const si = ROAD_POINTS.findIndex((a) => a.x > riverX(a.z)), mid = ROAD_POINTS[si]!, yaw = Math.atan2(mid.dx, mid.dz);
  m.at([mid.x, 0, mid.z], [0, yaw, 0], () => {
    const L = 14;
    m.box(q.stone, [6, 0.5, L], [0, -0.26, 0], { bevel: 0.05 });
    for (const s of [-1, 1]) { m.box(q.stone, [0.34, 0.34, L + 0.4], [s * 2.85, 0.16, 0], { bevel: 0.05 }); for (let i = 0; i <= 7; i++) m.box(q.stone, [0.2, 0.62, 0.22], [s * 2.85, 0.6, -L / 2 + (i * L) / 7], { bevel: 0.03 }); for (const y of [0.62, 0.9]) m.box(q.steel, [0.08, 0.09, L], [s * 2.85, y, 0]); }
    for (const z of [-3.2, 3.2]) { m.box(q.stone, [5.4, 2.4, 0.7], [0, -1.6, z], { bevel: 0.1 }); m.box(q.stone, [6, 0.36, 1], [0, -0.6, z], { bevel: 0.06 }); }
  });
  // Power poles on the far side of the road from the sites.
  const at: RoadPoint = { x: 0, y: 0, z: 0, dx: 1, dz: 0, s: 0 }, poles: V3[] = [];
  m.dirt = true;
  for (let s = 30; s < ROAD_LENGTH - 20; s += 21) { roadAt(s, at); const x = at.x - at.dz * 4.6, z = at.z + at.dx * 4.6; if (riverGap(x, z) < 4) continue; const y = landY(x, z), turn = Math.atan2(at.dx, at.dz); poles.push([x, y, z]);
    m.at([x, y, z], [0, turn, 0], () => { m.cyl(q.woodDark, 0.09, 0.14, 6.4, [0, 3.1, 0], undefined, 8); m.box(q.woodDark, [1.7, 0.12, 0.12], [0, 5.9, 0]); for (const o of [-0.75, 0, 0.75]) m.cyl(q.wall, 0.04, 0.06, 0.2, [o, 6.06 + (o ? 0 : 0.28), 0], undefined, 6); if (poles.length % 4 === 1) m.cyl(q.steel, 0.24, 0.24, 0.7, [0.3, 4.9, 0.1], undefined, 12); }); }
  // Fences round the pastures, and hay on the stubble.
  for (const f of FIELDS) {
    const [a, b, c, d] = f.pts, fr = rng(f.seed + 1);
    if (f.crop === "pasture") for (const [s, t] of [[a, b], [b, c], [c, d], [d, a]] as const) {
      const n = Math.ceil(Math.hypot(t[0] - s[0], t[1] - s[1]) / 2.6), on = (i: number): V3 => { const x = s[0] + ((t[0] - s[0]) * i) / n, z = s[1] + ((t[1] - s[1]) * i) / n; return [x, landY(x, z), z]; };
      for (let i = 0; i < n; i++) { const u = on(i), v = on(i + 1); m.box(q.wood, [0.14, 1.1, 0.14], [u[0], u[1] + 0.45, u[2]]); for (const y of [0.4, 0.8]) for (const [s0, s1] of [[u, v], [v, u]] as const) m.quad(q.wood, [s0[0], s0[1] + y - 0.06, s0[2]], [s1[0], s1[1] + y - 0.06, s1[2]], [s1[0], s1[1] + y + 0.06, s1[2]], [s0[0], s0[1] + y + 0.06, s0[2]]); }
    }
    if (f.crop === "stubble") for (let i = 0; i < 7; i++) { const u = 0.12 + fr() * 0.76, v = 0.12 + fr() * 0.76, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (d[1] - a[1]) * v; m.cyl(paint(blend(p.grassDry, p.cured, 0.4), { vary: 0.1 }), 0.62, 0.62, 1.05, [x, landY(x, z) + 0.6, z], [Math.PI / 2, 0, fr() * 3], 14); }
  }
  for (const [x, z, t, w] of [[-128, -30, 0.3, 0], [-64, -63, -0.2, 1], [42, -62.5, 0.1, 0], [98, -63, 0.4, 1], [128, 42, 2.8, 1], [-48, 61, 0.2, 0], [60, 63, -0.2, 1], [-118, 62, 0.4, 1]] as const) {
    house(m, q, [x, landY(x, z) - 0.1, z], t, w ? q.wall : q.lime, false);
    m.at([x + 7, landY(x + 7, z) - 0.1, z - 1], [0, t, 0], () => { m.box(q.wood, [4, 2.6, 5], [0, 1.3, 0]); for (const s of [-1, 1]) m.box(q.tin, [2.7, 0.1, 5.6], [s * 1.15, 3.05, 0], { rot: [0, 0, -s * 0.42] }); m.box(q.woodDark, [1.8, 1.9, 0.1], [0, 0.95, 2.53]); });
  }
  return { geometry: m.build(), poles };
}
function wires(poles: V3[]) {
  const pos: number[] = [];
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1]!, b = poles[i]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > 40) continue;
    const nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
    for (const o of [-0.75, 0, 0.75]) { const on = (t: number) => [a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + (o ? 6.15 : 6.42) - 4 * t * (1 - t) * 0.7, a[2] + (b[2] - a[2]) * t + nz * o]; for (let k = 0; k < 8; k++) pos.push(...on(k / 8), ...on((k + 1) / 8)); }
  }
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); return g;
}
function Roadside() {
  const p = usePalette();
  const { geometry, line } = useMemo(() => { const b = roadside(p); return { geometry: b.geometry, line: wires(b.poles) }; }, [p]);
  useEffect(() => { refreshShadows(); return () => { geometry.dispose(); line.dispose(); }; }, [geometry, line]);
  return <><mesh geometry={geometry} castShadow receiveShadow raycast={() => null}><MassMaterial /></mesh>
    <lineSegments geometry={line} raycast={() => null}><lineBasicMaterial color={blend(p.trim, p.road, 0.55)} /></lineSegments></>;
}

/** West, middle and east, so whatever is out of view is skipped. */
const thirds = (items: Item[]) => { const out: Item[][] = [[], [], []]; for (const it of items) out[it.pos[0] < -48 ? 0 : it.pos[0] < 62 ? 1 : 2]!.push(it); return out; };

/* ── Standing crops ──────────────────────────────────────── */
function cropItems(p: Palette, detail: number): Item[] {
  const r = rng(45), out: Item[] = [];
  for (const f of FIELDS) {
    const tall = { tobacco: 0.95, maize: 1.7, young: 0.45, stubble: 0, ploughed: 0, pasture: 0 }[f.crop], [a, b, c, d] = f.pts;
    if (!tall || a[1] < -70 || a[1] > 92) continue;
    const k = fieldColors(p, f.crop), len = (u: readonly [number, number], v: readonly [number, number]) => Math.hypot(v[0] - u[0], v[1] - u[1]), across = f.along ? len(a, b) : len(a, d), down = f.along ? len(a, d) : len(a, b), step = Math.max(1.85, k.step) / Math.max(0.55, detail), n = Math.floor(across / step), cuts = Math.max(2, Math.round(down / 2.4));
    const spot = (u: number, v: number): [number, number] => { const [s, t] = f.along ? [u, v] : [v, u]; return [(a[0] * (1 - s) + b[0] * s) * (1 - t) + (d[0] * (1 - s) + c[0] * s) * t, (a[1] * (1 - s) + b[1] * s) * (1 - t) + (d[1] * (1 - s) + c[1] * s) * t]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < cuts; j++) {
      const u = (i + 0.5) / n, [x, z] = spot(u, (j + 0.5) / cuts), [x2, z2] = spot(u, (j + 1) / cuts), patch = 0.5 + 0.5 * Math.sin(x * 0.21 + f.seed) * Math.cos(z * 0.17), s = 0.85 + r() * 0.3;
      out.push({ pos: [x, landY(x, z) - 0.05, z], rot: [0, Math.atan2(x2 - x, z2 - z) + (r() > 0.5 ? Math.PI : 0), 0], scale: [s, tall * (0.8 + patch * 0.25 + r() * 0.15), down / cuts / 2.4], color: k.row.clone().lerp(k.base, r() * 0.25).multiplyScalar(0.8 + patch * 0.25 + r() * 0.2) });
    }
  }
  return out;
}
function Crops() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const items = useMemo(() => thirds(cropItems(p, detail)), [p, detail]), geometry = useMemo(() => cropRow(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <>{items.map((part, i) => <Copies key={i} items={part} geometry={geometry} castShadow={false}><LeafMaterial cut={0.35} /></Copies>)}</>;
}

/* ── Trees ───────────────────────────────────────────────── */
type Kind = "broad" | "gum" | "pine" | "far" | "bush" | "tuft";
function plant(detail: number): Record<Kind, Item[]> {
  const r = rng(99), out: Record<Kind, Item[]> = { broad: [], gum: [], pine: [], far: [], bush: [], tuft: [] };
  const add = (k: Kind, x: number, z: number, s: number, tone: number) => out[k].push({ pos: [x, landY(x, z) - 0.06, z], rot: [0, r() * 6.28, 0], scale: [s * (0.9 + r() * 0.2), s * (0.88 + r() * 0.28), s * (0.9 + r() * 0.2)], color: new Color().setRGB(tone * (0.9 + r() * 0.28), tone, tone * (0.84 + r() * 0.2)) });
  const want = (k: Kind, n: number) => out[k].length < n * detail;
  for (let i = 0; i < 10000; i++) {
    const x = -205 + r() * 425, z = -158 + r() * 310, u = r(), bank = riverGap(x, z) < 11, edge = z > 30;
    if (!free(x, z, 1) || (bank && u > 0.34)) continue;
    if (!bank && !edge && woods(x, z) < -0.1 && u > 0.16) continue;
    const t = 0.82 + r() * 0.36, s = 0.78 + r() * 0.5, pick = r();
    if (pick < 0.42 || bank) { if (want("broad", 125)) add("broad", x, z, s * 1.05, t); } else if (pick < 0.66) { if (want("gum", 58)) add("gum", x, z, s * 0.95, t); } else if (pick < 0.85) { if (want("pine", 38)) add("pine", x, z, s * 0.95, t); } else if (want("bush", 110)) add("bush", x, z, s * 1.2, t);
  }
  // Hedgerows along field edges.
  for (const f of FIELDS) {
    const [a, b, c] = f.pts, side = f.seed % 3 === 0 ? ([a, b] as const) : ([b, c] as const), n = Math.hypot(side[1][0] - side[0][0], side[1][1] - side[0][1]), dz = side[0] === a ? -1.6 : 0, dx = side[0] === a ? 0 : 1.7;
    for (let d = 0; d < n; d += (3 + r() * 6) / Math.max(0.5, detail)) { const x = side[0][0] + ((side[1][0] - side[0][0]) * d) / n + dx, z = side[0][1] + ((side[1][1] - side[0][1]) * d) / n + dz, u = r(); if (roadGap(x, z) < 5.5 || riverGap(x, z) < 5) continue; const low = z > 20 && z < 60; add(u < 0.86 || low ? "bush" : "broad", x, z, u < 0.86 || low ? 0.8 + r() * 0.8 : 0.6 + r() * 0.35, 0.85 + r() * 0.35); }
  }
  for (let i = 0; i < 15000 && want("far", 620); i++) {
    const q = r(), z = -62 - q * q * 330, x = 12 + (r() - 0.5) * (430 + -z * 0.9), y = landY(x, z);
    if (woods(x, z) < 0.22 + r() * 0.2 || y < 1 || !free(x, z, 1.5, false)) continue;
    add("far", x, z, (0.8 + r() * 0.5) * (1 + smooth(-110, -340, z) * 1.5), 0.74 + r() * 0.42);
  }
  for (let i = 0; i < 9000 && want("tuft", 1000); i++) { const near = r() < 0.6, x = -150 + r() * 320, z = near ? roadZ(x) + (r() - 0.5) * 22 : -34 + r() * 76; if (roadGap(x, z) < 3.5 || (Math.abs(x - SITE.farms.x - 1) < 4 && z > 24) || riverGap(x, z) < RIVER_HALF + 0.4) continue; if (!free(x, z, 0.2, false)) continue; add(r() < 0.07 ? "bush" : "tuft", x, z, 0.6 + r() * 0.7, 0.85 + r() * 0.4); }
  return out;
}
const SHAPE: Record<Kind, true> = { broad: true, gum: true, pine: true, far: true, bush: true, tuft: true };
function Plants() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const sets = useMemo(() => { const all = plant(detail); return (Object.keys(SHAPE) as Kind[]).map((k) => ({ k, parts: k === "broad" || k === "far" || k === "gum" ? thirds(all[k]) : [all[k]] })); }, [detail]);
  const shapes = useMemo(() => ({ broad: broadleaf(p), gum: gum(p), pine: araucaria(p), far: farTree(p), bush: bush(p), tuft: tuft(p) }), [p]);
  useEffect(() => () => Object.values(shapes).forEach((g) => g.dispose()), [shapes]);
  useEffect(() => refreshShadows(), [sets, shapes]);
  return <>{sets.flatMap(({ k, parts }) => parts.map((items, i) => <Copies key={k + i} items={items} geometry={shapes[k]} castShadow={k === "broad" || k === "gum" || k === "pine"}><LeafMaterial cut={k === "far" ? 0.3 : 0.4} /></Copies>))}</>;
}

/* ── Meadow ──────────────────────────────────────────────── */
/** Wild flowers by drift: daisies, buttercups, lavender and a few poppies. */
const PETALS = ["#ffffff", "#ffe27a", "#c9b3ff", "#ffffff", "#ff9c8a"];
function meadowItems(detail: number) {
  const r = rng(131), grass: Item[] = [], flowers: Item[] = [], pastures = FIELDS.filter((f) => f.crop === "pasture");
  const add = (x: number, z: number) => {
    const y = landY(x, z), v = 0.8 + r() * 0.42, dry = r() * 0.25, s = 0.7 + r() * 0.75, drift = Math.sin(x * 0.17 + 1.3) * Math.sin(z * 0.21) + Math.sin(x * 0.05 - z * 0.06) * 0.5;
    grass.push({ pos: [x, y - 0.04, z], rot: [0, r() * 6.28, 0], scale: [s, s * (0.65 + r() * 0.6), s], color: new Color(v * (0.92 + dry), v, v * (0.9 - dry)) });
    if (drift > 0.55 && r() < 0.5) flowers.push({ pos: [x + r() - 0.5, y, z + r() - 0.5], rot: [0, r() * 6.28, 0], scale: [s, 0.7 + r() * 0.5, s], color: new Color(PETALS[Math.floor(Math.abs(Math.sin(x * 0.04 + z * 0.03)) * 4.99)]!) });
  };
  const clear = (x: number, z: number) => roadGap(x, z) > 3.6 && riverGap(x, z) > RIVER_HALF + 1.2 && free(x, z, 0.2, false);
  // Thickest near the road and the river, where the eye goes first.
  for (let i = 0; i < 60000 && grass.length < 9000 * detail; i++) {
    const k = r(), z0 = -70 + r() * 165, x = k < 0.25 ? riverX(z0) + (r() - 0.5) * 34 : -130 + r() * 270, z = k > 0.6 ? roadZ(x) + (r() - 0.5) * 34 : z0;
    if (clear(x, z)) add(x, z);
  }
  for (const f of pastures) { const [a, b, c, d] = f.pts; if (a[1] < -70) continue; for (let i = 0; i < 750 * detail; i++) { const u = r(), v = r(); add((a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v); } }
  return { grass: thirds(grass), flowers };
}
function Meadow() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const { grass, flowers } = useMemo(() => meadowItems(detail), [detail]), blade = useMemo(() => meadow(p), [p]), petal = useMemo(() => bloom(), []);
  useEffect(() => () => blade.dispose(), [blade]); useEffect(() => () => petal.dispose(), [petal]);
  return <>{grass.map((items, i) => <Copies key={i} items={items} geometry={blade} castShadow={false}><GrassMaterial /></Copies>)}
    <Copies items={flowers} geometry={petal} castShadow={false}><GrassMaterial /></Copies></>;
}

/* ── Traffic ─────────────────────────────────────────────── */
/** Loaded trucks head for the plant and factory, empty ones come back. They carry a soft patch of shade, because the sun's shadows stand still. */
const FLEET = [{ count: 4, way: 1, loaded: true }, { count: 2, way: -1, loaded: false }] as const;
function Traffic() {
  const p = usePalette();
  const built = useMemo(() => {
    const trucks = FLEET.map((f) => { const m = new Mass(rng(7), false), q = paints(p); truck(m, q, f.loaded, f.loaded ? q.cream : q.blue); return m.build(); });
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, l = g.createRadialGradient(32, 32, 8, 32, 32, 32);
    l.addColorStop(0, "rgba(0,0,0,.62)"); l.addColorStop(0.6, "rgba(0,0,0,.4)"); l.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = l; g.fillRect(0, 0, 64, 64);
    return { trucks, map: new CanvasTexture(c), shade: new PlaneGeometry(3.4, 8).rotateX(-Math.PI / 2).translate(0.35, 0.05, -0.3) };
  }, [p]);
  useEffect(() => () => { built.trucks.forEach((g) => g.dispose()); built.map.dispose(); built.shade.dispose(); }, [built]);
  const meshes = useRef<(InstancedMesh | null)[]>([]), shade = useRef<InstancedMesh>(null), clock = useRef(0);
  const place = useMemo(() => {
    const at: RoadPoint = { x: 0, y: 0, z: 0, dx: 1, dz: 0, s: 0 }, o = new Object3D(), from = 18, span = ROAD_LENGTH - 36;
    return (list: (InstancedMesh | null)[], dark: InstancedMesh | null, time: number) => {
      let n = 0;
      for (let f = 0; f < FLEET.length; f++) {
        const { count, way } = FLEET[f]!, mesh = list[f];
        for (let i = 0; i < count; i++, n++) {
          const run = (((i + 0.35 * (way > 0 ? 1 : 2)) / count) * span + i * 9 + time * (4.6 + (i % 3) * 0.12)) % span;
          roadAt(from + (way > 0 ? run : span - run), at);
          o.position.set(at.x - at.dz * way * 1.02, at.y, at.z + at.dx * way * 1.02); o.rotation.y = Math.atan2(at.dx * way, at.dz * way);
          o.scale.setScalar(Math.max(0.001, Math.min(1, run / 6, (span - run) / 6))); o.updateMatrix();
          mesh?.setMatrixAt(i, o.matrix); dark?.setMatrixAt(n, o.matrix);
        }
        if (mesh) mesh.instanceMatrix.needsUpdate = true;
      }
      if (dark) dark.instanceMatrix.needsUpdate = true;
    };
  }, []);
  useLayoutEffect(() => place(meshes.current, shade.current, clock.current));
  useMotion(true, (dt) => { clock.current += dt; place(meshes.current, shade.current, clock.current); });
  return <>{FLEET.map((f, i) => <instancedMesh key={i} ref={(m) => { meshes.current[i] = m; }} args={[built.trucks[i], undefined, f.count]} frustumCulled={false} receiveShadow raycast={() => null}><MassMaterial /></instancedMesh>)}
    <instancedMesh ref={shade} args={[built.shade, undefined, 6]} frustumCulled={false} raycast={() => null} renderOrder={4}><meshBasicMaterial map={built.map} transparent depthWrite={false} /></instancedMesh></>;
}

/* ── Lit route while tracing ─────────────────────────────── */
function Trail() {
  const p = usePalette(), invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => {
    const a = roadS(SITE.farms.x + 1), b = roadS((stopOn("factory") ? SITE.factory : SITE.warehouse).x), pos: number[] = [], uv: number[] = [], idx: number[] = []; let n = 0;
    for (const q of ROAD_POINTS) { if (q.s < a || q.s > b) continue; for (const o of [-1.75, 1.75]) { pos.push(q.x - q.dz * o, q.y + 0.09, q.z + q.dx * o); uv.push((q.s - a) / 19, o > 0 ? 1 : 0); } if (n) idx.push(n - 2, n - 1, n, n, n - 1, n + 1); n += 2; }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g;
  }, []);
  const map = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d")!, img = g.createImageData(256, 64);
    for (let y = 0, o = 0; y < 64; y++) for (let x = 0; x < 256; x++, o += 4) { const v = Math.abs(y - 31.5) / 32, soft = (1 - v) ** 1.4, t = x / 255, pulse = t < 0.94 ? (t / 0.94) ** 5 : (1 - t) / 0.06, line = v > 0.74 && v < 0.86 ? 0.8 : 0; img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = 255 * Math.min(1, 0.5 * soft + line + pulse * soft * 0.95); }
    g.putImageData(img, 0, 0); const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; return t;
  }, []);
  useEffect(() => { invalidate(); return () => { geometry.dispose(); map.dispose(); }; }, [geometry, map, invalidate]);
  const flow = useRef(map);
  useMotion(true, (dt) => { flow.current.offset.x = (flow.current.offset.x - dt * 0.55) % 1; });
  return <mesh geometry={geometry} raycast={() => null} renderOrder={3}><meshBasicMaterial map={map} color={new Color(p.trail).multiplyScalar(1.5)} transparent depthWrite={false} side={DoubleSide} toneMapped={false} /></mesh>;
}

/** The land between the sites: hills, fields, river, road, trees and traffic. Each part arrives on its own tick. */
export const Terrain = memo(function Terrain({ trail, ground }: { ground: Material; /** Light the road between the farms and the last stop leaf reaches. */ trail: boolean }) {
  const n = useTicks(5);
  return <><Ground material={ground} />{n > 0 && <><River /><Roadside /></>}{n > 1 && <Plants />}{n > 2 && <Crops />}{n > 3 && <Traffic />}{n > 4 && <Meadow />}{trail && <Trail />}</>;
});
