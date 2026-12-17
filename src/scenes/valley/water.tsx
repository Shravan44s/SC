"use client";
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, Color, DodecahedronGeometry, type WebGLProgramParametersWithUniforms } from "three";
import { Copies, type Item } from "@/scenes/shared/kit";
import { useQuality } from "@/scenes/shared/quality";
import { useMotion } from "@/scenes/shared/scene-canvas";
import { blend, rng } from "./land-kit";
import { RIVER_HALF, landY, riverX, roadGap, waterY } from "./land-map";
import { GrassMaterial } from "./land-material";
import { reed } from "./land-plants";
import { usePalette } from "./palette";

/** How far the river bends sideways at `z`, as a stretch of its width. */
const slope = (z: number) => Math.hypot(1, (riverX(z + 1) - riverX(z - 1)) / 2);
/** The sheet ends just inside the bank, so its soft edge shows and never the facets of the ground. */
const HALF = RIVER_HALF + 0.75, ACROSS = 8;

/** A ribbon cut square across the river, so the flow turns with every bend. */
function surface() {
  const pos: number[] = [], nor: number[] = [], flow: number[] = [], idx: number[] = [];
  let n = 0, along = 0;
  for (let z = -240; z <= 260; z += 1.25) {
    const x = riverX(z), y = waterY(z) + 0.06, k = slope(z), dx = (riverX(z + 1) - riverX(z - 1)) / 2;
    along += 1.25 * k;
    for (let i = 0; i <= ACROSS; i++) { const o = (i / ACROSS) * 2 - 1; pos.push(x + (o * HALF) / k, y, z - (o * HALF * dx) / k); nor.push(0, 1, 0); flow.push(o * HALF, along); }
    if (n) for (let i = 0; i < ACROSS; i++) { const a = n - ACROSS - 1 + i, b = n + i; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    n += ACROSS + 1;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("aFlow", new BufferAttribute(new Float32Array(flow), 2)); g.setIndex(idx);
  return g;
}

/** Calm running water: pale shallows, a deep channel, and faint long currents that drift downstream. The noise never repeats, so no pattern shows. */
function Water() {
  const p = usePalette(), time = useRef({ value: 0 });
  const geometry = useMemo(() => surface(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useMotion(true, (dt) => { time.current.value += dt; });
  const patch = useMemo(() => {
    const shoal = { value: blend(p.water, p.soil, 0.38) }, mid = { value: blend(p.water, p.forest, 0.18) }, deep = { value: blend(p.water, p.forest, 0.5).multiplyScalar(0.72) }, sky = { value: new Color(p.sky) };
    return (s: WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { uTime: time.current, uShoal: shoal, uMid: mid, uDeep: deep, uSky: sky });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFlow; varying vec2 vFlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = aFlow;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec2 vFlow; uniform float uTime; uniform vec3 uShoal, uMid, uDeep, uSky;
          float hash(vec2 p) { p = fract(p * vec2(.1031, .1173)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.); }
          // Value in x, slope in yz.
          vec3 noise(vec2 p) {
            vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.), d = 30. * f * f * (f * (f - 2.) + 1.);
            float a = hash(i), b = hash(i + vec2(1., 0.)), c = hash(i + vec2(0., 1.)), e = hash(i + 1.);
            return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + e) * u.x * u.y, d * vec2(b - a + (a - b - c + e) * u.y, c - a + (a - b - c + e) * u.x));
          }
          // Turning each layer keeps the grid of the noise from lining up.
          const mat2 TURN = mat2(.8, .6, -.6, .8);
          vec2 gSlope;`)
        .replace("#include <color_fragment>", `
          vec2 q = vFlow; float off = abs(q.x) / ${HALF.toFixed(2)}, t = uTime;
          // Slow swirls bend everything else, so the currents meander.
          float swirl = noise(vec2(q.x * .35, q.y * .09 - t * .07)).x - .5;
          vec2 m = q + vec2(swirl * 1.8, 0.);
          float current = noise(vec2(m.x * .95, m.y * .085 - t * .17)).x * .6 + noise(TURN * vec2(m.x * 1.7, m.y * .16 - t * .3) + 7.).x * .4;
          float depth = 1. - smoothstep(.1, .95, abs(q.x / ${HALF.toFixed(2)} - .2 * sin(q.y * .06)) + swirl * .25);
          vec3 c = mix(mix(uShoal, uMid, smoothstep(0., .4, depth)), uDeep, smoothstep(.35, 1., depth) * .75);
          c = mix(c, uSky, .1 + smoothstep(.46, .78, current) * .26);
          // Ripples are dropped once they are smaller than a pixel, or they would shimmer from afar.
          float near = 1. - smoothstep(.25, .9, fwidth(q.y));
          vec3 r1 = noise(TURN * vec2(m.x * 1.5, m.y * .8 - t * 1.3)), r2 = noise(TURN * TURN * vec2(m.x * 3.1, m.y * 1.7 - t * 2.4) + 3.);
          gSlope = (r1.yz * .09 + r2.yz * .06) * near;
          c = mix(c, uSky, smoothstep(.66, .9, r1.x * .6 + r2.x * .4) * .3 * near);
          // A thin wash where the water meets the bank.
          float wash = smoothstep(.74, .84, off + swirl * .12) * (1. - smoothstep(.88, .98, off)) * smoothstep(.4, .7, noise(vec2(q.x * 1.2, q.y * .7 - t * .25)).x);
          c = mix(c, vec3(${p.night ? ".4, .47, .55" : ".88, .93, .93"}), wash * .4);
          diffuseColor.rgb = c;
          diffuseColor.a = .95 * (1. - smoothstep(.84, 1., off));`)
        .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(normalize(vec3(-gSlope.x, 1., -gSlope.y)), 0.)).xyz);");
    };
  }, [p]);
  return <mesh geometry={geometry} receiveShadow raycast={() => null}><meshStandardMaterial key={String(p.night)} roughness={0.24} envMapIntensity={0.9} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} onBeforeCompile={patch} customProgramCacheKey={() => `land-water${p.night}`} /></mesh>;
}

/** Boulders and gravel along the waterline, and reeds in the shallows. */
function Banks() {
  const p = usePalette(), detail = useQuality((s) => s.quality.detail);
  const { rocks, reeds } = useMemo(() => {
    const r = rng(63), rocks: Item[] = [], reeds: Item[] = [];
    const at = (z: number, o: number) => [riverX(z) + o * slope(z), z] as const;
    for (let i = 0; i < 230 * detail; i++) {
      const z = -130 + r() * 250, side = r() > 0.5 ? 1 : -1, big = r() < 0.2, [x] = at(z, side * (RIVER_HALF + (big ? -0.5 : 0.1) + r() * 1.1)), s = big ? 0.42 + r() * 0.5 : 0.1 + r() * 0.22, v = 0.7 + r() * 0.45;
      if (roadGap(x, z) < 4) continue;
      rocks.push({ pos: [x, Math.max(landY(x, z), waterY(z) - 0.1) + s * 0.12, z], rot: [r() * 3, r() * 6.28, r() * 3], scale: [s * (0.9 + r() * 0.6), s * (0.6 + r() * 0.4), s * (0.9 + r() * 0.5)], color: blend(p.concrete, p.soil, r() * 0.45).multiplyScalar(v * 0.8) });
    }
    // Reeds stand in beds, with open bank between them.
    for (let i = 0; i < 2600 * detail; i++) {
      const z = -130 + r() * 250, side = r() > 0.5 ? 1 : -1;
      if (Math.sin(z * 0.19 + side * 1.4) + Math.sin(z * 0.07 + side) < 0.35) continue;
      const [x] = at(z, side * (RIVER_HALF + 0.15 + r() * 1.5)), v = 0.82 + r() * 0.4;
      if (roadGap(x, z) < 4.5) continue;
      reeds.push({ pos: [x, landY(x, z) - 0.05, z], rot: [0, r() * 6.28, 0], scale: [0.7 + r() * 0.5, 0.7 + r() * 0.75, 0.7 + r() * 0.5], color: new Color(v, v * (0.95 + r() * 0.1), v * 0.85) });
    }
    return { rocks, reeds };
  }, [p, detail]);
  const stone = useMemo(() => new DodecahedronGeometry(1, 0), []), stalk = useMemo(() => reed(p), [p]);
  useEffect(() => () => stone.dispose(), [stone]); useEffect(() => () => stalk.dispose(), [stalk]);
  return <><Copies items={rocks} geometry={stone} castShadow={false}><meshLambertMaterial flatShading /></Copies><Copies items={reeds} geometry={stalk} castShadow={false}><GrassMaterial sway={0.16} /></Copies></>;
}
export function River() { return <><Water /><Banks /></>; }
