"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { ChevronRight } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackSide, CanvasTexture, Fog, Object3D, SRGBColorSpace, type DirectionalLight } from "three";
import { cn } from "@/lib/cn";
import { pct } from "@/lib/format";
import { STOPS, STOP_INFO, type Stop } from "@/lib/places";
import { leafStream } from "@/lib/stream";
import { statusMark } from "@/components/ui";
import { useTokens } from "@/lib/tokens";
import { setCursor } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { placeLots } from "@/scenes/warehouse/layout";
import SceneCanvas, { refreshShadows, type View } from "@/scenes/shared/scene-canvas";
import { useMedia, useReducedMotion } from "@/store/prefs";
import { Factory } from "./factory";
import { Farms } from "./farms";
import { Raised } from "./land-tile";
import { SITE, VALLEY, VALLEY_TALL, diveView } from "./layout";
import { Markets } from "./markets";
import { usePalette } from "./palette";
import { Plant } from "./plant";
import { Terrain, useGroundMaterial } from "./terrain";
import type { StopProps, ValleyData, ValleyProps } from "./types";
import { Warehouse } from "./warehouse";

/** Kept as they are while only the pointer moves. */
const MODEL: Record<Stop, React.ComponentType<StopProps>> = { farms: memo(Farms), plant: memo(Plant), warehouse: memo(Warehouse), factory: memo(Factory), markets: memo(Markets) };
/** Seconds the camera takes between the valley and a site. The interior dissolves in over the second half of it (`stop-open` in globals.css). */
const FLY = 1.5;
/** One shadow map covers the whole valley, so moving about never redraws it. */
const SUN_AT = [12, 0, 0] as const;
const LABEL_Y: Record<Stop, number> = { farms: 13, plant: 14, warehouse: 13, factory: 19, markets: 12 };

/** Sun, sky and haze. */
function Daylight({ focus, reach }: { focus: readonly [number, number, number]; reach: number }) {
  const p = usePalette();
  const scene = useThree((s) => s.scene), invalidate = useThree((s) => s.invalidate);
  const sky = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 4; c.height = 256;
    const g = c.getContext("2d")!, l = g.createLinearGradient(0, 0, 0, 256);
    l.addColorStop(0, p.sky); l.addColorStop(0.36, p.sky); l.addColorStop(0.5, p.horizon); l.addColorStop(1, p.horizon);
    g.fillStyle = l; g.fillRect(0, 0, 4, 256);
    const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; return x;
  }, [p]);
  useEffect(() => () => sky.dispose(), [sky]);
  useEffect(() => { scene.fog = new Fog(p.horizon, 260, 780); scene.background = null; invalidate(); return () => { scene.fog = null; }; }, [scene, p, invalidate]);
  const [x, , z] = focus;
  // The target must be in the scene, or its position is never applied.
  const target = useMemo(() => new Object3D(), []);
  const sun = useRef<DirectionalLight>(null);
  // Re-aim the one shadow map instead of making a new light, then draw it once.
  useEffect(() => {
    const c = sun.current?.shadow.camera;
    if (!c) return;
    c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = reach * 4;
    c.updateProjectionMatrix();
    refreshShadows();
  }, [x, z, reach]);
  return <>
    <mesh raycast={() => null} renderOrder={-10}><sphereGeometry args={[1100, 24, 16]} /><meshBasicMaterial map={sky} side={BackSide} fog={false} depthWrite={false} toneMapped={false} /></mesh>
    <hemisphereLight args={[p.skyFill, p.groundFill, p.fillPower]} />
    <primitive object={target} position={[x, 0, z]} />
    <directionalLight ref={sun} target={target} position={[x - reach * 0.75, reach * 1.25, z + reach * 0.7]} intensity={p.sunPower} color={p.sun} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={reach > 60 ? 0.35 : 0.06} />
    <Environment key={String(p.night)} resolution={64} frames={1} environmentIntensity={p.night ? 0.35 : 0.45}>
      <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color={p.skyFill} />
      <Lightformer intensity={1.4} position={[-6, 2, 4]} rotation-y={Math.PI / 3} scale={[8, 3, 1]} color={p.sun} />
    </Environment>
  </>;
}
function headline(s: Stop, data: ValleyData): string | null {
  if (s === "markets") { const m = data.sites.filter((x) => x.kind === "market" && !x.summaryOnly); return m.length ? `${m.length} regions` : null; }
  const loss = leafStream(data.stages)?.[s].loss;
  return loss == null ? null : `${pct(loss)} lost here`;
}
const KIND: Record<Stop, string> = { farms: "cluster", plant: "plant", warehouse: "warehouse", factory: "factory", markets: "market" };
const RANK = { bad: 3, warn: 2, good: 1, neutral: 0 } as const;
/** The worst state of anything at the stop. */
function statusOf(stop: Stop, data: ValleyData) {
  if (stop === "warehouse" && data.lots) return data.lots.some((l) => l.status === "bad") ? "bad" as const : "good" as const;
  return data.sites.filter((x) => x.kind === KIND[stop] && !x.summaryOnly).map((x) => x.status).sort((a, b) => RANK[b] - RANK[a])[0] ?? "neutral";
}
/** Names a stop and opens it. On touch screens this is what to tap, so it carries an arrow. */
function SiteLabel({ stop, data, up, onGo, onPoint }: { stop: Stop; data: ValleyData; up: boolean; onGo: (s: Stop) => void; onPoint: (s: Stop, on: boolean) => void }) {
  const t = useTokens(), still = useReducedMotion(), own = statusOf(stop, data);
  const line = headline(stop, data), word = own === "bad" ? "needs attention" : own === "warn" ? "at risk" : own === "good" ? "on plan" : "";
  return <Label position={[0, LABEL_Y[stop], 0]} interactive priority={5} className={up && still ? "ring-2 ring-accent" : undefined}>
    <button type="button" tabIndex={-1} aria-label={[STOP_INFO[stop].short, line, word].filter(Boolean).join(", ")} onClick={() => onGo(stop)}
      onPointerMove={(e) => e.stopPropagation()} onPointerEnter={(e) => { if (e.pointerType !== "touch") onPoint(stop, true); }} onPointerLeave={() => onPoint(stop, false)}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) onPoint(stop, true); }} onBlur={() => onPoint(stop, false)}
      /* The label rises with its stop, so its reach grows down to where the pointer found it, or it would slip away and flicker. */
      className={cn("relative -mx-2.5 -my-1.5 block cursor-pointer px-2.5 py-1.5 text-left", up && "after:absolute after:inset-x-0 after:top-full after:h-10")}><span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold"><span className="size-2 rounded-full" style={{ background: t[statusMark(own)] }} aria-hidden />{STOP_INFO[stop].short}<ChevronRight className="-mr-1 size-3.5 text-ink-3" aria-hidden /></span>
      {(own === "bad" || own === "warn") && <span className="block whitespace-nowrap text-ink-2">{word}</span>}</button>
  </Label>;
}

/**
 * Mounts the valley one part per tick, nearest need first, so no single step freezes the page. Shaders are then
 * compiled in the background by the browser.
 */
function useParts(first: Stop | null) {
  const [order] = useState(() => [...STOPS].sort((a, b) => Number(b === first) - Number(a === first)));
  const [n, setN] = useState(first ? 1 : 0);
  useEffect(() => { if (n >= order.length) return; const t = setTimeout(() => setN(n + 1), 40); return () => clearTimeout(t); }, [n, order.length]);
  return { shown: order.slice(0, n), done: n >= order.length };
}
function Settle({ when, onReady }: { when: boolean; onReady?: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => { if (when) void gl.compileAsync(scene, camera).then(() => { refreshShadows(); invalidate(); onReady?.(); }); else refreshShadows(); }, [when, gl, scene, camera, invalidate, onReady]);
  return null;
}

/** Pointing has to lapse for this long before a stop settles back, so a brief gap between its land and its label does not count. */
const LINGER = 160;
/** The stop pointed at, by its land or by its label. The two are kept apart because the canvas hears nothing while the pointer is on a label. */
function usePointed() {
  const [over, setOver] = useState<Stop | null>(null), on = useRef<Record<"land" | "label", Stop | null>>({ land: null, label: null }), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const point = useCallback((by: "land" | "label", s: Stop, yes: boolean) => {
    const o = on.current;
    if (yes) o[by] = s; else if (o[by] === s) o[by] = null;
    const now = o.label ?? o.land;
    clearTimeout(timer.current);
    if (now) setOver(now); else timer.current = window.setTimeout(() => setOver(null), LINGER);
  }, []);
  const clear = useCallback(() => { clearTimeout(timer.current); on.current = { land: null, label: null }; setOver(null); }, []);
  return { over, point, clear };
}

export default function ValleyScene({ at, item, onGo, onItem, trace, data, pad, paused, onReady }: ValleyProps) {
  const { over, point, clear } = usePointed();
  const onLabel = useCallback((s: Stop, on: boolean) => point("label", s, on), [point]);
  const enter = (s: Stop) => { setCursor(false); clear(); onGo(s); };
  const ground = useGroundMaterial();
  useEffect(() => () => setCursor(false), []);
  const stop = at === "valley" ? null : at;
  const parts = useParts(stop);
  const tall = useMedia("(width < 768px) and (orientation: portrait)");
  // A chosen lot is brought closer. Everything else is clear from the stop's own view.
  const lot = useMemo(() => (stop === "warehouse" && item && data.lots ? placeLots(data.lots).get(item)?.centre : undefined), [stop, item, data.lots]);
  const view = useMemo<View>(() => {
    if (!lot) return stop ? diveView(stop) : tall ? VALLEY_TALL : VALLEY;
    const x = SITE.warehouse.x + lot[0], z = SITE.warehouse.z + lot[2];
    return { position: [x + 6, lot[1] + 12, z + 15], target: [x, lot[1], z] };
  }, [lot, stop, tall]);
  return <SceneCanvas paused={paused} view={view} extent={120} fov={34} near={0.8} fitAspect={stop ? 1.25 : tall ? 0.75 : 2.05} pad={pad} flight={FLY} start={[14, 190, 330]}
    limits={{ min: stop ? 6 : 60, max: stop ? 95 : 260, maxPolar: 1.35 }} onMiss={() => { if (item) onItem(null); }}
    light={<Daylight focus={SUN_AT} reach={135} />}>
    <Terrain trail={!!trace} ground={ground} />
    {parts.shown.map((s) => {
      const Model = MODEL[s], { x, z, hw, hd } = SITE[s], open = stop === s;
      return <group key={s} position={[x, 0, z]}>
        <Raised stop={s} up={!stop && over === s} ground={ground}>
          {/* The interior is the explorer's job. Opening this building too would stall the camera on its way in. */}
          <Model active={false} item={null} onItem={onItem} trace={trace} data={data} />
          {!stop && <SiteLabel stop={s} data={data} up={over === s} onGo={enter} onPoint={onLabel} />}
        </Raised>
        {/* Until you are at a stop, the whole site is one target. It stays put when the site rises, so the pointer never loses it. */}
        {!open && <mesh position-y={5} visible={false} onClick={(e) => { e.stopPropagation(); enter(s); }} onPointerOver={(e) => { e.stopPropagation(); setCursor(true); if (e.pointerType !== "touch") point("land", s, true); }} onPointerOut={() => { setCursor(false); point("land", s, false); }}><boxGeometry args={[hw * 2, 10, hd * 2]} /><meshBasicMaterial /></mesh>}
      </group>;
    })}
    <Settle when={parts.done} onReady={onReady} />
  </SceneCanvas>;
}
