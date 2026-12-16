"use client";
import { ChevronLeft, ChevronRight, ListTree, MapPin, Route, Search, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button, Sheet, Sources, StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { TrackItem, TrackStep, TrackView } from "@/lib/contracts";
import { dayYear, dec1, kg, pct } from "@/lib/format";
import type { Where } from "@/lib/places";
import { TRACK_KIND_LABEL } from "@/lib/track-kinds";
import { usePrefs } from "@/store/prefs";
import { Dot } from "./panels/bits";

const MAX_HITS = 8;
const trackUrl = (id: string | null) => (id ? `/api/track?id=${encodeURIComponent(id)}` : null);
/** The place in the app a step points at: its stop and drill path. */
export const placeOf = (s: TrackStep): Partial<Where> | null =>
  s.place ? { at: s.place.at, view: null, item: s.place.path[0] ?? null, sub: s.place.path.length > 1 ? s.place.path.slice(1).join("/") : null, trace: null } : null;

function Finder({ onPick }: { onPick: (id: string) => void }) {
  const items = useApi<TrackItem[]>("/api/track/items");
  const [q, setQ] = useState("");
  const list = useId();
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !items.data) return [];
    const score = (i: TrackItem) => (i.id.toLowerCase() === t ? 0 : i.id.toLowerCase().startsWith(t) || i.label.toLowerCase().startsWith(t) ? 1 : 2);
    return items.data.filter((i) => `${i.id} ${i.label} ${i.detail}`.toLowerCase().includes(t)).sort((a, b) => score(a) - score(b)).slice(0, MAX_HITS);
  }, [q, items.data]);
  return <div className="grid gap-2">
    <label className="relative block"><span className="sr-only">Bale card, farmer, lot, batch or brand</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) onPick(hits[0].id); }}
        placeholder="BC-0012, a farmer, LOT-17, a batch or a brand" aria-controls={list} aria-autocomplete="list"
        className="min-h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent" /></label>
    {items.error && <p role="alert" className="text-sm text-bad">{items.error.message}</p>}
    <ul id={list} className="grid gap-1">{hits.map((i) => <li key={i.id}><button type="button" onClick={() => onPick(i.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-surface-2">
      <span className="min-w-0"><span className="block truncate font-medium">{i.label}</span><span className="block truncate text-ink-2">{i.detail}</span></span>
      <span className="shrink-0 text-xs text-ink-3">{TRACK_KIND_LABEL[i.kind]}</span></button></li>)}</ul>
    {q.trim() && items.data && !hits.length && <p className="text-sm text-ink-2">Nothing matches. Try an id such as BC-0012, LOT-17 or X1.</p>}
  </div>;
}

function Step({ s, here, onShow }: { s: TrackStep; here: boolean; onShow: (() => void) | null }) {
  return <li className={cn("relative grid gap-2 border-l-2 pb-5 pl-5 last:pb-0", s.reached ? "border-leaf" : "border-dashed border-line-strong")}>
    <Dot status={s.status} className="absolute -left-[5px] top-1.5 size-2.5" />
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <p className="min-w-0"><span className={cn("text-xs font-medium uppercase tracking-wide", here ? "text-accent" : "text-ink-2")}>{s.stage}{s.when && <span className="font-normal normal-case tracking-normal text-ink-3"> · {dayYear(s.when)}</span>}</span>
        <span className={cn("block font-semibold", !s.reached && "text-ink-2")}>{s.title}</span></p>
      <StatusPill status={s.status}>{s.statusLabel}</StatusPill>
    </div>
    {s.lossKg !== null && s.lossPct !== null && <p className="text-sm">Lost <span className="font-semibold">{kg(s.lossKg)}</span> ({pct(s.lossPct, s.stage === "Line" ? 2 : 1)}){s.quality !== null && <span className="text-ink-2">, quality {dec1(s.quality)}</span>}</p>}
    {s.facts.length > 0 && <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">{s.facts.map((f) => <div key={f.label} className="contents"><dt className="text-ink-2">{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
    {s.note && <p className="text-pretty text-sm text-ink-2">{s.note}</p>}
    {onShow && <Button size="sm" variant="ghost" onClick={onShow} className="-ml-2 w-fit"><MapPin className="size-4" aria-hidden />Show in 3D</Button>}
  </li>;
}

/** Search for any bale, farmer, lot, batch or brand and see its whole way from farm to market. */
export function TrackSheet({ go }: { go: (w: Partial<Where>) => void }) {
  const { track, setTrack, trackOpen, setTrackOpen } = usePrefs();
  const id = track?.id ?? null;
  const view = useApi<TrackView>(trackOpen ? trackUrl(id) : null);
  const show = (i: number) => { const s = view.data?.steps[i], to = s && placeOf(s); if (!to) return; setTrack({ id: id!, step: i }); setTrackOpen(false); go(to); };
  return <Sheet open={trackOpen} onOpenChange={setTrackOpen} wide title="Track an item" description="Any bale card, farmer, lot, batch or brand, from farm to market.">
    <div className="grid gap-5">
      <Finder onPick={(next) => setTrack({ id: next, step: 0 })} />
      {id && view.error && <p role="alert" className="text-sm text-bad">{view.error.message}</p>}
      {id && view.data && view.data.id === id && <section aria-label={`Trail of ${view.data.label}`} className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0"><p className="text-xs text-ink-2">{TRACK_KIND_LABEL[view.data.kind]} {view.data.id !== view.data.label && view.data.id}</p>
            <p className="text-pretty text-lg font-semibold leading-snug">{view.data.summary}</p>
            {view.data.keptPer100 !== null && <p className="mt-1 text-sm text-ink-2">{dec1(view.data.keptPer100)} kg of every 100 kg bought is left at the last stop reached.</p>}</div>
          <Button size="sm" variant="primary" onClick={() => show(view.data!.steps[view.data!.focus]?.place ? view.data!.focus : view.data!.steps.findIndex((s) => s.place))}><Route className="size-4" aria-hidden />Follow in 3D</Button>
        </div>
        <ol>{view.data.steps.map((s, i) => <Step key={s.stage} s={s} here={i === view.data!.focus} onShow={s.place ? () => show(i) : null} />)}</ol>
        <Sources sources={view.data.sources} />
      </section>}
    </div>
  </Sheet>;
}

/** While an item is tracked, steps the 3D view along its trail, one stop at a time. */
export function TrackFollow({ go }: { go: (w: Partial<Where>) => void }) {
  const { track, setTrack, setTrackOpen } = usePrefs();
  const view = useApi<TrackView>(trackUrl(track?.id ?? null));
  const v = view.data;
  if (!track || !v || v.id !== track.id) return null;
  const shown = v.steps.map((s, i) => ({ s, i })).filter((x) => x.s.place);
  const at = Math.max(0, shown.findIndex((x) => x.i === track.step));
  const step = shown[at];
  const move = (d: number) => { const n = shown[at + d]; if (!n) return; setTrack({ id: track.id, step: n.i }); go(placeOf(n.s)!); };
  return <div role="region" aria-label={`Tracking ${v.label}`} className="glass pointer-events-auto mx-auto flex w-full max-w-4xl items-center gap-2 p-1.5">
    <Button variant="ghost" size="icon" aria-label="Previous stop" disabled={at === 0} onClick={() => move(-1)}><ChevronLeft className="size-5" aria-hidden /></Button>
    <div className="min-w-0 flex-1 px-1">
      <p className="truncate text-xs text-ink-2">Tracking {v.label}, stop {at + 1} of {shown.length}</p>
      {step && <p className="flex min-w-0 items-center gap-2 text-sm font-semibold"><Dot status={step.s.status} /><span className="truncate">{step.s.stage}: {step.s.title}</span><span className="shrink-0 font-normal text-ink-2 max-sm:hidden">{step.s.statusLabel}</span></p>}
    </div>
    <Button variant="ghost" size="icon" aria-label="Next stop" disabled={at >= shown.length - 1} onClick={() => move(1)}><ChevronRight className="size-5" aria-hidden /></Button>
    <Button variant="ghost" size="sm" onClick={() => setTrackOpen(true)}><ListTree className="size-4" aria-hidden /><span className="max-sm:hidden">Timeline</span></Button>
    <Button variant="ghost" size="icon" aria-label="Stop tracking" onClick={() => setTrack(null)}><X className="size-4" aria-hidden /></Button>
  </div>;
}
