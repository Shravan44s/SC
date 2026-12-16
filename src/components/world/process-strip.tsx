"use client";
import { cn } from "@/lib/cn";
import { dec1, pct } from "@/lib/format";
import { STOPS, STOP_INFO, type Place } from "@/lib/places";
import { leafStream } from "@/lib/stream";
import type { ValleyData } from "@/scenes/valley/types";

/** The leaf journey as navigation: a ribbon that narrows as leaf is lost, one button per stop. */
export function ProcessStrip({ at, data, onGo }: { at: Place; data: ValleyData; onGo: (p: Place) => void }) {
  const flow = leafStream(data.stages);
  return <nav aria-label="Stops on the leaf journey" className="glass pointer-events-auto mx-auto max-w-4xl overflow-hidden p-1.5">
    <ol className="grid grid-cols-5">{STOPS.map((s) => {
      const f = flow?.[s], here = at === s, y = (v: number) => (1 - v / 100) * 50;
      return <li key={s}><button type="button" onClick={() => onGo(s)} aria-current={here ? "step" : undefined} className={cn("group block w-full rounded-lg pb-1.5 text-left transition-colors hover:bg-surface-2", here && "bg-accent-soft")}>
        <span className="block px-3 pt-2"><span className={cn("block truncate text-sm font-semibold", here && "text-accent")}>{STOP_INFO[s].short}</span>
          <span className="block truncate text-xs text-ink-2">{f ? (f.loss === null ? `${dec1(f.to)} kg of 100 left` : `${pct(f.loss)} lost`) : " "}</span></span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-1.5 block h-6 w-full" aria-hidden>{f && <><path d={`M0 ${y(f.from)}L38 ${y(f.from)}C55 ${y(f.from)} 55 ${y(f.to)} 72 ${y(f.to)}L100 ${y(f.to)}L100 ${100 - y(f.to)}L72 ${100 - y(f.to)}C55 ${100 - y(f.to)} 55 ${100 - y(f.from)} 38 ${100 - y(f.from)}L0 ${100 - y(f.from)}Z`} fill="var(--leaf)" opacity={here ? 1 : 0.72} /></>}</svg>
      </button></li>;
    })}</ol>
  </nav>;
}
