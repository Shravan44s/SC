"use client";
import Link from "next/link";
import { ArrowRight, CalendarRange, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { JourneyStage, Status, SupplierView, TrackStep, TrackView } from "@/lib/contracts";
import { day, dayYear, int, kg, mt, pct } from "@/lib/format";
import { placeHref } from "@/lib/places";
import { WET_AT_BUYING, type Bale, type Cluster, type Farmer, type Farms } from "@/scenes/explore/farms/data";
import { usePrefs } from "@/store/prefs";
import { Dot, Meter, mark } from "./panels/bits";

const tone = (s: Status) => ({ good: "text-good", warn: "text-warn", bad: "text-bad", neutral: "text-ink-2" })[s];
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="mb-1.5 text-xs font-semibold text-ink-2">{title}</h3>{children}</section>;
const CompareSeasons = () => <Button size="sm" className="justify-self-start" onClick={() => usePrefs.getState().setSeasonOpen(true)}><CalendarRange className="size-4" aria-hidden />Compare with last season</Button>;
const KEY: [Status, string][] = [["good", "Dry, on grade"], ["warn", `Wet, above ${WET_AT_BUYING}%`], ["bad", "In an off-grade lot"]];
const Key = () => <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">{KEY.map(([s, l]) => <li key={l} className="flex items-center gap-1.5"><Dot status={s} />{l}</li>)}</ul>;

interface Step { title: string; children: ReactNode; status?: Status; side?: ReactNode }
/** Numbered steps on one line, in the order they happen. */
function Steps({ steps }: { steps: Step[] }) {
  return <ol>{steps.map((s, i) => <li key={s.title} className="relative grid grid-cols-[1.5rem_1fr] gap-x-2.5 pb-3.5 last:pb-0">
    {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-3 top-6 w-px bg-line-strong" />}
    <span aria-hidden className={cn("grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums", s.status === "bad" ? "bg-bad-soft text-bad" : s.status === "warn" ? "bg-warn-soft text-warn" : "bg-accent-soft text-ink")}>{i + 1}</span>
    <div className="min-w-0 pt-0.5"><p className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="font-semibold">{s.title}</span>{s.side && <span className="text-xs tabular-nums text-ink-2">{s.side}</span>}</p><div className="mt-0.5 grid gap-1 text-pretty text-ink-2">{s.children}</div></div>
  </li>)}</ol>;
}
/** A row that opens the next level: name, one figure, and a bar against the largest. */
function Row({ name, value, share, status, note, onPick }: { name: string; value: string; share: number; status: Status; note?: string; onPick: () => void }) {
  return <li><button type="button" onClick={onPick} className="group grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-surface-2">
    <span className="min-w-0"><span className="flex justify-between gap-2"><span className="truncate font-medium">{name}</span><span className="shrink-0 tabular-nums">{value}</span></span>
      <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-line"><span className={cn("block h-full rounded-full", mark(status))} style={{ width: `${Math.max(3, share * 100)}%` }} /></span>
      {note && <span className={cn("mt-0.5 block text-xs", tone(status))}>{note}</span>}</span>
    <ChevronRight className="size-4 text-ink-3 group-hover:text-ink" aria-hidden /></button></li>;
}
/** The supplier score with its parts, each a bar. */
function Score({ id }: { id: string }) {
  const q = useApi<SupplierView>("/api/suppliers"), s = q.data && [...q.data.clusters, ...q.data.farmers].find((x) => x.id === id);
  if (!s) return null;
  return <Part title="Supplier score"><p><span className="text-2xl font-semibold tabular-nums">{int(s.score)}</span> <span className="text-ink-2">of 100,</span> <span className={cn("font-medium", tone(s.status))}>{s.statusLabel.toLowerCase()}</span></p>
    <p className="text-pretty text-ink-2">{s.note}</p>
    <ul className="mt-2 grid gap-1.5">{s.parts.map((p) => <li key={p.label}><span className="flex justify-between gap-2 text-xs"><span>{p.label}</span><span className="tabular-nums text-ink-2">{int(p.points)} of {int(p.max)}</span></span><Meter className="mt-0.5 h-1.5" value={p.points} max={p.max} status={p.points / p.max >= 0.75 ? "good" : p.points / p.max >= 0.5 ? "warn" : "bad"} /></li>)}</ul></Part>;
}

/** The four things that happen at this stop, with this season's figures. */
function Overall({ farms, go, brief }: { farms: Farms; go: (p: string[]) => void; brief?: boolean }) {
  const bales = [...farms.bale.values()], total = farms.clusters.reduce((v, c) => v + c.node.kg, 0), wet = bales.filter((b) => (b.facts.moisture ?? 0) > WET_AT_BUYING).length, lots = new Set(bales.flatMap((b) => b.lots.map((l) => l.id))).size;
  const most = Math.max(...farms.clusters.map((c) => c.node.kg));
  return <>
    <Part title="From field to lot"><Steps steps={[
      { title: "Grown", side: `${int(farms.farmer.size)} farmers`, children: <p>Each farmer grows leaf on a few hectares, in {int(farms.clusters.length)} clusters.</p> },
      { title: "Cured", children: <p>Picked leaf hangs in a heated barn until it is dry and golden, then it is pressed into bales.</p> },
      { title: "Bought", side: mt(total), status: wet ? "warn" : "good", children: <p>The station weighs, grades and checks every delivery. {int(wet)} of {int(bales.length)} came in wet, above {WET_AT_BUYING}% moisture.</p> },
      { title: "Put into lots", side: `${int(lots)} lots`, children: <p>Deliveries of one grade are joined into a green lot and sent to threshing.</p> },
    ]} /></Part>
    {!brief && <Part title="Clusters, by leaf sold"><ul className="-mx-1.5 grid">{[...farms.clusters].sort((a, b) => b.node.kg - a.node.kg).map((c) => { const n = c.farmers.filter((f) => f.wet).length, off = c.farmers.filter((f) => f.offGrade).length; return <Row key={c.node.id} name={c.node.label} value={mt(c.node.kg)} share={c.node.kg / most} status={n > c.farmers.length / 4 ? "warn" : "good"}
      note={n || off ? [n && `${int(n)} farmers with wet leaf`, off && `${int(off)} with off-grade`].filter(Boolean).join(", ") : "All dry and on grade"} onPick={() => go([c.node.id])} />; })}</ul></Part>}
    <CompareSeasons />
  </>;
}
/** Who is in a cluster, who to look at, and which lots their leaf went into. */
function ClusterInfo({ c, go, brief }: { c: Cluster; go: (p: string[]) => void; brief?: boolean }) {
  const by = [...c.farmers].sort((a, b) => b.node.kg - a.node.kg), most = by[0]?.node.kg ?? 1, look = by.filter((f) => f.status !== "good").sort((a, b) => Number(b.offGrade) - Number(a.offGrade) || b.wet - a.wet);
  const lots = new Map<string, number>(); for (const b of c.farmers.flatMap((f) => f.bales)) for (const l of b.lots) lots.set(l.label, (lots.get(l.label) ?? 0) + b.node.kg);
  const say = (f: Farmer) => (f.offGrade ? "Leaf in an off-grade lot" : f.wet ? `${int(f.wet)} of ${int(f.bales.length)} deliveries wet` : undefined);
  const list = (fs: Farmer[]) => <ul className="-mx-1.5 grid">{fs.map((f) => <Row key={f.node.id} name={f.node.label} value={mt(f.node.kg)} share={f.node.kg / most} status={f.status} note={say(f)} onPick={() => go([c.node.id, f.node.id])} />)}</ul>;
  return <>
    <Score id={c.node.id} />
    <CompareSeasons />
    {look.length > 0 && <Part title={`Look at first, ${int(look.length)} of ${int(c.farmers.length)} farmers`}>{list(look.slice(0, 3))}</Part>}
    {!brief && <Part title="Sold the most">{list(by.slice(0, 3))}</Part>}
    <Part title="Their leaf went into"><ul className="flex flex-wrap gap-1.5">{[...lots].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, v]) => <li key={l} className="rounded-full border border-line px-2 py-0.5 text-xs tabular-nums">{l} <span className="text-ink-2">{mt(v)}</span></li>)}{lots.size > 8 && <li className="px-1 py-0.5 text-xs text-ink-2">and {int(lots.size - 8)} more</li>}</ul></Part>
    <Key />
  </>;
}
/** A farmer's season as deliveries, in the order they were sold. */
function FarmerInfo({ c, f, go }: { c: Cluster; f: Farmer; go: (p: string[]) => void }) {
  return <>
    <Part title="All deliveries"><ol className="-mx-1.5 grid">{f.bales.map((b) => <li key={b.node.id}><button type="button" onClick={() => go([c.node.id, f.node.id, b.node.id])} className="group grid min-h-11 w-full grid-cols-[3.25rem_1fr_auto] items-center gap-x-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-surface-2">
      <span className="text-xs font-medium tabular-nums">{b.facts.bought ? day(b.facts.bought) : "No date"}</span>
      <span className="min-w-0"><span className="flex items-center gap-1.5 font-medium"><Dot status={b.status} />{b.node.label}</span><span className="block text-xs tabular-nums text-ink-2">{kg(b.node.kg)}{b.facts.moisture !== null && <>, <span className={b.facts.moisture > WET_AT_BUYING ? "text-warn" : undefined}>{pct(b.facts.moisture)} moisture</span></>}</span>
        <span className="block text-xs text-ink-2">{b.lots.length ? <>Into {b.lots.map((l) => l.label).join(", ")}{b.status === "bad" && <span className="text-bad">, off-grade</span>}</> : "Not in a lot yet"}</span></span>
      <ChevronRight className="size-4 text-ink-3 group-hover:text-ink" aria-hidden /></button></li>)}</ol></Part>
    <Score id={f.node.id} />
    <Key />
  </>;
}
const NAME: Record<TrackStep["stage"], string> = { Farm: "Grown", Buying: "Bought", Threshing: "Threshed", Ageing: "Ageing", Line: "Made", Market: "Sold" };
const WHERE: Partial<Record<JourneyStage["name"] | TrackStep["stage"], string>> = { Threshing: "Open in the threshing plant", Ageing: "Open in the warehouse" };
/** One delivery's whole journey, from the tracking records: what happened at each stop, and what was lost on the way. */
function BaleInfo({ b }: { b: Bale }) {
  const q = useApi<TrackView>(`/api/track?id=${encodeURIComponent(b.node.id)}`), v = q.data?.id === b.node.id ? q.data : undefined;
  if (q.error) return <p role="alert" className="text-bad">{q.error.message}</p>;
  if (!v) return <p role="status" className="text-ink-2">Loading the journey…</p>;
  return <>
    <Part title="The journey of this leaf"><Steps steps={v.steps.map((s): Step => ({
      title: NAME[s.stage], status: s.reached ? s.status : "neutral", side: s.when ? dayYear(s.when) : undefined,
      children: s.reached ? <>
        <p className="font-medium text-ink">{s.title}</p>
        <p className={tone(s.status)}>{s.statusLabel}</p>
        {s.stage !== "Farm" && s.stage !== "Buying" && s.inputKg !== null && s.outputKg !== null && s.lossPct !== null && <p className="flex flex-wrap items-center gap-1 tabular-nums">{mt(s.inputKg)} <ArrowRight className="size-3.5" aria-label="to" /> {mt(s.outputKg)}, {pct(s.lossPct)} lost</p>}
        {s.facts.filter((f) => !["Farmer", "Bought", "Loss", "Lot"].includes(f.label)).slice(0, 3).map((f) => <p key={f.label}><span className="text-ink-3">{f.label}:</span> {f.value}</p>)}
        {s.problem && <p className={cn("rounded-lg p-2 text-ink", s.status === "bad" ? "bg-bad-soft" : "bg-warn-soft")}>{s.problem.what}{s.problem.fixes[0] && <> <span className="font-medium">{s.problem.fixes[0]}</span></>}</p>}
        {s.place && WHERE[s.stage] && <Link href={placeHref({ at: s.place.at, item: s.place.path[0] ?? null, sub: s.place.path.slice(1).join("/") || null })} className="inline-flex min-h-8 w-fit items-center gap-1 font-medium text-accent hover:underline">{WHERE[s.stage]}<ChevronRight className="size-4" aria-hidden /></Link>}
      </> : <p>{s.title}</p>,
    }))} /></Part>
    {v.keptPer100 !== null && <p className="border-t border-line pt-2.5 text-pretty"><span className="font-semibold">{int(v.keptPer100)} kg of every 100 kg bought</span> is left so far. From threshing on, figures are for the whole lot this delivery joined.</p>}
  </>;
}

/** What the farms view is showing, explained at the level you are on. `brief` leaves out lists the side panel already draws. */
export function FarmInfo({ farms, at, go, brief }: { farms: Farms; at: string[]; go: (p: string[]) => void; brief?: boolean }) {
  const c = at[0] ? farms.cluster.get(at[0]) : undefined, f = at[1] ? farms.farmer.get(at[1]) : undefined, b = at[2] ? farms.bale.get(at[2]) : undefined;
  return <div className="grid gap-4 text-sm">{b ? <BaleInfo b={b} /> : f && c ? <FarmerInfo c={c} f={f} go={go} /> : c ? <ClusterInfo c={c} go={go} brief={brief} /> : <Overall farms={farms} go={go} brief={brief} />}</div>;
}
