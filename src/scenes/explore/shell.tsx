"use client";
import { Canvas } from "@react-three/fiber";
import { ChevronRight, X } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ACESFilmicToneMapping } from "three";
import { StatusPill } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Status } from "@/lib/contracts";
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
 * The frame every stop explorer uses: its own canvas on a studio podium, a breadcrumb trail of levels,
 * a title with fact cards for the current level, and a hint for what to click. Esc or clicking empty space
 * steps back one level.
 */
/** Two ways to look at a stop: its stock, or the process inside it. */
export interface Modes { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }

export function ExplorerShell({ eyebrow, levels, depth, onDepth, title, subtitle, status, cards, aside, modes, pad, floor = 7, ring = 3.2, children }: {
  /** Small line above the title, e.g. "Factory A · Packaging". */
  eyebrow: string;
  /** levels[0] is the stop itself. `depth` indexes into it. */
  levels: Level[]; depth: number; onDepth: (depth: number) => void;
  title: ReactNode; subtitle?: ReactNode; status?: { status: Status; label: string }; cards: Card[];
  /** Anything extra under the cards: a small chart, an alert. */
  aside?: ReactNode;
  /** A switch between views of the same stop, shown under the eyebrow. */
  modes?: Modes;
  pad: Pad; floor?: number; ring?: number; children: ReactNode;
}) {
  const d = Math.min(depth, levels.length - 1), level = levels[d]!;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && d > 0 && !(e.target instanceof HTMLInputElement)) onDepth(d - 1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [d, onDepth]);
  // The title column is measured, not guessed: its right edge and bottom are the corner that 3D labels and the subject keep clear of.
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
  const crumbs = <ol className="glass pointer-events-auto flex w-max items-center gap-0.5 rounded-full p-1 text-xs">
    {levels.map((l, i) => <li key={l.crumb} className="flex items-center">
      {i > 0 && <ChevronRight className={cn("size-3.5", i <= d ? "text-ink-2" : "text-ink-3/50")} aria-hidden />}
      <button type="button" disabled={i > d} onClick={() => i < d && onDepth(i)} aria-current={i === d ? "step" : undefined}
        className={cn("rounded-full px-3 py-1 font-medium transition-colors", i === d ? "bg-accent text-white" : i < d ? "text-ink hover:bg-surface-2" : "text-ink-3")}>{l.crumb}</button>
    </li>)}
  </ol>;
  // Its own backdrop: a soft spotlight on the podium, so nothing behind shows through.
  return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 70% 60% at 45% 55%, var(--surface), var(--scene-bg))" }}>
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: arrival(level.shot), fov: 38, near: 0.05, far: 200 }} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping }}
      onPointerMissed={() => { if (d > 0) onDepth(d - 1); }} style={{ touchAction: "none" }}
      onCreated={({ camera, size }) => { camera.lookAt(...level.shot.target); void size; }}>
      <Studio radius={floor} ring={ring} />
      <ShotCamera shot={level.shot} frame={frame} />
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>

    {/* Where you are inside the stop. Centred on wide screens; under the title where there is no room. */}
    <nav aria-label="Drill levels" className="pointer-events-none absolute inset-x-0 flex justify-center max-xl:hidden" style={{ top: pad.top + 14, right: pad.right }}>{crumbs}</nav>
    {/* What this level is. Keyed so it fades in fresh on every step. */}
    <div ref={column} className="pointer-events-none absolute left-4 max-w-sm md:left-5" style={{ top: pad.top + 14 }}><div key={`${d}-${typeof title === "string" ? title : ""}`} className="fade-up">
      <nav aria-label="Drill levels" className="mb-3 xl:hidden">{crumbs}</nav>
      <p className="text-xs font-semibold uppercase tracking-wider text-accent">{eyebrow}</p>
      {modes && <div role="radiogroup" aria-label="What to show" className="glass pointer-events-auto mt-2 inline-flex rounded-full p-0.5 text-xs">{modes.options.map((o) =>
        <button key={o.value} type="button" role="radio" aria-checked={modes.value === o.value} onClick={() => modes.onChange(o.value)}
          className={cn("min-h-8 rounded-full px-3 font-medium transition-colors", modes.value === o.value ? "bg-accent text-white" : "text-ink-2 hover:text-ink")}>{o.label}</button>)}</div>}
      <div className="mt-1 flex flex-wrap items-center gap-2"><h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>{status && <StatusPill status={status.status}>{status.label}</StatusPill>}</div>
      {subtitle && <p className="mt-0.5 text-sm text-ink-2">{subtitle}</p>}
      {cards.length > 0 && <dl className="mt-3 flex max-w-sm flex-wrap gap-1.5">{cards.map((c) => <div key={c.label} className="glass rounded-lg px-2.5 py-1.5 shadow-none">
        <dt className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-3">{c.label}</dt><dd className="text-sm font-medium tabular-nums text-ink">{c.value}</dd></div>)}</dl>}
      {aside && <div className="pointer-events-auto mt-3">{aside}</div>}
    </div></div>

    {d > 0 && <button type="button" onClick={() => onDepth(d - 1)} aria-label={`Back to ${levels[d - 1]!.crumb}`} className="glass absolute grid size-9 place-items-center rounded-full text-ink-2 hover:text-ink" style={{ top: pad.top + 14, right: pad.right + 16 }}><X className="size-4" aria-hidden /></button>}

    <p key={`hint-${d}`} className="fade-up glass pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-xs text-ink-2" style={{ bottom: pad.bottom + 16, marginLeft: -pad.right / 2 }}>{level.hint}{d > 0 && <span className="text-ink-3"> · Esc to go back</span>}</p>
  </div>;
}
