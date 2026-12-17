"use client";
import { ChevronDown, ChevronUp, ListTree, MapPin, Route, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button, Sheet, Sources, StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { TrackItem, TrackProblem, TrackStep, TrackView } from "@/lib/contracts";
import { dayYear, dec1, kg, pct, usd } from "@/lib/format";
import { stopOn, type Stop } from "@/lib/features";
import type { Where } from "@/lib/places";
import { TRACK_KIND_LABEL, kindOfId } from "@/lib/track-kinds";
import { usePrefs } from "@/store/prefs";
import { Dot } from "./panels/bits";

const KINDS = ["Bale card", "farmer", "lot", ...(stopOn("factory") ? ["batch"] : []), ...(stopOn("markets") ? ["brand"] : [])], LISTED = `${KINDS.slice(0, -1).join(", ")} or ${KINDS.at(-1)}`;
const MAX_HITS = 8;
const trackUrl = (id: string | null) => (id ? `/api/track?id=${encodeURIComponent(id)}` : null);
/** The place in the app a step points at: its stop and drill path. */
export const placeOf = (s: TrackStep): Partial<Where> | null =>
  s.place ? { at: s.place.at, view: null, item: s.place.path[0] ?? null, sub: s.place.path.length > 1 ? s.place.path.slice(1).join("/") : null, trace: null } : null;

/** Matches for what is typed; with nothing typed, the items that have a problem, worst first. */
function useHits(q: string, enabled: boolean) {
  const items = useApi<TrackItem[]>(enabled ? "/api/track/items" : null);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(), all = items.data ?? [];
    if (!t) return all.filter((i) => i.flag).sort((a, b) => Number(b.flag!.status === "bad") - Number(a.flag!.status === "bad")).slice(0, MAX_HITS);
    const score = (i: TrackItem) => (i.id.toLowerCase() === t ? 0 : i.id.toLowerCase().startsWith(t) || i.label.toLowerCase().startsWith(t) ? 1 : 2);
    return all.filter((i) => `${i.id} ${i.label} ${i.detail}`.toLowerCase().includes(t)).sort((a, b) => score(a) - score(b)).slice(0, MAX_HITS);
  }, [q, items.data]);
  return { hits, items };
}
const PLACEHOLDER = `BC-0012, a farmer, LOT-17${stopOn("factory") ? ", a batch" : ""}${stopOn("markets") ? " or a brand" : ""}`;

function Hits({ id, q, hits, loaded, active, onPick }: { id: string; q: string; hits: TrackItem[]; loaded: boolean; active: number; onPick: (id: string) => void }) {
  return <>
    {!q.trim() && hits.length > 0 && <p className="px-3 pt-1 text-xs font-medium uppercase tracking-wide text-ink-3">Needs a look</p>}
    <ul id={id} aria-label="Items" className="grid gap-0.5">{hits.map((i, n) => <li key={i.id}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} aria-current={n === active || undefined} onClick={() => onPick(i.id)} className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-surface-2", n === active && "bg-surface-2")}>
        <span className="min-w-0"><span className="block truncate font-medium">{i.label}</span><span className="block truncate text-ink-2">{i.detail}</span></span>
        {i.flag ? <span className={cn("shrink-0 text-xs font-medium", i.flag.status === "bad" ? "text-bad" : "text-warn")}>{i.flag.label}</span> : <span className="shrink-0 text-xs text-ink-3">{TRACK_KIND_LABEL[i.kind]}</span>}
      </button></li>)}</ul>
    {q.trim() && loaded && !hits.length && <p className="px-3 py-2 text-sm text-ink-2">Nothing matches. Try an id such as BC-0012 or LOT-17.</p>}
  </>;
}

/** Keyboard list behaviour shared by both search boxes. */
function useListKeys(hits: TrackItem[], loaded: boolean, onPick: (id: string) => void) {
  const [active, setActive] = useState(0);
  // Enter pressed before the list arrived still counts: it picks as soon as the matches are in.
  const waiting = useRef(false);
  useEffect(() => { if (!waiting.current || !loaded) return; waiting.current = false; const hit = hits[0]; if (hit) onPick(hit.id); });
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (hits.length ? (a + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length : 0)); }
    else if (e.key === "Enter") { if (!loaded) { waiting.current = true; return; } const hit = hits[active] ?? hits[0]; if (hit) onPick(hit.id); }
  };
  return { active, setActive, onKeyDown };
}

/** Starts tracking: the bar then loads the trail and flies to where the trouble is. */
function useStart() {
  const { setTrack, setTrackOpen } = usePrefs();
  return (id: string) => { setTrack({ id, step: -1 }); setTrackOpen(false); };
}

/** The search box in the top bar. Type, press Enter, and you are there. "/" jumps to it from anywhere. */
export function QuickTrack() {
  const start = useStart();
  const [q, setQ] = useState(""), [open, setOpen] = useState(false);
  const list = useId(), field = useId();
  const { hits, items } = useHits(q, open);
  const pick = (id: string) => { setQ(""); setOpen(false); (document.getElementById(field) as HTMLInputElement | null)?.blur(); start(id); };
  const keys = useListKeys(hits, !!items.data, pick);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return;
      e.preventDefault(); document.getElementById(field)?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [field]);
  return <div className="relative w-72 max-lg:hidden">
    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
    <input id={field} aria-label="Find a bale, farmer or lot to track" aria-controls={open ? list : undefined} autoComplete="off" value={q}
      placeholder="Track a lot, bale or farmer" onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onChange={(e) => { setQ(e.target.value); setOpen(true); keys.setActive(0); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); e.currentTarget.blur(); } else keys.onKeyDown(e); }}
      className="min-h-10 w-full rounded-control border border-transparent bg-surface-2 pl-9 pr-8 text-sm outline-none transition-colors placeholder:text-ink-3 hover:border-line focus:border-accent focus:bg-surface" />
    <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-line px-1.5 text-xs text-ink-3" aria-hidden>/</kbd>
    {open && <div className="absolute right-0 top-12 z-50 max-h-[70dvh] w-96 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-xl">
      {items.error ? <p role="alert" className="px-3 py-2 text-sm text-bad">{items.error.message}</p> : <Hits id={list} q={q} hits={hits} loaded={!!items.data} active={keys.active} onPick={pick} />}
    </div>}
  </div>;
}

/** One click from whatever you are looking at to its whole trail. */
export function TrackThis({ stop, path }: { stop: Stop; path: string[] }) {
  const start = useStart(), tracked = usePrefs((s) => s.track?.id);
  // A short id such as C1 is also shaped like a brand, so brands count only at the markets.
  const id = [...path].reverse().find((x) => { const k = kindOfId(x); return k && (k !== "sku" || stop === "markets"); });
  if (!id || id === tracked) return null;
  return <Button size="sm" variant="secondary" onClick={() => start(id)} className="mt-2"><Route className="size-4" aria-hidden />Track {id}</Button>;
}

function Finder({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const list = useId();
  const { hits, items } = useHits(q, true);
  const keys = useListKeys(hits, !!items.data, onPick);
  return <div className="grid gap-2">
    <label className="relative block"><span className="sr-only">{LISTED}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); keys.setActive(0); }} onKeyDown={keys.onKeyDown} placeholder={PLACEHOLDER} aria-controls={list}
        className="min-h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent" /></label>
    {items.error && <p role="alert" className="text-sm text-bad">{items.error.message}</p>}
    <Hits id={list} q={q} hits={hits} loaded={!!items.data} active={keys.active} onPick={onPick} />
  </div>;
}

/** What is wrong, why, and what to do about it. */
function Problem({ p, status }: { p: TrackProblem; status: TrackStep["status"] }) {
  return <div className={cn("grid gap-2 rounded-lg p-3 text-sm", status === "bad" ? "bg-bad-soft" : "bg-warn-soft")}>
    <p className="text-pretty font-semibold">{p.what}</p>
    <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
      {p.causes.length > 0 && <div><p className="text-xs font-semibold uppercase tracking-wide text-ink-2">Why</p><ul className="mt-0.5 grid list-disc gap-1 pl-4">{p.causes.map((c) => <li key={c} className="text-pretty">{c}</li>)}</ul></div>}
      {p.fixes.length > 0 && <div><p className="text-xs font-semibold uppercase tracking-wide text-ink-2">What to do</p><ol className="mt-0.5 grid list-decimal gap-1 pl-4">{p.fixes.map((f) => <li key={f} className="text-pretty">{f}</li>)}</ol></div>}
    </div>
    {(p.valueUsd !== null || p.by) && <p className="text-xs text-ink-2">{p.valueUsd !== null && <><span className="text-base font-semibold tabular-nums text-ink">{usd(p.valueUsd)}</span> {p.valueLabel}</>}{p.valueUsd !== null && p.by && " · "}{p.by && <>Act before <span className="font-semibold text-ink">{p.by}</span></>}</p>}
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
    {s.problem && <Problem p={s.problem} status={s.status} />}
    {s.note && !s.problem && <p className="text-pretty text-sm text-ink-2">{s.note}</p>}
    {onShow && <Button size="sm" variant="ghost" onClick={onShow} className="-ml-2 w-fit"><MapPin className="size-4" aria-hidden />Show in 3D</Button>}
  </li>;
}

/** Search for any bale, farmer, lot, batch or brand and see its whole way from farm to market. */
export function TrackSheet({ go }: { go: (w: Partial<Where>) => void }) {
  const { track, setTrack, trackOpen, setTrackOpen } = usePrefs();
  const id = track?.id ?? null;
  const start = useStart();
  const view = useApi<TrackView>(trackOpen ? trackUrl(id) : null);
  const show = (i: number) => { const s = view.data?.steps[i], to = s && placeOf(s); if (!to) return; setTrack({ id: id!, step: i }); setTrackOpen(false); go(to); };
  return <Sheet open={trackOpen} onOpenChange={setTrackOpen} wide title="Track an item" description={`Any ${LISTED.toLowerCase()}, from farm to ${stopOn("markets") ? "market" : "warehouse"}.`}>
    <div className="grid gap-5">
      <Finder onPick={start} />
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

/** The step to open first: the worst problem that has a place in 3D, or else the item's own stop. */
function landing(v: TrackView) {
  const find = (f: (s: TrackStep, i: number) => boolean) => v.steps.findIndex((s, i) => !!s.place && f(s, i));
  for (const i of [find((s) => s.status === "bad"), find((s) => s.status === "warn"), find((_s, i) => i === v.focus)]) if (i >= 0) return i;
  return Math.max(0, find(() => true));
}

/** While an item is tracked: every stop on its way as one button each, and what is wrong at the one you are on. */
export function TrackBar({ go, compact = false }: { go: (w: Partial<Where>) => void; compact?: boolean }) {
  const { track, setTrack, setTrackOpen } = usePrefs();
  const view = useApi<TrackView>(trackUrl(track?.id ?? null));
  const [open, setOpen] = useState(!compact);
  const v = view.data && view.data.id === track?.id ? view.data : null;
  const at = v && track ? (v.steps[track.step] ? track.step : landing(v)) : -1;
  const show = (i: number) => { const s = v?.steps[i], to = s && placeOf(s); if (!track || !to) return; setTrack({ id: track.id, step: i }); go(to); };
  // A new item flies straight to its trouble spot, once its trail has arrived.
  useEffect(() => { if (v && track?.step === -1) show(landing(v)); });
  useEffect(() => {
    if (!v) return;
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest("input, textarea, select, [role=radiogroup], [role=tablist], [role=dialog]")) return;
      const d = e.key === "ArrowRight" ? 1 : -1;
      for (let i = at + d; i >= 0 && i < v.steps.length; i += d) if (v.steps[i]!.place) { show(i); return; }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!track) return null;
  if (view.error) return <div role="alert" className="glass pointer-events-auto mx-auto flex items-center gap-2 p-2 text-sm text-bad">{view.error.message}<Button variant="ghost" size="sm" onClick={() => setTrack(null)}>Close</Button></div>;
  if (!v) return <p role="status" className="glass pointer-events-auto mx-auto w-fit px-4 py-2 text-sm text-ink-2">Loading the trail of {track.id}…</p>;
  const step = v.steps[at];
  return <div role="region" aria-label={`Tracking ${v.label}`} className="glass pointer-events-auto mx-auto grid w-full max-w-4xl gap-1.5 p-2">
    <div className="flex items-center gap-1">
      <p className="min-w-0 flex-1 truncate px-1 text-sm"><span className="font-semibold">Tracking {v.label}</span><span className="text-ink-2 max-sm:hidden"> · {v.summary}</span></p>
      <Button variant="ghost" size="sm" onClick={() => setTrackOpen(true)}><ListTree className="size-4" aria-hidden /><span className="max-sm:hidden">Timeline</span></Button>
      <Button variant="ghost" size="icon" aria-label="Stop tracking" onClick={() => setTrack(null)}><X className="size-4" aria-hidden /></Button>
    </div>
    <ol className="flex gap-1 overflow-x-auto">{v.steps.map((s, i) => <li key={s.stage} className="min-w-24 flex-1">
      <button type="button" disabled={!s.place} aria-current={i === at ? "step" : undefined} onClick={() => show(i)}
        className={cn("block w-full rounded-lg border-t-[3px] px-2 py-1 text-left enabled:hover:bg-surface-2", !s.reached ? "border-dashed border-line-strong" : s.status === "bad" ? "border-bad-mark" : s.status === "warn" ? "border-warn-mark" : "border-leaf", i === at && "bg-accent-soft enabled:hover:bg-accent-soft")}>
        <span className="flex items-center gap-1.5 text-sm font-semibold"><Dot status={s.status} />{s.stage}</span>
        <span className="block truncate text-xs text-ink-2">{s.statusLabel}{s.lossPct !== null && s.lossPct > 0 ? ` · ${pct(s.lossPct)} lost` : ""}</span>
      </button></li>)}</ol>
    {step && <div className="grid gap-1.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-8 items-center justify-between gap-3 rounded-lg px-2 text-left text-sm hover:bg-surface-2">
        <span className="min-w-0 truncate font-medium">{step.title}</span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-accent">{open ? "Hide" : step.problem ? "Why and what to do" : "Details"}{open ? <ChevronDown className="size-4" aria-hidden /> : <ChevronUp className="size-4" aria-hidden />}</span>
      </button>
      {open && <div className="max-h-[28dvh] overflow-y-auto">{step.problem ? <Problem p={step.problem} status={step.status} />
        : <dl className="flex flex-wrap gap-x-6 gap-y-1 px-2 pb-1 text-sm">{step.facts.map((f) => <div key={f.label}><dt className="text-xs text-ink-2">{f.label}</dt><dd>{f.value}</dd></div>)}{!step.facts.length && step.note && <p className="text-ink-2">{step.note}</p>}</dl>}</div>}
    </div>}
  </div>;
}
