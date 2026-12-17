"use client";
import { cn } from "@/lib/cn";
import { STOPS, STOP_INFO, type Place } from "@/lib/places";

/** The stops as one row of tabs, the same outside and inside them. */
export function ProcessStrip({ at, onGo }: { at: Place; onGo: (p: Place) => void }) {
  return <nav aria-label="Stops on the leaf journey" className="glass pointer-events-auto mx-auto w-full max-w-xl overflow-hidden rounded-full p-1">
    <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${STOPS.length}, minmax(0, 1fr))` }}>{STOPS.map((s) => <li key={s}>
      <button type="button" onClick={() => onGo(s)} aria-current={at === s ? "step" : undefined} className={cn("block min-h-9 w-full truncate rounded-full px-3 text-sm font-medium transition-colors", at === s ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}>{STOP_INFO[s].short}</button>
    </li>)}</ol>
  </nav>;
}
