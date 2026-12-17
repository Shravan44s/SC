"use client";
import { Canvas } from "@react-three/fiber";
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus, X } from "lucide-react";
import { Suspense, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ACESFilmicToneMapping, Plane, Vector3 } from "three";
import { StatusPill } from "@/components/ui";
import { ExitStop, StopDrawn } from "@/components/world/exit";
import { OPEN_ROLES, ROLE_INFO, can, type Permission, type Role } from "@/lib/access";
import { cn } from "@/lib/cn";
import type { Status } from "@/lib/contracts";
import { newView, resetView, zoomView } from "./camera-controls";
import { ShotCamera, Studio, type Frame, type Shot } from "./kit";
import type { Pad } from "./types";

export interface Level {
  /** Breadcrumb word, e.g. "Line". */
  crumb: string;
  /** One line telling the user what to click next. */
  hint: string;
  /** Camera for this level. */
  shot: Shot;
}
export interface Card { label: string; value: ReactNode }
/** Where the camera starts: further out along the same line and higher, so arriving reads as descending onto the podium. */
const arrival = ({ pos, target }: Shot): [number, number, number] => [target[0] + (pos[0] - target[0]) * 2.2, target[1] + (pos[1] - target[1]) * 2.2 + 4, target[2] + (pos[2] - target[2]) * 2.2];

/**
 * The frame every stop explorer uses: its own canvas with a floor to stand on, a breadcrumb trail of levels,
 * a title with fact cards for the current level, and a hint for what to click. Esc and the breadcrumbs step back;
 * the close button leaves the stop for the valley. A click that hits nothing does nothing, so a near miss never throws you out of a level.
 */
/** Two ways to look at a stop: its stock, or the process inside it. One button moves to the other one. */
export interface Modes { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }

/** Set when the signed-in role may not see this stop's detail. */
export interface Locked { role: Role; permission: Permission; what: string }
const listed = new Intl.ListFormat("en-GB", { type: "disjunction" });
/** Says why the podium has nothing to pick, who can see it, and how to get there. */
function LockedNote({ role, permission, what }: Locked) {
  const switchRole = async () => { await fetch("/api/session", { method: "DELETE" }); location.assign(new URL("/signin", location.origin)); };
  return <div className="glass pointer-events-auto max-w-sm rounded-2xl p-5 text-center">
    <p className="font-semibold text-ink">{ROLE_INFO[role].label} cannot open {what}</p>
    <p className="mt-1 text-sm text-ink-2">Sign in as {listed.format(OPEN_ROLES.filter((r) => can(r, permission)).map((r) => ROLE_INFO[r].label))} to drill in here.</p>
    <button type="button" onClick={switchRole} className="mt-4 min-h-10 rounded-full bg-accent px-5 text-sm font-medium text-accent-ink">Switch role</button>
  </div>;
}

/** The hint is for arriving at a level; it fades once there has been time to read it. */
function Hint({ children, style }: { children: ReactNode; style: React.CSSProperties }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), 7000); return () => clearTimeout(t); }, []);
  return <p aria-hidden={!on} className={cn("fade-up glass pointer-events-none absolute left-1/2 max-w-[calc(100%-2rem)] -translate-x-1/2 truncate rounded-full px-4 py-1.5 text-xs text-ink-2 transition-opacity duration-700", !on && "opacity-0")} style={style}>{children}</p>;
}

export function ExplorerShell({ eyebrow, levels, depth, onDepth, title, subtitle, status, cards, aside, modes, locked, pad, floor = 7, outdoor = false, children }: {
  /** Small line above the title, e.g. "Factory A · Packaging". */
  eyebrow: string;
  /** levels[0] is the stop itself. `depth` indexes into it. */
  levels: Level[]; depth: number; onDepth: (depth: number) => void;
  title: ReactNode; subtitle?: ReactNode; status?: { status: Status; label: string }; cards: Card[];
  /** Anything extra under the cards: a small chart, an alert. */
  aside?: ReactNode;
  /** A switch between views of the same stop, shown under the eyebrow. */
  modes?: Modes;
  /** Replaces the breadcrumbs and the hint with a note, because there is nothing to drill into. */
  locked?: Locked;
  pad: Pad; floor?: number; /** Open ground, not inside a building. */ outdoor?: boolean; children: ReactNode;
}) {
  const d = Math.min(depth, levels.length - 1), level = levels[d]!;
  const other = modes?.options.find((o) => o.value !== modes.value);
  const exit = useContext(ExitStop), drawn = useContext(StopDrawn);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && d > 0 && !(e.target instanceof HTMLInputElement)) onDepth(d - 1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [d, onDepth]);
  // The title column is measured, not guessed: its right edge and bottom are the corner that 3D labels and the subject keep clear of.
  const view = useRef(newView());
  const column = useRef<HTMLDivElement>(null), [corner, setCorner] = useState({ left: 0, leftBottom: 0 });
  useEffect(() => {
    const el = column.current;
    if (!el) return;
    const read = () => setCorner((old) => { const next = { left: el.offsetLeft + el.offsetWidth, leftBottom: el.offsetTop + el.offsetHeight }; return Math.abs(old.left - next.left) < 4 && Math.abs(old.leftBottom - next.leftBottom) < 4 ? old : next; });
    const ro = new ResizeObserver(read);
    ro.observe(el); read();
    return () => ro.disconnect();
  }, []);
  const frame = useMemo<Frame>(() => ({ right: pad.right, bottom: pad.bottom, top: pad.top, ...corner }), [pad.right, pad.bottom, pad.top, corner]);
  // A long trail centred at the top would run over the title, so it goes above the title instead.
  const trail = levels.slice(0, d + 1), long = trail.length > 4;
  const crumbs = locked || d === 0 ? null : <ol className="glass pointer-events-auto flex w-max items-center gap-0.5 rounded-full p-1 text-xs">
    {trail.map((l, i) => <li key={l.crumb} className={cn("flex items-center", Math.abs(i - d) > 1 && "max-md:hidden")}>
      {i > 0 && <ChevronRight className={cn("size-3.5 text-ink-2", i === d - 1 && "max-md:hidden")} aria-hidden />}
      <button type="button" onClick={() => i < d && onDepth(i)} aria-current={i === d ? "step" : undefined}
        className={cn("rounded-full px-3 py-1 font-medium transition-colors", i === d ? "bg-accent text-accent-ink" : "text-ink hover:bg-surface-2")}>{l.crumb}</button>
    </li>)}
  </ol>;
  // Its own backdrop: a soft spotlight on the podium, so nothing behind shows through.
  return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 70% 60% at 45% 55%, var(--surface), var(--scene-bg))" }}>
    {/* Measured by layout size, because the page scales in while it opens and a scaled measure would leave the picture, the labels and the clicks off by a few percent.
        Everything under the floor is cut away, so things parked below the podium are gone rather than showing at the bottom edge. */}
    <Canvas shadows dpr={[1, 1.75]} resize={{ offsetSize: true }} camera={{ position: arrival(level.shot), fov: 38, near: 0.05, far: 200 }} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping }}
      style={{ touchAction: "none" }}
      onCreated={({ camera, gl }) => { camera.lookAt(...level.shot.target); gl.clippingPlanes = [new Plane(new Vector3(0, 1, 0), 0.06)]; }}>
      <Studio radius={floor} outdoor={outdoor} />
      <ShotCamera shot={level.shot} frame={frame} view={view} onDrawn={drawn} />
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>

    {/* Where you are inside the stop. Centred on wide screens; under the title where there is no room. */}
    <nav aria-label="Drill levels" className={cn("pointer-events-none absolute inset-x-0 flex justify-center max-xl:hidden", long && "hidden")} style={{ top: pad.top + 14, right: pad.right }}>{crumbs}</nav>
    {/* What this level is. Keyed so it fades in fresh on every step. */}
    <div ref={column} className="pointer-events-none absolute left-4 max-w-lg max-md:right-4 md:left-5" style={{ top: pad.top + 14 }}><div key={`${d}-${typeof title === "string" ? title : ""}`} className="fade-up">
      <nav aria-label="Drill levels" className={cn("mb-3", !long && "xl:hidden")}>{crumbs}</nav>
      <p className="sr-only">{eyebrow}</p>
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>{status && <StatusPill status={status.status}>{status.label}</StatusPill>}</div>
      {subtitle && cards.length === 0 && <p className="mt-0.5 max-w-sm text-sm text-ink-2 max-md:truncate">{subtitle}</p>}
      {cards.length > 0 && <dl tabIndex={-1} className="mt-3 flex flex-wrap gap-1.5 max-md:pointer-events-auto max-md:mt-1.5 max-md:flex-nowrap max-md:overflow-x-auto">{cards.slice(0, 3).map((c) => <div key={c.label} className="glass rounded-lg px-2.5 py-1.5 shadow-none max-md:shrink-0 max-md:whitespace-nowrap max-md:py-1">
        <dt className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-3">{c.label}</dt><dd className="text-sm font-medium tabular-nums text-ink">{c.value}</dd></div>)}</dl>}
      {other && <button type="button" onClick={() => modes!.onChange(other.value)} className="glass pointer-events-auto mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink hover:text-accent max-md:mt-1.5">
        {modes!.value !== modes!.options[0]!.value && <ChevronLeft className="size-4" aria-hidden />}{other.label}{modes!.value === modes!.options[0]!.value && <ChevronRight className="size-4" aria-hidden />}</button>}
      {/* Phones and short screens have no room for this over the scene; the panel carries the same facts. */}
      {aside && <div className="pointer-events-auto mt-3 max-w-sm max-md:hidden [@media(max-height:800px)]:hidden">{aside}</div>}
    </div></div>

    <button type="button" onClick={exit} aria-label="Close and go back to the whole valley" title="Close: back to the whole valley" className="glass absolute grid size-9 place-items-center rounded-full text-ink-2 hover:text-ink" style={{ top: pad.top + 14, right: pad.right + 16 }}><X className="size-4" aria-hidden /></button>
    <div role="group" aria-label="Camera" className="glass pointer-events-auto absolute grid rounded-full p-0.5 text-ink-2 max-md:hidden" style={{ top: pad.top + 58, right: pad.right + 16 }}>
      <button type="button" onClick={() => zoomView(view.current, 0.8)} aria-label="Zoom in" title="Zoom in (or scroll)" className="grid size-8 place-items-center rounded-full hover:bg-surface-2 hover:text-ink"><Plus className="size-4" aria-hidden /></button>
      <button type="button" onClick={() => zoomView(view.current, 1.25)} aria-label="Zoom out" title="Zoom out" className="grid size-8 place-items-center rounded-full hover:bg-surface-2 hover:text-ink"><Minus className="size-4" aria-hidden /></button>
      <button type="button" onClick={() => resetView(view.current)} aria-label="Reset the view" title="Reset the view (drag to turn)" className="grid size-8 place-items-center rounded-full hover:bg-surface-2 hover:text-ink"><Maximize className="size-4" aria-hidden /></button>
    </div>

    {locked ? <div className="pointer-events-none absolute inset-0 grid place-items-center p-4" style={{ paddingRight: pad.right + 16, paddingTop: pad.top, paddingBottom: pad.bottom }}><LockedNote {...locked} /></div>
      : <Hint key={`hint-${d}`} style={{ bottom: pad.bottom + 16, marginLeft: -pad.right / 2 }}>{level.hint}</Hint>}
  </div>;
}
