"use client";
import { Check, Crosshair, Route, Search, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button, Sheet, Sources } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { GenealogyView, TrackItem, TrackStep, TrackView } from "@/lib/contracts";
import { dayYear, dec1, kg, pct, usd } from "@/lib/format";
import type { Stop } from "@/lib/features";
import { isStop, pathOf, type Where } from "@/lib/places";
import { TRACK_KIND_LABEL, kindOfId } from "@/lib/track-kinds";
import { usePrefs } from "@/store/prefs";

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

function Hits({ id, q, hits, loaded, active, onPick }: { id: string; q: string; hits: TrackItem[]; loaded: boolean; active: number; onPick: (id: string) => void }) {
  return <>
    {!q.trim() && hits.length > 0 && <p className="px-3 pt-1 text-xs font-medium uppercase tracking-wide text-ink-3">Needs attention now</p>}
    <ul id={id} aria-label="Items" className="grid gap-0.5">{hits.map((i, n) => <li key={i.id}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} aria-current={n === active || undefined} onClick={() => onPick(i.id)} className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-surface-2", n === active && "bg-surface-2")}>
        <span className="min-w-0"><span className="block truncate font-medium">{i.label}</span><span className="block truncate text-ink-2">{i.detail.replace(/^Processed, /, "")}</span></span>
        {i.flag ? <span className={cn("shrink-0 text-xs font-medium", i.flag.status === "bad" ? "text-bad" : "text-warn")}>{i.flag.label}</span> : <span className="shrink-0 text-xs text-ink-3">{TRACK_KIND_LABEL[i.kind]}</span>}
      </button></li>)}</ul>
    {q.trim() && loaded && !hits.length && <p className="px-3 py-2 text-sm text-ink-2">Nothing matches. Try an id such as BC-0012 or LOT-17.</p>}
  </>;
}

/** Starts tracking: the bar then loads the trail and flies to where the trouble is. */
function useStart() {
  const { setTrack, setTrackOpen } = usePrefs();
  return (id: string) => { setTrack({ id, step: -1 }); setTrackOpen(false); };
}

/** The one way into tracking, in the top bar on every screen. "/" opens it from anywhere. */
export function TrackButton() {
  const setTrackOpen = usePrefs((s) => s.setTrackOpen);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || el.isContentEditable || el.closest("input, textarea, select, [role=dialog]")) return;
      e.preventDefault(); setTrackOpen(true);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setTrackOpen]);
  return <Button variant="primary" onClick={() => setTrackOpen(true)} aria-keyshortcuts="/" title="Track a lot, bale or farmer ( / )" className="mr-1 h-10 min-h-0 shrink-0 px-4 font-semibold max-md:h-11 sm:px-5"><Route className="size-[1.125rem]" aria-hidden />Track</Button>;
}

/** The deepest thing in a drill path that can be tracked. */
function trackable(stop: Stop, path: string[]) {
  // A short id such as C1 is also shaped like a brand, so brands count only at the markets.
  return [...path].reverse().find((x) => { const k = kindOfId(x); return k && (k !== "sku" || stop === "markets"); }) ?? null;
}
/** One click from whatever you are looking at to its whole trail. */
export function TrackThis({ stop, path }: { stop: Stop; path: string[] }) {
  const start = useStart(), tracked = usePrefs((s) => s.track?.id), id = trackable(stop, path);
  if (!id || id === tracked) return null;
  return <Button size="sm" variant="secondary" onClick={() => start(id)} className="mt-2"><Route className="size-4" aria-hidden />Track {id}</Button>;
}

/** Pick one thing and the app takes you to it. Nothing else to set. */
export function TrackSheet({ where, go }: { where: Where; go: (w: Partial<Where>) => void }) {
  const { trackOpen, setTrackOpen, setTrack } = usePrefs();
  return <Sheet open={trackOpen} onOpenChange={setTrackOpen} title="Track your leaf" description="Pick a lot, bale or farmer. We show where it is and what to do next.">
    <Finder where={where} onBlend={(id) => { setTrack(null); setTrackOpen(false); go({ at: "valley", view: null, item: null, sub: null, trace: id }); }} />
  </Sheet>;
}
function Finder({ where, onBlend }: { where: Where; onBlend: (id: string) => void }) {
  const blends = useApi<GenealogyView>("/api/genealogy").data?.nodes.filter((n) => n.kind === "blend") ?? [];
  const tracked = usePrefs((s) => s.track?.id), pick = useStart();
  const [q, setQ] = useState(""), [active, setActive] = useState(0);
  const list = useId(), { hits, items } = useHits(q, true), loaded = !!items.data;
  // Enter pressed before the list arrived still counts: it picks as soon as the matches are in.
  const waiting = useRef(false);
  useEffect(() => { if (!waiting.current || !loaded) return; waiting.current = false; const hit = hits[0]; if (hit) pick(hit.id); });
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (hits.length ? (a + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length : 0)); }
    else if (e.key === "Enter") { if (!loaded) { waiting.current = true; return; } const hit = hits[active] ?? hits[0]; if (hit) pick(hit.id); }
  };
  const here = isStop(where.at) ? trackable(where.at, pathOf(where)) : null;
  return <div className="grid gap-3">
    <label className="relative block"><span className="sr-only">Find a bale, farmer or lot to track</span>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
      <input autoFocus autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKeyDown} placeholder="Type a name or number, like LOT-17" aria-controls={list}
        className="min-h-12 w-full rounded-full border border-line-strong bg-surface pl-11 pr-3 outline-none focus:border-accent" /></label>
    {!q.trim() && here && here !== tracked && <Button variant="secondary" onClick={() => pick(here)} className="justify-start"><Crosshair className="size-4 text-accent" aria-hidden />Track {here}, the one you are looking at</Button>}
    {items.error ? <p role="alert" className="text-sm text-bad">{items.error.message}</p> : !loaded ? <p role="status" className="px-3 text-sm text-ink-2">Loading the list…</p> : null}
    <Hits id={list} q={q} hits={hits} loaded={loaded} active={active} onPick={pick} />
    {!q.trim() && blends.length > 0 && <div className="border-t border-line pt-3"><p className="px-3 text-sm font-medium">Or see which farms a blend came from</p>
      <div className="mt-2 flex flex-wrap gap-2 px-3">{blends.map((b) => <Button key={b.id} size="sm" variant="secondary" onClick={() => onBlend(b.id)}>{b.label}</Button>)}</div></div>}
  </div>;
}

/** The step to open first: the worst problem that has a place in 3D, or else the item's own stop. */
function landing(v: TrackView) {
  const find = (f: (s: TrackStep, i: number) => boolean) => v.steps.findIndex((s, i) => !!s.place && f(s, i));
  for (const i of [find((s) => s.status === "bad"), find((s) => s.status === "warn"), find((_s, i) => i === v.focus)]) if (i >= 0) return i;
  return Math.max(0, find(() => true));
}

/** Where a stop stands: a tick when it is fine, a warning when it is not, its number when the leaf has not got there. */
function Mark({ s, n }: { s: TrackStep; n: number }) {
  const trouble = s.status === "bad" || s.status === "warn";
  return <span aria-hidden className={cn("relative z-10 grid size-7 place-items-center rounded-full text-xs font-semibold", !s.reached && !trouble ? "border-2 border-dashed border-line-strong bg-surface text-ink-3" : s.status === "bad" ? "bg-bad-mark text-white" : s.status === "warn" ? "bg-warn-mark text-white" : "bg-good-mark text-white")}>
    {trouble ? <TriangleAlert className="size-4" /> : s.reached ? <Check className="size-4" strokeWidth={3} /> : n}</span>;
}

/** Everything behind the one-line answer: why, the other fixes, the figures and where they come from. */
function Details({ s, v }: { s: TrackStep; v: TrackView }) {
  const p = s.problem, head = "text-xs font-semibold text-ink-2";
  return <div className="grid max-h-[30dvh] gap-3 overflow-y-auto border-t border-line pt-3 text-sm">
    {p && p.causes.length > 0 && <div><p className={head}>Why it happened</p><ul className="mt-1 grid list-disc gap-1 pl-4">{p.causes.map((c) => <li key={c} className="text-pretty">{c}</li>)}</ul></div>}
    {p?.by && <p>Act before <span className="font-semibold">{p.by}</span>{p.valueUsd !== null && <> · <span className="font-semibold">{usd(p.valueUsd)}</span> {p.valueLabel}</>}</p>}
    {p && p.fixes.length > 1 && <div><p className={head}>Then</p><ul className="mt-1 grid list-disc gap-1 pl-4">{p.fixes.slice(1).map((f) => <li key={f} className="text-pretty">{f}</li>)}</ul></div>}
    {s.facts.length > 0 && <dl className="flex flex-wrap gap-x-6 gap-y-2">{s.facts.map((f) => <div key={f.label}><dt className="text-xs text-ink-2">{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
    {s.lossKg !== null && s.lossPct !== null && <p>Lost here: <span className="font-semibold">{kg(s.lossKg)}</span> ({pct(s.lossPct, s.stage === "Line" ? 2 : 1)}){s.quality !== null && `, quality ${dec1(s.quality)}`}</p>}
    {v.keptPer100 !== null && <p className="text-ink-2">{dec1(v.keptPer100)} kg of every 100 kg bought is left at the last stop reached.</p>}
    <Sources sources={v.sources} />
  </div>;
}

/** While an item is tracked: its way as one line of stops, then what is going on at the stop you are on and the one thing to do. */
export function TrackBar({ go }: { go: (w: Partial<Where>) => void }) {
  const { track, setTrack, setTrackOpen } = usePrefs();
  const view = useApi<TrackView>(trackUrl(track?.id ?? null));
  const [more, setMore] = useState(false);
  const v = view.data && view.data.id === track?.id ? view.data : null;
  const at = v && track ? (v.steps[track.step] ? track.step : landing(v)) : -1;
  const show = (i: number) => { const s = v?.steps[i]; if (!track || !s) return; setTrack({ id: track.id, step: i }); const to = placeOf(s); if (to) go(to); };
  // A new item flies straight to its trouble spot, once its trail has arrived.
  useEffect(() => { if (v && track?.step === -1) show(landing(v)); });
  useEffect(() => {
    if (!v) return;
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest("input, textarea, select, [role=radiogroup], [role=tablist], [role=dialog]")) return;
      show(at + (e.key === "ArrowRight" ? 1 : -1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!track) return null;
  if (view.error) return <div role="alert" className="glass pointer-events-auto mx-auto flex items-center gap-2 p-2 text-sm text-bad">{view.error.message}<Button variant="ghost" size="sm" onClick={() => setTrack(null)}>Close</Button></div>;
  const s = v?.steps[at];
  if (!v || !s) return <p role="status" className="glass pointer-events-auto mx-auto w-fit px-4 py-2 text-sm text-ink-2">Finding {track.id}…</p>;
  const p = s.problem, now = v.steps.findLastIndex((x) => x.reached);
  return <div role="region" aria-label={`Tracking ${v.label}`} className="glass pointer-events-auto mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-3 p-3 sm:px-4">
    <div className="flex items-center gap-1">
      <p className="min-w-0 flex-1 truncate font-semibold"><span className="font-normal text-ink-2">Tracking </span>{v.label}<span className="font-normal text-ink-3 max-sm:hidden"> · {TRACK_KIND_LABEL[v.kind]}</span></p>
      <Button variant="ghost" size="sm" aria-expanded={more} onClick={() => setMore(!more)} className="text-accent max-sm:px-2">{more ? "Less" : p ? "Why?" : "More"}</Button>
      <Button variant="ghost" size="sm" onClick={() => setTrackOpen(true)} className="max-sm:px-2"><Search className="size-4" aria-hidden />Change</Button>
      <Button variant="ghost" size="sm" aria-label="Stop tracking" onClick={() => setTrack(null)}><X className="size-4" aria-hidden /><span className="max-sm:hidden">Stop</span></Button>
    </div>
    <ol className="flex">{v.steps.map((x, i) => <li key={x.stage} className="relative min-w-0 flex-1">
      {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-[1.125rem] w-full border-t-2", x.reached ? "border-good-mark" : "border-dashed border-line-strong")} />}
      <button type="button" aria-current={i === at ? "step" : undefined} onClick={() => show(i)} className={cn("relative grid w-full justify-items-center gap-1 rounded-lg px-0.5 py-1 text-center", i === at ? "bg-accent-soft" : "hover:bg-surface-2")}>
        <Mark s={x} n={i + 1} />
        <span className={cn("text-xs sm:text-sm", i === at ? "font-semibold" : "font-medium text-ink-2")}>{x.stage}</span>
        <span className="w-full truncate text-xs text-ink-2 max-sm:sr-only">{i === now ? "Here now" : x.reached ? "Done" : "Not yet"}<span className="sr-only">, {x.statusLabel}</span></span>
      </button></li>)}</ol>
    <div aria-live="polite" className={cn("grid gap-1 rounded-lg px-3 py-2.5 text-sm", !p ? "bg-surface-2" : s.status === "bad" ? "bg-bad-soft" : "bg-warn-soft")}>
      <p className="text-pretty font-semibold">{p ? p.what : `${s.stage}: ${s.statusLabel.charAt(0).toLowerCase()}${s.statusLabel.slice(1)}`}</p>
      {p?.fixes[0] ? <p className="text-pretty"><span className="font-semibold">What to do:</span> {p.fixes[0]}</p> : !p && <p className="text-pretty text-ink-2">{s.title}{s.when && `, ${dayYear(s.when)}`}{s.note && `. ${s.note}`}</p>}
    </div>
    {more && <Details s={s} v={v} />}
  </div>;
}
