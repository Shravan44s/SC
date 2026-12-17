"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import { useMotion } from "@/scenes/shared/scene-canvas";
import { rng } from "./land-kit";
import { usePalette } from "./palette";

function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return { c, g: c.getContext("2d", { willReadFrequently: true })! }; }

/** Grey wear for walls, roofs and wood: faint specks and rain streaks. */
function grainTexture() {
  const { c, g } = canvas(256, 256), r = rng(5);
  g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { const x = r() * 256, y = r() * 256, s = 14 + r() * 34, l = g.createRadialGradient(x, y, 0, x, y, s), v = r() > 0.5 ? "255,255,255" : "120,118,112"; l.addColorStop(0, `rgba(${v},.16)`); l.addColorStop(1, `rgba(${v},0)`); g.fillStyle = l; g.fillRect(x - s, y - s, s * 2, s * 2); }
  for (let i = 0; i < 1300; i++) { const v = r() > 0.5 ? 255 : 70; g.fillStyle = `rgba(${v},${v},${v},${0.05 + r() * 0.1})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 9); }
  return repeat(new CanvasTexture(c));
}
/** Blades, pebbles and clumps, used at several sizes over the whole ground. */
export function groundDetail() {
  const { c, g } = canvas(256, 256), r = rng(9);
  g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256);
  const near = (v: number, e: number) => (v < e ? [0, 256] : v > 256 - e ? [0, -256] : [0]);
  const wrap = (x: number, y: number, s: number, draw: (x: number, y: number) => void) => { for (const dx of near(x, s)) for (const dy of near(y, s)) draw(x + dx, y + dy); };
  for (let i = 0; i < 46; i++) { const x = r() * 256, y = r() * 256, s = 12 + r() * 34, v = r() > 0.5 ? 205 : 50; wrap(x, y, s, (px, py) => { const l = g.createRadialGradient(px, py, 0, px, py, s); l.addColorStop(0, `rgba(${v},${v},${v},.22)`); l.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = l; g.fillRect(px - s, py - s, s * 2, s * 2); }); }
  for (let i = 0; i < 3200; i++) { const x = r() * 256, y = r() * 256, v = r() > 0.5 ? 200 + r() * 55 : r() * 70; g.strokeStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.3})`; g.lineWidth = 0.7 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 1 - r() * 6); g.stroke(); }
  return repeat(new CanvasTexture(c));
}
function repeat<T extends Texture>(t: T): T { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4; return t; }

/** Leaf shapes for trees, grass and tobacco in one sheet of 4 by 2 cells, so all plants share one material. */
export const CELL = { clump: [0, 0], needles: [1, 0], solid: [2, 0], tuft: [3, 0], tobacco: [0, 1], flower: [1, 1], cured: [2, 1], gum: [3, 1] } as const;
export type Cell = keyof typeof CELL;
function leafSheet() {
  const S = 128, { g } = canvas(S * 4, S * 2), r = rng(21);
  const cell = (k: Cell, draw: () => void) => { const [x, y] = CELL[k]; g.save(); g.beginPath(); g.rect(x * S + 2, y * S + 2, S - 4, S - 4); g.clip(); g.translate(x * S, y * S); draw(); g.restore(); };
  const grey = (v: number) => `rgb(${v},${v},${v})`;
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.strokeStyle = grey(v * 0.8); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); };
  cell("clump", () => { for (let i = 0; i < 190; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 54 * (0.82 + 0.18 * Math.sin(a * 5)); leaf(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r() * 6.28, 6 + r() * 5, 4 + r() * 4, 120 + (i / 190) * 110 + r() * 25); } });
  cell("gum", () => { for (let i = 0; i < 150; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 50; leaf(64 + Math.cos(a) * d, 60 + Math.sin(a) * d, 1.57 + (r() - 0.5) * 1.5, 8 + r() * 7, 2.6 + r() * 2, 115 + (i / 150) * 110 + r() * 25); } });
  cell("needles", () => { for (let i = 0; i < 620; i++) { const a = r() * 6.28, d = 6 + r() * 34, l = 12 + r() * 14, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, b = a + (r() - 0.5) * 1.3; g.strokeStyle = grey(95 + r() * 150); g.lineWidth = 1.6 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); } });
  cell("solid", () => { g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, S, S); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,60,60,${r() * 0.22})`; g.fillRect(r() * S, r() * S, 1 + r() * 3, 6 + r() * 26); } });
  cell("tuft", () => { for (let i = 0; i < 70; i++) { const x = 24 + r() * 80, l = 40 + r() * 70, b = (x - 64) * 0.5 + (r() - 0.5) * 34, w = 2 + r() * 2.4; g.fillStyle = grey(110 + r() * 140); g.beginPath(); g.moveTo(x - w, S); g.quadraticCurveTo(x + b * 0.2, S - l * 0.6, x + b, S - l); g.quadraticCurveTo(x + b * 0.4 + w, S - l * 0.5, x + w, S); g.fill(); } });
  // One broad leaf, base at the top edge, tip at the bottom.
  const broad = (base: number, vein: string, ragged: number) => {
    g.beginPath(); g.moveTo(60, 3);
    for (let i = 0; i <= 24; i++) { const k = i / 24; g.lineTo(64 - (4 + 57 * Math.sin(Math.PI * k ** 0.82) ** 0.8) * (1 - ragged * r()) * (k > 0.99 ? 0 : 1), 3 + k * 121); }
    for (let i = 24; i >= 0; i--) { const k = i / 24; g.lineTo(64 + (4 + 57 * Math.sin(Math.PI * k ** 0.82) ** 0.8) * (1 - ragged * r()) * (k > 0.99 ? 0 : 1), 3 + k * 121); }
    g.closePath();
    const l = g.createLinearGradient(0, 0, S, 0); l.addColorStop(0, grey(base * 0.86)); l.addColorStop(0.46, grey(base)); l.addColorStop(0.5, grey(base * 0.8)); l.addColorStop(0.54, grey(base)); l.addColorStop(1, grey(base * 0.9));
    g.fillStyle = l; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() > 0.5 ? 255 : 60},${r() > 0.5 ? 255 : 60},60,.06)`; g.beginPath(); g.ellipse(r() * S, r() * S, 4 + r() * 12, 4 + r() * 8, r() * 3, 0, 6.3); g.fill(); }
    g.strokeStyle = vein; g.lineWidth = 1.3;
    for (let i = 0; i < 11; i++) { const y = 10 + i * 10; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * 30, y + 8, 64 + s * 60, y + 24); g.stroke(); } }
    g.lineWidth = 4; g.beginPath(); g.moveTo(64, 2); g.lineTo(64, 122); g.stroke(); g.restore();
  };
  cell("tobacco", () => broad(205, "rgba(255,255,255,.5)", 0.03));
  cell("cured", () => broad(190, "rgba(60,50,40,.35)", 0.22));
  cell("flower", () => { for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 44, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 9 + r() * 5; g.fillStyle = grey(200 + r() * 55); g.beginPath(); for (let k = 0; k < 10; k++) { const q = (k / 10) * 6.28, l = k % 2 ? s * 0.55 : s; g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); } g.fill(); g.fillStyle = "rgba(90,90,90,.6)"; g.beginPath(); g.arc(x, y, 2, 0, 6.3); g.fill(); } });
  // Clear pixels get a mid tone, or the edges would pick up black when the texture is scaled down.
  const raw = g.getImageData(0, 0, S * 4, S * 2).data, d = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 4) { const a = raw[i + 3]!, clear = a < 40; d[i] = clear ? 165 : raw[i]!; d[i + 1] = clear ? 165 : raw[i + 1]!; d[i + 2] = clear ? 165 : raw[i + 2]!; d[i + 3] = a; }
  const t = new DataTexture(d, S * 4, S * 2, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Counts up by one per tick after mounting, so parts can arrive one at a time instead of freezing the page. */
export function useTicks(last: number) {
  const [n, setN] = useState(0);
  useEffect(() => { if (n >= last) return; const t = setTimeout(() => setN(n + 1), 12); return () => clearTimeout(t); }, [n, last]);
  return n;
}

/* Shared by the terrain and the farms. Freed when the last user leaves. */
interface Shared { grain: Texture; leaves: Texture }
let shared: Shared | null = null, users = 0;
export function useLandTextures(): Shared {
  const t = useMemo(() => (shared ??= { grain: grainTexture(), leaves: leafSheet() }), []);
  useEffect(() => { users++; return () => { if (--users === 0) { t.grain.dispose(); t.leaves.dispose(); if (shared === t) shared = null; } }; }, [t]);
  return t;
}

/** Painted parts from `Mass`: colour, metal and night glow all come from the geometry. `mute` greys a part that is not on the traced trail. */
export function MassMaterial({ mute = 0 }: { mute?: number }) {
  const { grain } = useLandTextures(), p = usePalette();
  const fade = useRef({ value: 0 });
  const patch = useMemo(() => {
    const glow = { value: new Color(p.windowGlow).multiplyScalar(p.windowPower) };
    return (s: WebGLProgramParametersWithUniforms) => {
      s.uniforms.uGlow = glow; s.uniforms.uMute = fade.current;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFx; varying vec2 vFx;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFx = aFx;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFx; uniform vec3 uGlow; uniform float uMute;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))) * .8, uMute);")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .36, vFx.x);").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFx.x * .55;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uGlow * vFx.y;");
    };
  }, [p]);
  useLayoutEffect(() => { fade.current.value = mute; }, [mute]);
  return <meshStandardMaterial key={String(p.night)} vertexColors map={grain} roughness={0.86} onBeforeCompile={patch} customProgramCacheKey={() => "land-mass"} />;
}
/** Dusk light is low, so leaves get a little of it back. */
const DUSK_LEAF = new Color(1.25, 1.25, 1.35), DAY_LEAF = new Color(0.88, 0.88, 0.88);
const softLeaf = (s: WebGLProgramParametersWithUniforms) => {
  // Cards keep the rounded normals they were given, whichever side faces the camera.
  s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;");
};
export function LeafMaterial({ cut = 0.4 }: { cut?: number }) {
  const { leaves } = useLandTextures(), p = usePalette();
  return <meshLambertMaterial vertexColors color={p.night ? DUSK_LEAF : DAY_LEAF} map={leaves} alphaTest={cut} side={DoubleSide} shadowSide={DoubleSide} onBeforeCompile={softLeaf} customProgramCacheKey={() => "land-leaf"} />;
}

/** Leaf cards that lean in gusts crossing the valley. Roots stay put; `sway` is how far a tip one unit up moves. */
export function GrassMaterial({ sway = 0.14 }: { sway?: number }) {
  const { leaves } = useLandTextures(), p = usePalette(), time = useRef({ value: 0 });
  useMotion(true, (dt) => { time.current.value += dt; });
  const patch = useMemo(() => (s: WebGLProgramParametersWithUniforms) => {
    softLeaf(s);
    s.uniforms.uTime = time.current; s.uniforms.uSway = { value: sway };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uSway;").replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 root = instanceMatrix[3].xz;
        float gust = sin(root.x * .11 + root.y * .07 - uTime * 1.1) * .6 + sin(root.x * .9 + root.y * 1.3 + uTime * 2.6) * .3 + .25;
        transformed.xz += vec2(1., .45) * (gust * uSway * position.y * position.y);
      #endif`);
  }, [sway]);
  return <meshLambertMaterial vertexColors color={p.night ? DUSK_LEAF : DAY_LEAF} map={leaves} alphaTest={0.35} side={DoubleSide} onBeforeCompile={patch} customProgramCacheKey={() => "land-grass"} />;
}
