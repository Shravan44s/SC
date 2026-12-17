"use client";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, CylinderGeometry, DoubleSide, MathUtils, Mesh, RepeatWrapping, SRGBColorSpace, type Group } from "three";
import { useTokens } from "@/lib/tokens";
import { Label } from "@/scenes/shared/label";
import { setCursor } from "@/scenes/shared/kit";
import { useReducedMotion } from "@/store/prefs";
import { damp } from "../kit";

// Long axis is local X, mouth end at +X. 2.5 long, so HERO_IN_PACK shrinks it to a pack stick.
const R = 0.115, CORE = 0.105, ROD = 1.7, FILTER = 0.8, TIP = 1.05, TOTAL = ROD + FILTER;
const ROD_X = -TOTAL / 2 + ROD / 2, FILTER_X = TOTAL / 2 - FILTER / 2, TIP_X = TOTAL / 2 - TIP / 2;

/** Half a tube along X; `top` picks the side of the lengthwise split. */
const half = (r: number, len: number, top: boolean) => new CylinderGeometry(r, r, len, 40, 1, true, top ? Math.PI : 0, Math.PI).rotateZ(-Math.PI / 2);

/** Cut tobacco seen through the paper: short strands of browns, drawn once. */
function useTobacco() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#6b4220"; g.fillRect(0, 0, 256, 64);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) { g.strokeStyle = `hsl(${26 + rnd() * 12},${45 + rnd() * 20}%,${16 + rnd() * 30}%)`; g.lineWidth = 0.6 + rnd() * 1.4; const x = rnd() * 256, y = rnd() * 64, a = rnd() * Math.PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 4); g.stroke(); }
    const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; x.wrapS = x.wrapT = RepeatWrapping; x.repeat.set(2, 1);
    return x;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function Part({ title, at }: { title: string; at: [number, number, number] }) {
  return <Label position={at} priority={2}><p className="font-semibold">{title}</p></Label>;
}

/**
 * The cigarette drawn from the pack. Closed it turns slowly on the podium; open, the paper and tipping split
 * lengthwise, the rod and filter slide apart and each part is labelled. Click to close or open again.
 */
export function Cigarette({ open, interactive, onToggle }: { open: boolean; interactive: boolean; onToggle: () => void; /** From the data: the blend in the rod. */ blend: string }) {
  const t = useTokens(), still = useReducedMotion(), tobacco = useTobacco();
  const geo = useMemo(() => ({ paperTop: half(R, ROD, true), paperBottom: half(R, ROD, false), tipTop: half(R + 0.007, TIP, true), tipBottom: half(R + 0.007, TIP, false) }), []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const root = useRef<Group>(null), rig = useRef<Group>(null), paperTop = useRef<Group>(null), paperBottom = useRef<Group>(null), tipTop = useRef<Group>(null), tipBottom = useRef<Group>(null), rod = useRef<Group>(null), filter = useRef<Group>(null);
  const v = useRef(0), [labels, setLabels] = useState(false), [over, setOver] = useState(false);
  useEffect(() => () => setCursor(false), []);
  useFrame((_, dt) => {
    v.current += ((open ? 1 : 0) - v.current) * (still ? 1 : damp(0.05, dt));
    const e = MathUtils.smoothstep(v.current, 0, 1);
    if (labels !== v.current > 0.6) setLabels(v.current > 0.6);
    if (root.current) { root.current.scale.setScalar(MathUtils.lerp(1, 1.2, e)); root.current.position.y = 0.2 * e; }
    const r = rig.current;
    if (r) {
      // Turntable while closed on the podium; open, it eases to a slight three-quarter view so the labels read.
      if (!open && interactive && !still && !over) r.rotation.y += dt * 0.5;
      const goal = open ? Math.round((r.rotation.y + 0.25) / (Math.PI * 2)) * Math.PI * 2 - 0.25 : interactive ? r.rotation.y : Math.round(r.rotation.y / (Math.PI * 2)) * Math.PI * 2;
      const k = still ? 1 : damp(0.05, dt);
      r.rotation.y += (goal - r.rotation.y) * k;
      r.rotation.x += ((open ? 0.12 : 0) - r.rotation.x) * k;
      r.rotation.z += ((open ? -0.1 : 0) - r.rotation.z) * k;
    }
    if (paperTop.current) { paperTop.current.position.y = e * 0.44; paperTop.current.rotation.x = e * 0.85; }
    if (paperBottom.current) { paperBottom.current.position.y = -e * 0.36; paperBottom.current.rotation.x = -e * 0.65; }
    if (tipTop.current) { tipTop.current.position.set(e * 0.22, e * 0.64, 0); tipTop.current.rotation.x = e * 0.7; }
    if (tipBottom.current) { tipBottom.current.position.set(e * 0.22, -e * 0.52, 0); tipBottom.current.rotation.x = -e * 0.55; }
    if (rod.current) rod.current.position.x = -e * 0.22;
    if (filter.current) filter.current.position.x = e * 0.42;
  });
  const paper = t.dark ? "#e9e6df" : "#fbfaf6";
  const hit = interactive ? {
    // Given in both cases: a mesh whose raycast prop goes away makes every click in the scene throw.
    raycast: Mesh.prototype.raycast,
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onToggle(); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setOver(true); setCursor(true); },
    onPointerOut: () => { setOver(false); setCursor(false); },
  } : { raycast: () => null };
  return <group ref={root}><group ref={rig}>
    {/* Generous invisible target, so the thin stick is easy to click. */}
    <mesh {...hit}><boxGeometry args={[TOTAL + 0.4, 1.1, 0.9]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
    <group ref={paperTop}>
      <mesh geometry={geo.paperTop} position={[ROD_X, 0, 0]} castShadow raycast={() => null}><meshStandardMaterial color={paper} roughness={0.55} side={DoubleSide} /></mesh>
      {labels && <Part title="Cigarette paper" at={[ROD_X - 0.15, 0.4, 0]} />}
    </group>
    <group ref={paperBottom}><mesh geometry={geo.paperBottom} position={[ROD_X, 0, 0]} castShadow raycast={() => null}><meshStandardMaterial color={paper} roughness={0.55} side={DoubleSide} /></mesh></group>
    <group ref={tipTop}>
      <mesh geometry={geo.tipTop} position={[TIP_X, 0, 0]} castShadow raycast={() => null}><meshStandardMaterial color="#c08a4e" roughness={0.7} side={DoubleSide} /></mesh>
      {labels && <Part title="Tipping paper" at={[TIP_X + 0.1, 0.4, 0]} />}
    </group>
    <group ref={tipBottom}><mesh geometry={geo.tipBottom} position={[TIP_X, 0, 0]} castShadow raycast={() => null}><meshStandardMaterial color="#c08a4e" roughness={0.7} side={DoubleSide} /></mesh></group>
    <group ref={rod}>
      <mesh position={[ROD_X, 0, 0]} rotation-z={-Math.PI / 2} castShadow raycast={() => null}><cylinderGeometry args={[CORE, CORE, ROD, 28]} /><meshStandardMaterial map={tobacco} roughness={0.95} /></mesh>
      <mesh position={[-TOTAL / 2 + 0.001, 0, 0]} rotation-y={-Math.PI / 2} raycast={() => null}><circleGeometry args={[CORE, 28]} /><meshStandardMaterial map={tobacco} roughness={1} /></mesh>
      {labels && <Part title="Tobacco rod" at={[ROD_X - ROD / 2 - 0.34, 0, 0]} />}
    </group>
    <group ref={filter}>
      <mesh position={[FILTER_X, 0, 0]} rotation-z={-Math.PI / 2} castShadow raycast={() => null}><cylinderGeometry args={[CORE, CORE, FILTER, 28]} /><meshStandardMaterial color="#efe7d6" roughness={0.85} /></mesh>
      {labels && <Part title="Filter" at={[FILTER_X + 0.1, -0.36, 0]} />}
    </group>
  </group></group>;
}
