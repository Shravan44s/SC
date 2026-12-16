"use client";
import { ChevronRight } from "lucide-react";
import { Sources, StatusPill } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Status } from "@/lib/contracts";
import { dayYear, int, kg, mt, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import { useFarms, validPath, WET_AT_BUYING, type Farms } from "@/scenes/explore/farms/data";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, mark, Section, TraceButton } from "./bits";

interface Row { id: string; label: string; kg: number; status: Status; note?: string }
/** Leaf by farmer or bale card, tallest first. One series, so no legend box: the section title names it, the key names the colours. */
function KgBars({ rows, selected, onPick }: { rows: Row[]; selected?: string; onPick?: (id: string) => void }) {
  const sorted = [...rows].sort((a, b) => b.kg - a.kg), most = Math.max(1, ...rows.map((r) => r.kg));
  return <div>
    <p className="mb-1 text-xs tabular-nums text-ink-3">{mt(most)}</p>
    <div className="flex h-28 items-end gap-0.5 border-b border-line-strong">{sorted.map((r) => {
      const say = `${r.label}, ${r.kg >= 10_000 ? mt(r.kg) : kg(r.kg)}${r.note ? `, ${r.note}` : ""}`;
      return <button key={r.id} type="button" title={say} aria-label={say} aria-pressed={selected === r.id} disabled={!onPick} onClick={() => onPick?.(r.id)}
        className={cn("group flex h-full min-w-1 max-w-6 flex-1 items-end rounded-t-[4px] focus-visible:outline-2", onPick && "cursor-pointer")}>
        <span className={cn("block w-full rounded-t-[4px] transition-opacity group-hover:opacity-80", mark(r.status), selected && selected !== r.id && "opacity-40")} style={{ height: `${Math.max(2, (r.kg / most) * 100)}%` }} />
      </button>;
    })}</div>
  </div>;
}
const KEY: [Status, string][] = [["good", "Dry, on grade"], ["warn", `Wet, above ${WET_AT_BUYING}%`], ["bad", "In an off-grade lot"]];
const Key = () => <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">{KEY.map(([s, l]) => <li key={l} className="flex items-center gap-1.5"><Dot status={s} />{l}</li>)}</ul>;
const note = (s: Status) => (s === "bad" ? "off-grade lot" : s === "warn" ? "wet leaf" : undefined);

/** Where you are in the farm records, as steps back up. */
function Trail({ farms, at, set }: { farms: Farms; at: string[]; set: (p: string[]) => void }) {
  if (!at.length) return null;
  const names = at.map((id) => farms.byId.get(id)?.label ?? id);
  return <nav aria-label="Farm records"><ol className="flex flex-wrap items-center gap-0.5 text-sm">
    <li><button type="button" onClick={() => set([])} className="rounded px-1 text-ink-2 hover:text-ink">All clusters</button></li>
    {names.map((n, i) => <li key={at[i]} className="flex items-center gap-0.5"><ChevronRight className="size-3.5 text-ink-3" aria-hidden />
      {i === at.length - 1 ? <span aria-current="location" className="px-1 font-medium">{n}</span> : <button type="button" onClick={() => set(at.slice(0, i + 1))} className="rounded px-1 text-ink-2 hover:text-ink">{n}</button>}</li>)}
  </ol></nav>;
}

/** Who grew it. Follows the drill path in the 3D explorer: clusters, a cluster's farmers, a farmer's bale cards, one bale. */
export function OriginPanel({ role, where, go }: PanelProps) {
  const { farms, query } = useFarms(role);
  const set = (p: string[]) => go(withPath(where, p));
  const follow = (id: string) => go({ at: "valley", trace: id });
  return <Body query={query}>{(d) => {
    if (!farms) return null;
    const at = validPath(farms, pathOf(where));
    const c = at[0] ? farms.cluster.get(at[0]) : undefined, f = at[1] ? farms.farmer.get(at[1]) : undefined, b = at[2] ? farms.bale.get(at[2]) : undefined;
    if (b && f) {
      const down = farms.downstream(b.node.id);
      return <>
        <Trail farms={farms} at={at} set={set} />
        <Lead sub={b.node.detail}>{b.node.label}: {kg(b.node.kg)} from {f.node.label}</Lead>
        <Section title="Where this leaf went"><ol className="grid gap-1.5">
          {(["green", "processed", "blend"] as const).flatMap((k) => down[k].map(({ node, kg: flow }) => <li key={node.id} className="flex items-baseline justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
            <span><span className="text-ink-3">{k === "green" ? "Green lot" : k === "processed" ? "Processed lot" : "Blend"} </span><span className="font-medium">{node.label}</span>{node.offGrade && <StatusPill status="bad">Off-grade</StatusPill>}<span className="block text-xs text-ink-2">{node.detail}</span></span>
            <span className="shrink-0 tabular-nums text-ink-2">{mt(flow)}</span></li>))}
          {!down.green.length && <li className="text-sm text-ink-2">Not yet in a lot.</li>}
        </ol></Section>
        <div><TraceButton onClick={() => follow(b.node.id)}>Follow this leaf</TraceButton></div>
      </>;
    }
    if (f && c) return <>
      <Trail farms={farms} at={at} set={set} />
      <Lead sub={`${f.node.detail} · ${int(f.bales.length)} bale cards${f.moisture !== null ? ` · ${pct(f.moisture)} moisture` : ""}`}>{f.node.label} sold {mt(f.node.kg)}</Lead>
      <Section title="Leaf by bale card. Pick one to open it.">
        <KgBars rows={f.bales.map((x) => ({ id: x.node.id, label: x.node.label, kg: x.node.kg, status: x.status, note: [x.facts.bought && `bought ${dayYear(x.facts.bought)}`, note(x.status)].filter(Boolean).join(", ") }))} onPick={(id) => set([c.node.id, f.node.id, id])} /><Key />
      </Section>
      <div><TraceButton onClick={() => follow(f.node.id)}>Follow this leaf</TraceButton></div>
    </>;
    if (c) return <>
      <Trail farms={farms} at={at} set={set} />
      <Lead sub={c.node.detail}>{c.node.label} sold {mt(c.node.kg)}</Lead>
      <Section title="Leaf by farmer. Pick one to see their bales.">
        <KgBars rows={c.farmers.map((x) => ({ id: x.node.id, label: x.node.label, kg: x.node.kg, status: x.status, note: note(x.status) }))} onPick={(id) => set([c.node.id, id])} /><Key />
      </Section>
      <div><TraceButton onClick={() => follow(c.node.id)}>Follow this leaf</TraceButton></div>
    </>;
    const most = Math.max(...farms.clusters.flatMap((x) => x.farmers.map((y) => y.node.kg)));
    return <>
      <div className="flex items-center gap-4"><svg viewBox="0 0 36 36" className="size-20 shrink-0 -rotate-90" aria-hidden><circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" strokeWidth="4" /><circle cx="18" cy="18" r="15" fill="none" stroke="var(--leaf)" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${d.coverage.pct} 100`} /></svg>
        <Lead sub={`${mt(d.coverage.totalKg - d.coverage.tracedKg)} was bought before farm records began.`}>{pct(d.coverage.pct)} of the leaf used can be traced to a farm</Lead></div>
      <Section title="One dot is one farmer. Pick one to see their bales."><ul className="grid gap-2">{farms.clusters.map((x) => <li key={x.node.id} className="rounded-xl border border-line bg-surface p-3">
        <button type="button" onClick={() => set([x.node.id])} className="flex w-full items-baseline justify-between gap-3 text-left"><span className="font-medium">{x.node.label}</span><span className="text-sm text-ink-2">{mt(x.node.kg)}</span></button>
        <div className="mt-2 flex flex-wrap items-center">{x.farmers.map((y) => <button key={y.node.id} type="button" title={`${y.node.label}, ${mt(y.node.kg)}`} aria-label={`${y.node.label}, ${mt(y.node.kg)}`} onClick={() => set([x.node.id, y.node.id])} className="group grid size-6 place-items-center rounded-full"><span className="rounded-full bg-leaf transition-transform group-hover:scale-125 group-hover:bg-accent" style={{ width: 6 + 13 * Math.sqrt(y.node.kg / most), height: 6 + 13 * Math.sqrt(y.node.kg / most) }} /></button>)}</div></li>)}</ul></Section>
      <div className="flex flex-wrap gap-2">{[...farms.byId.values()].filter((n) => n.kind === "blend").map((n) => <TraceButton key={n.id} onClick={() => follow(n.id)}>{n.label}</TraceButton>)}</div>
    </>;
  }}</Body>;
}

export function BoughtPanel({ role, overview, data, where, go }: PanelProps) {
  const k = overview!.kpis.find((x) => x.id === "procurement");
  const { farms } = useFarms(role);
  const picked = pathOf(where)[0] ?? null, c = picked ? farms?.cluster.get(picked) : undefined;
  return <div className="grid gap-5">
    {k && <div className="grid justify-items-start gap-2"><p className="text-4xl font-semibold tabular-nums tracking-tight">{k.display}</p><p className="text-ink-2">{k.label}. {k.detail}.</p><StatusPill status={k.status}>{k.statusLabel}</StatusPill></div>}
    <Section title="All crops on record, by cluster"><ul className="grid gap-2">{data.sites.filter((s) => s.kind === "cluster" && !s.summaryOnly).map((s) => <li key={s.id}><button type="button" aria-pressed={picked === s.id} onClick={() => go(withPath(where, picked === s.id ? [] : [s.id]))} className={cn("w-full rounded-xl border border-line bg-surface p-3 text-left hover:border-accent", picked === s.id && "border-accent")}>
      <span className="flex items-center justify-between gap-3 font-medium">{s.name}{s.status !== "good" && <StatusPill status={s.status}>Wet leaf</StatusPill>}</span><span className="mt-1 flex flex-wrap gap-x-4 text-sm text-ink-2">{s.stats.map((x) => <span key={x.label}>{x.label} <span className="font-medium text-ink">{x.value}</span></span>)}</span></button></li>)}</ul></Section>
    {c && <Section title={`Leaf bought from each farmer in ${c.node.label}`}>
      <KgBars rows={c.farmers.map((x) => ({ id: x.node.id, label: x.node.label, kg: x.node.kg, status: x.status, note: note(x.status) }))} selected={pathOf(where)[1]} onPick={(id) => go(withPath(where, [c.node.id, id]))} /><Key />
    </Section>}
    {k && <Sources sources={k.sources} />}
  </div>;
}
