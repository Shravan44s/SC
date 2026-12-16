"use client";
import * as am5 from "@amcharts/amcharts5";
import worldLow from "@amcharts/amcharts5-geodata/worldLow";
import * as am5map from "@amcharts/amcharts5/map";
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button, StatusPill } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { NetworkSite, NetworkView, Status } from "@/lib/contracts";
import { useTokens, type Tokens } from "@/lib/tokens";
import { useReducedMotion } from "@/store/prefs";
import { FLOW, arcsOf, mix, nearest, onSphere, region, type Arc, type LngLat, type Sphere } from "./globe-math";

export interface GlobeProps { network: NetworkView; /** Called when the dive into Brazil has nearly finished. */ onEnter: () => void; pad: { right: number; bottom: number; top: number }; flat: boolean; /** Set true to play the dive from outside, for example from a panel button. */ dive?: boolean }

if (process.env.NEXT_PUBLIC_AMCHARTS_LICENSE) am5.addLicense(process.env.NEXT_PUBLIC_AMCHARTS_LICENSE);
if (process.env.NEXT_PUBLIC_AMCHARTS_MAPS_LICENSE) am5.addLicense(process.env.NEXT_PUBLIC_AMCHARTS_MAPS_LICENSE);

/** Brazil sits a little left of centre and tilted toward the viewer, so the south, where the leaf grows, is in full view. */
const HOME = { rotX: 52, rotY: 17, zoom: 1.06 }, HEART: LngLat = { lng: -51, lat: -18 }, LABEL: LngLat = { lng: -55, lat: -9 };
/** The first turn starts this far west of home, so the globe arrives at Brazil rather than spinning past it. */
const FLAT_ZOOM = 2.3, INTRO_DEG = 40, INTRO_MS = 2800, SETTLE_MS = 1800, RETURN_MS = 9000, APPROACH_MS = 900, PLUNGE_MS = 850, GLIDE_MS = 1500;
const RANK: Record<Status, number> = { bad: 3, warn: 2, good: 1, neutral: 0 };
const worst = (s: { status: Status }[]): Status => s.reduce<Status>((w, x) => (RANK[x.status] > RANK[w] ? x.status : w), "neutral");
const mark = (t: Tokens, s: Status) => t[s === "good" ? "good-mark" : s === "warn" ? "warn-mark" : s === "bad" ? "bad-mark" : "line-strong"];
const pill = (s: Arc["flow"]["status"]): Status => (s === "on_plan" ? "good" : s === "at_risk" ? "warn" : "bad");
const amount = (f: Arc["flow"]) => (f.unit === "MT" ? `${f.volume.toFixed(0)} MT of leaf` : `${f.volume.toFixed(1)} M sticks`);
const STATUS_WORD: Record<Status, string> = { good: "on plan", warn: "at risk", bad: "needs attention", neutral: "no data" };

/** What the component can ask of the running map. */
interface Control { hold: () => void; release: () => void; dive: (done: () => void) => void; paint: () => void; restyle: (t: Tokens) => void; frame: (pad: GlobeProps["pad"], phone: boolean) => void }
/** A place on the map. Farms, threshing and the warehouse are a few kilometres apart, too close to tell apart from orbit, so they share one. */
interface Spot { id: string; name: string; at: LngLat; side: "left" | "right"; rows: { label: string; site: NetworkSite }[]; status: Status }
type Hover = { kind: "brazil" } | { kind: "flow"; arc: Arc } | { kind: "spot"; spot: Spot };

const STOP = { cluster: "Farms", plant: "Threshing", warehouse: "Warehouse", factory: "Factory", market: "Market" } as const;
function spotsOf(sites: NetworkSite[]): Spot[] {
  const of = (k: NetworkSite["kind"]) => sites.filter((s) => s.kind === k);
  const hub = [...of("cluster"), ...of("plant"), ...of("warehouse")], anchor = of("plant")[0] ?? hub[0];
  const spot = (id: string, name: string, at: LngLat, side: Spot["side"], rows: Spot["rows"]): Spot => ({ id, name, at, side, rows, status: worst(rows.map((r) => r.site)) });
  return [
    ...(anchor ? [spot("hub", "Santa Cruz", anchor, "left", hub.map((s) => ({ label: s.kind === "cluster" ? s.name.split(",")[0]! : STOP[s.kind], site: s })))] : []),
    ...of("factory").map((s) => spot(s.id, s.name.split(",")[0]!, s, "left", [{ label: STOP.factory, site: s }])),
    ...of("market").map((s) => spot(s.id, `${s.name.replace(/^Brazil /, "")} market`, s, "right", [{ label: STOP.market, site: s }])),
  ];
}

function colours(t: Tokens) {
  const blue = mix(t.accent, t["series-2"], t.dark ? 0.25 : 0.55);
  // Other countries fade toward the sea, so Brazil is the one shape that reads at a glance.
  const land = t.dark ? mix(t.land, "#ffffff", 0.06) : mix(t.surface, t.ocean, 0.12);
  return {
    land, edge: t.dark ? mix(t["land-edge"], t.land, 0.4) : mix(t.surface, t["land-edge"], 0.3), grid: t.dark ? t["land-edge"] : t.surface,
    sea: mix(t.ocean, blue, t.dark ? 0.16 : 0.24), lit: t.dark ? mix(t.ocean, blue, 0.4) : mix(t.surface, blue, 0.16), deep: t.dark ? mix(t.ocean, "#000000", 0.3) : mix(t.ocean, blue, 0.55), air: blue,
    brazil: mix(t["series-2"], t.dark ? t.land : t.surface, t.dark ? 0.1 : 0.06),
  };
}

export default function Globe({ network, onEnter, pad, flat, dive }: GlobeProps) {
  const t = useTokens(), still = useReducedMotion();
  const c = useMemo(() => colours(t), [t]);
  const brazil = useMemo(() => region(network, "Brazil"), [network]);
  const sites = useMemo(() => network.sites.filter((s) => s.country === "Brazil"), [network]);
  const arcs = useMemo(() => arcsOf({ ...network, sites }), [network, sites]);
  const spots = useMemo(() => spotsOf(sites), [sites]);
  const box = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null), ball = useRef<HTMLDivElement>(null), shade = useRef<HTMLDivElement>(null), lines = useRef<SVGSVGElement>(null), card = useRef<HTMLDivElement>(null), name = useRef<HTMLDivElement>(null);
  const pins = useRef<Record<string, HTMLDivElement | null>>({});
  const control = useRef<Control | null>(null);
  const [ready, setReady] = useState(false), [flying, setFlying] = useState(false), [hover, setHover] = useState<Hover | null>(null);
  const live = useRef({ still, arcs, spots, t, pad });
  useEffect(() => { live.current = { still, arcs, spots, t, pad }; });

  const place = useCallback((x: number, y: number) => {
    const el = card.current, host = box.current;
    if (!el || !host) return;
    const w = el.offsetWidth || 260, h = el.offsetHeight || 160, right = host.clientWidth - live.current.pad.right - 12;
    const left = x + 22 + w > right ? x - 22 - w : x + 22;
    el.style.transform = `translate(${Math.round(Math.max(12, left))}px, ${Math.round(Math.min(Math.max(live.current.pad.top + 12, y - h / 2), host.clientHeight - h - 12))}px)`;
  }, []);
  const enter = useCallback(() => {
    if (live.current.still || !control.current) return onEnter();
    setHover(null); setFlying(true);
    control.current.dive(onEnter);
  }, [onEnter]);
  useEffect(() => { if (dive) enter(); }, [dive, enter]);
  const act = useRef({ enter, place });
  useEffect(() => { act.current = { enter, place }; });

  useEffect(() => {
    const host = map.current;
    if (!host) return;
    const root = am5.Root.new(host);
    root.setThemes([]);
    const quiet = live.current.still || flat;
    const chart = root.container.children.push(am5map.MapChart.new(root, {
      panX: flat ? "translateX" : "rotateX", panY: flat ? "translateY" : "rotateY", wheelX: "none", wheelY: "none", pinchZoom: true, doubleClickZoom: false, minZoomLevel: 1, maxZoomLevel: 40,
      projection: flat ? am5map.geoNaturalEarth1() : am5map.geoOrthographic(), rotationX: flat ? -12 : HOME.rotX + (quiet ? 0 : INTRO_DEG), rotationY: flat ? 0 : HOME.rotY, animationEasing: am5.ease.inOut(am5.ease.cubic),
      // The flat map opens on South America: at world scale Brazil's sites sit on top of each other.
      ...(flat && { homeGeoPoint: { longitude: -54, latitude: -17 }, homeZoomLevel: FLAT_ZOOM }),
    }));
    const sea = chart.series.push(am5map.MapPolygonSeries.new(root, {}));
    sea.mapPolygons.template.setAll({ fillOpacity: flat ? 1 : 0, strokeOpacity: 0, forceInactive: true });
    sea.data.push({ geometry: am5map.getGeoRectangle(90, 180, -90, -180) });
    const grid = chart.series.push(am5map.GraticuleSeries.new(root, { step: 15 }));
    const land = chart.series.push(am5map.MapPolygonSeries.new(root, { geoJSON: worldLow, exclude: ["AQ"] }));
    land.mapPolygons.template.setAll({ strokeWidth: 0.5, forceInactive: true });
    const country = (code: string) => land.getDataItemById(code)?.get("mapPolygon") as am5map.MapPolygon | undefined;

    let flights = 0, moving: { stop: () => void }[] = [], back: ReturnType<typeof setTimeout> | undefined, shown = false, over = false;
    const stop = () => { moving.forEach((a) => a.stop()); moving = []; };
    /** Glides back to Brazil and stays there: a globe that never stops turning is hard to read. */
    const settle = (ms: number) => {
      if (flights || over) return;
      if (flat) return chart.goHome(live.current.still ? 0 : ms);
      const d = live.current.still ? 0 : ms, e = am5.ease.out(am5.ease.cubic), x = nearest(chart.get("rotationX", 0), HOME.rotX);
      stop();
      // Zooming through the centre point also undoes any drift a wheel zoom left behind.
      chart.set("animationEasing", e);
      const z = chart.zoomToGeoPoint({ longitude: -HOME.rotX, latitude: -HOME.rotY }, HOME.zoom, true, d, x, HOME.rotY);
      moving = [chart.animate({ key: "rotationX", to: x, duration: d, easing: e }), chart.animate({ key: "rotationY", to: HOME.rotY, duration: d, easing: e }), ...(z ? [z] : [])];
    };
    const hold = () => { stop(); clearTimeout(back); };
    const release = () => { clearTimeout(back); back = setTimeout(() => settle(SETTLE_MS), RETURN_MS); };
    /** Moving point that everything drawn over the map follows. */
    const sphere = (): Sphere => {
      const p = chart.get("projection") as unknown as { scale: () => number; translate: () => [number, number] }, [x, y] = p.translate();
      return { cx: x + chart.get("paddingLeft", 0) as number, cy: y + (chart.get("paddingTop", 0) as number), r: p.scale(), rotX: chart.get("rotationX", 0), rotY: chart.get("rotationY", 0) };
    };
    const at = (s: Sphere, p: LngLat, lift = 0) => {
      if (!flat) return onSphere(s, p, lift);
      const q = chart.convert({ longitude: p.lng, latitude: p.lat });
      return { x: q.x + (chart.get("paddingLeft", 0) as number), y: q.y + (chart.get("paddingTop", 0) as number) - lift * s.r, depth: 1 };
    };
    const show = (el: HTMLElement, p: { x: number; y: number; depth: number }) => {
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      el.style.opacity = String(Math.max(0, Math.min(1, (p.depth - 0.12) * 6)));
      el.style.visibility = p.depth > 0.12 ? "visible" : "hidden";
    };
    const paint = () => {
      const s = sphere();
      if (!(s.r > 1)) return;
      for (const el of [ball.current, shade.current]) if (el) el.style.transform = `translate(${s.cx}px, ${s.cy}px) scale(${s.r / 200})`;
      for (const g of lines.current?.querySelectorAll<SVGGElement>("[data-arc]") ?? []) {
        const arc = live.current.arcs[Number(g.dataset.arc)];
        if (!arc) continue;
        const pts = arc.points.map((p) => at(s, p.at, p.lift)), a = pts[0]!, b = pts[pts.length - 1]!;
        const seen = a.depth > 0.05 && b.depth > 0.05 && Math.hypot(a.x - b.x, a.y - b.y) > 7;
        g.style.display = seen ? "" : "none";
        if (!seen) continue;
        // Short hops barely rise from above, so they also bow sideways.
        const bx = (b.y - a.y) * 0.13, by = (a.x - b.x) * 0.13, side = bx > 0 ? 1 : -1;
        pts.forEach((p, i) => { const k = Math.sin((Math.PI * i) / (pts.length - 1)) * side; p.x += bx * k; p.y += by * k; });
        const d = `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`;
        for (const path of g.querySelectorAll("path")) path.setAttribute("d", d);
      }
      // Labels on one side are pushed apart so neighbours, such as the two southern markets, never overlap.
      const placed = live.current.spots.flatMap((sp) => { const el = pins.current[sp.id]; return el ? [{ sp, el, p: at(s, sp.at) }] : []; });
      for (const side of ["left", "right"] as const) {
        let last = -Infinity;
        for (const { sp, el, p } of placed.filter((x) => x.sp.side === side).sort((m, n) => m.p.y - n.p.y)) {
          show(el, p);
          const gap = sp.rows.length > 1 ? 44 : 30, y = Math.max(p.y, last + gap), tag = el.querySelector<HTMLElement>("[data-tag]");
          if (tag) tag.style.marginTop = `${(y - p.y).toFixed(1)}px`;
          if (p.depth > 0.12) last = y;
        }
      }
      if (name.current) show(name.current, at(s, LABEL));
      if (!shown) { shown = true; setReady(true); }
    };
    root.events.on("frameended", paint);

    const restyle = (k: Tokens) => {
      const q = colours(k);
      sea.mapPolygons.template.set("fill", am5.color(q.sea));
      grid.mapLines.template.setAll({ stroke: am5.color(q.grid), strokeOpacity: k.dark ? 0.12 : 0.4, strokeWidth: 0.5 });
      land.mapPolygons.template.setAll({ fill: am5.color(q.land), stroke: am5.color(q.edge) });
      country("BR")?.setAll({ fill: am5.color(q.brazil), stroke: am5.color(k.dark ? mix(q.brazil, "#ffffff", 0.5) : "#ffffff"), strokeWidth: 1.6 });
    };
    restyle(live.current.t);
    land.events.once("datavalidated", () => {
      restyle(live.current.t);
      const shape = country("BR");
      if (!shape) return;
      shape.setAll({ forceInactive: false, interactive: true, cursorOverStyle: "pointer" });
      shape.states.create("hover", { fill: am5.color(mix(colours(live.current.t).brazil, "#ffffff", live.current.t.dark ? 0.12 : 0.1)) });
      shape.events.on("click", () => act.current.enter());
      shape.events.on("pointerover", () => { if (flights) return; over = true; hold(); setHover({ kind: "brazil" }); });
      shape.events.on("pointerout", () => { over = false; release(); setHover(null); });
    });

    const frame: Control["frame"] = (p, phone) => {
      const gap = phone ? 16 : 34;
      chart.setAll({ paddingTop: p.top + (flat ? 20 : gap * 0.8), paddingRight: p.right + gap, paddingBottom: p.bottom + (phone ? 150 : gap * 0.9), paddingLeft: gap });
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const dive = (done: () => void) => {
      if (flights) return;
      flights = 1; hold();
      // Less to reproject per frame while the camera moves.
      grid.hide(0);
      const point = { longitude: HEART.lng, latitude: HEART.lat }, x = flat ? undefined : nearest(chart.get("rotationX", 0), -HEART.lng), y = flat ? undefined : -HEART.lat;
      const near = flat ? chart.get("zoomLevel", 1) < FLAT_ZOOM * 1.4 : Math.abs(chart.get("rotationX", 0) - (x ?? 0)) < 25 && Math.abs(chart.get("rotationY", 0) - (y ?? 0)) < 25 && chart.get("zoomLevel", 1) < 2;
      if (near) {
        // Already facing Brazil: one unbroken glide in reads better than a stop halfway.
        chart.set("animationEasing", am5.ease.cubic);
        chart.zoomToGeoPoint(point, flat ? 14 : 6.5, true, GLIDE_MS, x, y);
        timers.push(setTimeout(done, GLIDE_MS - 140));
        return;
      }
      chart.set("animationEasing", am5.ease.inOut(am5.ease.cubic));
      chart.zoomToGeoPoint(point, flat ? 2.4 : 1.7, true, APPROACH_MS, x, y);
      timers.push(setTimeout(() => {
        chart.set("animationEasing", am5.ease.cubic);
        chart.zoomToGeoPoint(point, flat ? 14 : 6.5, true, PLUNGE_MS, x, y);
      }, APPROACH_MS + 30), setTimeout(done, APPROACH_MS + PLUNGE_MS - 120));
    };
    control.current = { hold, release, dive, paint, restyle, frame };
    frame(live.current.pad, host.clientWidth < 768);

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (flights) return;
      hold(); release();
      const z = Math.max(1, Math.min(4, chart.get("zoomLevel", 1) * Math.exp(-e.deltaY * 0.0016)));
      if (!flat) chart.set("zoomLevel", z); else { const b = host.getBoundingClientRect(); chart.zoomToPoint({ x: e.clientX - b.left - (chart.get("paddingLeft", 0) as number), y: e.clientY - b.top - (chart.get("paddingTop", 0) as number) }, z, false, 0); }
    };
    const move = (e: PointerEvent) => { const b = host.getBoundingClientRect(); act.current.place(e.clientX - b.left, e.clientY - b.top); };
    const edge = box.current!;
    host.addEventListener("wheel", wheel, { passive: false }); host.addEventListener("pointerdown", hold); window.addEventListener("pointerup", release); edge.addEventListener("pointermove", move);
    if (quiet) settle(0); else timers.push(setTimeout(() => settle(INTRO_MS), 500));
    return () => {
      hold(); timers.forEach(clearTimeout); control.current = null;
      host.removeEventListener("wheel", wheel); host.removeEventListener("pointerdown", hold); window.removeEventListener("pointerup", release); edge.removeEventListener("pointermove", move);
      root.dispose(); setReady(false);
    };
  }, [flat]);

  useEffect(() => { control.current?.restyle(t); }, [t, flat]);
  useEffect(() => { control.current?.frame(pad, (map.current?.clientWidth ?? 1000) < 768); }, [pad, flat]);
  // A route's moving dash is only mounted on hover, and a still map draws no frames, so it is placed here.
  useEffect(() => { control.current?.paint(); }, [network, flat, hover]);

  const point = (h: Hover | null) => { if (h) control.current?.hold(); else control.current?.release(); setHover(h); };
  const fade = cn("transition-opacity duration-500", ready ? "opacity-100" : "opacity-0");
  // The route under the pointer, or every route through the place under it, is the one that moves.
  const touches = (a: Arc) => hover?.kind === "flow" ? hover.arc === a : hover?.kind === "spot" ? hover.spot.rows.some((r) => r.site.id === a.from.id || r.site.id === a.to.id) : false;
  const focused = hover?.kind === "flow" || hover?.kind === "spot";

  return <div ref={box} className="absolute inset-0 select-none overflow-hidden" style={{ background: t.dark ? `radial-gradient(90% 80% at 38% 44%, ${mix(t.bg, t.accent, 0.13)}, ${t.bg} 70%)` : `radial-gradient(90% 80% at 38% 44%, ${t.surface}, ${mix(t.bg, t.ocean, 0.5)} 78%)` }}>
    {t.dark && !flat && <div aria-hidden className="absolute inset-0 opacity-60" style={STARS} />}
    {!flat && <div aria-hidden className={cn("pointer-events-none absolute inset-0", fade)}><div ref={ball} className="absolute -left-[200px] -top-[200px] size-[400px] rounded-full will-change-transform" style={{
      background: `radial-gradient(circle at 33% 27%, ${c.lit} 0%, ${c.sea} 44%, ${c.deep} 100%)`,
      boxShadow: t.dark ? `0 0 5px 0.5px ${mix(c.air, "#ffffff", 0.4)}aa, 0 0 26px 5px ${c.air}5c, 0 0 90px 22px ${c.air}2b` : `0 0 3px 0.5px #ffffff, 0 0 26px 7px ${mix(c.air, "#ffffff", 0.5)}80, 0 26px 60px 2px ${mix(t.ocean, t.ink, 0.5)}40`,
    }} /></div>}
    <div ref={map} aria-hidden className={cn("absolute inset-0 touch-none", fade)} />
    {!flat && <div aria-hidden className={cn("pointer-events-none absolute inset-0", fade)}><div ref={shade} className="absolute -left-[200px] -top-[200px] size-[400px] rounded-full will-change-transform" style={{
      background: t.dark ? "radial-gradient(circle at 32% 26%, rgb(190 215 255 / 0.2) 0%, transparent 38%), radial-gradient(circle at 34% 28%, transparent 42%, rgb(3 7 16 / 0.34) 82%, rgb(2 5 12 / 0.62) 100%)" : "radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.5) 0%, transparent 40%), radial-gradient(circle at 34% 28%, transparent 48%, rgb(16 58 98 / 0.14) 80%, rgb(12 44 80 / 0.34) 100%)",
      boxShadow: t.dark ? `inset 3px 3px 12px 0 ${mix(t.accent, "#ffffff", 0.4)}70, inset 0 0 3px ${t.accent}aa` : "inset 3px 4px 14px 1px rgb(255 255 255 / 0.85), inset 0 0 2px rgb(255 255 255 / 0.9)",
    }} /></div>}

    <div aria-hidden className={cn("pointer-events-none absolute inset-0 transition-opacity duration-500", (!ready || flying) && "opacity-0")}>
      <div ref={name} className="absolute left-0 top-0 size-0"><span className="absolute -translate-x-1/2 -translate-y-1/2 text-[11px] font-semibold uppercase tracking-[0.32em]" style={{ color: t.dark ? "#ffffffcc" : "#ffffffee", textShadow: `0 1px 2px ${mix(c.brazil, "#000000", 0.45)}` }}>Brazil</span></div>
    </div>

    <svg ref={lines} aria-hidden className={cn("pointer-events-none absolute inset-0 size-full transition-opacity duration-700", (!ready || flying) && "opacity-0")} fill="none" strokeLinecap="round">
      {arcs.map((arc, i) => {
        const f = FLOW[arc.flow.status], col = t[f.token], product = arc.flow.kind === "product", on = touches(arc);
        // Product lanes are drawn heavier than leaf lanes, so the two kinds read apart before any hover.
        const w = product ? 2.8 + arc.flow.weight * 2 : 1.4 + arc.flow.weight * 1.2;
        return <g key={arc.flow.id} data-arc={i} style={{ display: "none", opacity: focused && !on ? 0.3 : 1, transition: "opacity 200ms" }}>
          <path stroke={t.dark ? "#050a14" : "#ffffff"} strokeOpacity={t.dark ? 0.6 : 0.95} strokeWidth={w + (product ? 3.5 : 2.5)} />
          <path stroke={col} strokeWidth={w} strokeDasharray={f.dash || undefined} strokeLinecap={f.dash ? "butt" : "round"} />
          {on && !still && <path className="globe-pulse" stroke={t.dark ? "#ffffff" : mix(col, "#ffffff", 0.55)} strokeWidth={Math.max(1.4, w * 0.6)} pathLength={100} strokeDasharray="6 94" />}
          <path stroke="transparent" strokeWidth={16} style={{ pointerEvents: flying ? "none" : "stroke" }} onPointerEnter={() => point({ kind: "flow", arc })} onPointerLeave={() => point(null)} />
        </g>;
      })}
    </svg>
    <style>{"@keyframes globe-pulse{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}.globe-pulse{animation:globe-pulse 2.4s linear infinite}"}</style>

    <div className={cn("pointer-events-none absolute inset-0 transition-opacity duration-300", (!ready || flying) && "opacity-0")}>
      {spots.map((sp) => <div key={sp.id} ref={(el) => { pins.current[sp.id] = el; }} className="absolute left-0 top-0 size-0" style={{ visibility: "hidden" }}>
        <Marker sp={sp} t={t} lit={hover?.kind === "spot" && hover.spot.id === sp.id} onClick={enter} onOver={(on) => point(on ? { kind: "spot", spot: sp } : null)} />
      </div>)}
    </div>

    <div ref={card} role="status" className={cn("pointer-events-none absolute left-0 top-0 z-10 w-64 transition-opacity duration-150 max-md:hidden", hover && !flying ? "opacity-100" : "opacity-0")}>
      {hover?.kind === "brazil" && brazil && <div className="glass p-4"><p className="font-semibold">Brazil</p><p className="text-sm text-ink-2">{brazil.line}</p><p className="mt-3 text-xs font-medium text-accent">Click to enter</p></div>}
      {hover?.kind === "spot" && <div className="glass p-4"><p className="font-semibold">{hover.spot.name}</p><SiteRows sp={hover.spot} t={t} /><p className="mt-3 text-xs font-medium text-accent">Click to enter Brazil</p></div>}
      {hover?.kind === "flow" && <div className="glass p-4"><p className="text-sm font-semibold">{hover.arc.from.name} to {hover.arc.to.name}</p>
        <p className="mt-1 text-sm text-ink-2">{amount(hover.arc.flow)}. {hover.arc.flow.reason}.</p>
        <StatusPill className="mt-2" status={pill(hover.arc.flow.status)}>{FLOW[hover.arc.flow.status].label}</StatusPill></div>}
    </div>

    <div className={cn("pointer-events-none absolute z-10 transition-opacity duration-300 max-md:inset-x-4 md:left-5", flying && "opacity-0")} style={{ bottom: pad.bottom + 16 }}>
      <div className="glass pointer-events-auto w-[19rem] max-w-full p-4">
        {brazil && <div className="flex items-baseline justify-between gap-3"><p className="font-semibold">Brazil</p><p className="text-right text-xs text-ink-2"><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full" style={{ background: mark(t, brazil.status) }} />{brazil.line}</p></div>}
        <Legend t={t} />
        <Button variant="primary" className="mt-3 w-full" onClick={enter} disabled={flying}>Enter Brazil<ArrowRight className="size-4" aria-hidden /></Button>
      </div>
    </div>

    <section aria-label="Brazil supply network" className="sr-only">
      <h2>Brazil supply network</h2>{brazil && <p>{brazil.line}.</p>}
      <ul>{spots.flatMap((sp) => sp.rows).map(({ label, site }) => <li key={site.id}>{site.name}, {label.toLowerCase()}: {STATUS_WORD[site.status]}.{site.stats.map((x) => ` ${x.label}: ${x.value}.`).join("")}</li>)}</ul>
      <ul>{arcs.map((a) => <li key={a.flow.id}>{a.from.name} to {a.to.name}: {amount(a.flow)}, {FLOW[a.flow.status].label.toLowerCase()}. {a.flow.reason}.</li>)}</ul>
    </section>
  </div>;
}

const STARS: CSSProperties = {
  backgroundImage: ["12% 22%", "64% 14%", "83% 58%", "38% 81%", "8% 66%", "92% 31%", "52% 47%", "27% 9%", "71% 88%"].map((p, i) => `radial-gradient(${i % 3 ? 0.8 : 1.3}px ${i % 3 ? 0.8 : 1.3}px at ${p}, rgb(255 255 255 / ${i % 2 ? 0.5 : 0.85}), transparent)`).join(","), backgroundSize: "310px 290px",
};

/** A place with its status dot and a short tag. The Enter button and the hidden list are the keyboard and reader path, so this one is skipped by Tab. */
function Marker({ sp, t, lit, onClick, onOver }: { sp: Spot; t: Tokens; lit: boolean; onClick: () => void; onOver: (on: boolean) => void }) {
  const left = sp.side === "left", many = sp.rows.length > 1;
  return <>
    <span aria-hidden className={cn("absolute rounded-full border-2 shadow-sm transition-transform", many ? "-left-[7px] -top-[7px] size-3.5" : "-left-[5px] -top-[5px] size-2.5", lit && "scale-125")} style={{ background: mark(t, sp.status), borderColor: t.surface }} />
    <button type="button" data-tag tabIndex={-1} aria-hidden onClick={onClick} onPointerEnter={() => onOver(true)} onPointerLeave={() => onOver(false)}
      className={cn("glass pointer-events-auto absolute top-0 -translate-y-1/2 whitespace-nowrap px-2 py-1 text-left leading-tight max-md:hidden", left ? "right-3" : "left-3", lit && "ring-2 ring-accent")}>
      <span className="block">
        <span className="block text-xs font-semibold">{sp.name}</span>
        {many && <span className="mt-0.5 flex gap-2 text-[10px] text-ink-2">{(["Farms", "Threshing", "Warehouse"] as const).map((k) => { const rows = sp.rows.filter((r) => (k === "Farms" ? r.site.kind === "cluster" : r.label === k)); return rows.length ? <span key={k} className="flex items-center gap-1"><span className="size-1.5 rounded-full" style={{ background: mark(t, worst(rows.map((r) => r.site))) }} />{k}</span> : null; })}</span>}
      </span>
    </button>
  </>;
}

function SiteRows({ sp, t }: { sp: Spot; t: Tokens }) {
  return <ul className="mt-2 grid gap-2 text-sm">{sp.rows.map(({ label, site }) => { const st = site.stats[0]; return <li key={site.id} className="flex items-start gap-2">
    <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: mark(t, site.status) }} />
    <span className="min-w-0 flex-1">{label}{st && <span className="block text-xs text-ink-2">{st.label}</span>}</span>{st && <span className="font-semibold tabular-nums">{st.value}</span>}</li>; })}</ul>;
}

/** What the colours, dashes and widths mean. Each status has its own dash, so it never rests on colour alone. */
function Legend({ t }: { t: Tokens }) {
  return <div className="mt-3 grid gap-2 border-t border-line pt-3 text-xs text-ink-2 max-md:hidden">
    <ul aria-label="Route status" className="flex flex-wrap gap-x-4 gap-y-1">{Object.values(FLOW).map((f) => <li key={f.label} className="flex items-center gap-1.5"><svg width="24" height="6" aria-hidden><path d="M1 3H23" stroke={t[f.token]} strokeWidth="3" strokeDasharray={f.dash || undefined} /></svg>{f.label}</li>)}</ul>
    <ul aria-label="Route kind" className="flex flex-wrap gap-x-4 gap-y-1">
      <li className="flex items-center gap-1.5"><svg width="24" height="8" aria-hidden><path d="M1 4H23" stroke={t["ink-3"]} strokeWidth="1.6" strokeLinecap="round" /></svg>Leaf</li>
      <li className="flex items-center gap-1.5"><svg width="24" height="8" aria-hidden><path d="M2 4H22" stroke={t["ink-3"]} strokeWidth="4.5" strokeLinecap="round" /></svg>Product</li>
      <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full border-2" style={{ background: t["good-mark"], borderColor: t.surface, boxShadow: `0 0 0 1px ${t.line}` }} />Site, by status</li>
    </ul>
  </div>;
}
