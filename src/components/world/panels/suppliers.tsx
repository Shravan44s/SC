"use client";
import { StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { SupplierScore, SupplierView } from "@/lib/contracts";
import { int, mt, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, Meter, More, Section } from "./bits";

/** One supplier's score and what makes it up. */
function Card({ s, waste }: { s: SupplierScore; waste: number }) {
  return <article className="rounded-2xl border border-line bg-surface p-4">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-lg font-semibold leading-tight">{s.name}</h2><p className="text-sm text-ink-2">{s.id === s.clusterId ? `${int(s.deliveries)} deliveries` : `${s.id}, ${int(s.deliveries)} deliveries`}, {mt(s.kg)} bought</p></div><StatusPill status={s.status}>{s.statusLabel}</StatusPill></div>
    <p className="mt-3"><span className="text-4xl font-semibold tabular-nums tracking-tight">{int(s.score)}</span> <span className="text-sm text-ink-2">of 100</span></p>
    <p className="mt-2 text-pretty text-sm">{s.note}</p>
    <ul className="mt-3 grid gap-2 text-sm">{s.parts.map((p) => <li key={p.label}><div className="flex justify-between gap-3"><span>{p.label}</span><span className="tabular-nums text-ink-2">{int(p.points)} of {int(p.max)}</span></div>
      <Meter className="mt-1 h-1.5" value={p.points} max={p.max} status={p.points / p.max >= 0.75 ? "good" : p.points / p.max >= 0.5 ? "warn" : "bad"} /><p className="mt-0.5 text-xs text-ink-2">{p.detail}</p></li>)}</ul>
    {s.factoryWastePct !== null && <p className="mt-3 text-xs text-ink-2">Factory waste on batches that used this leaf: {pct(s.factoryWastePct)}, against {pct(waste)} across all leaf. Line problems cause most waste, so this is a hint, not part of the score.</p>}
  </article>;
}
function Rows({ list, at, pick }: { list: SupplierScore[]; at: string | null; pick: (s: SupplierScore) => void }) {
  return <ul className="grid">{list.map((s) => <li key={s.id}><button type="button" aria-pressed={s.id === at} onClick={() => pick(s)} aria-label={`${s.name}, score ${s.score}, ${s.statusLabel}`}
    className={cn("grid min-h-11 w-full grid-cols-[1fr_5rem_2rem] items-center gap-3 rounded-lg px-1.5 text-left hover:bg-surface-2", s.id === at && "bg-accent-soft")}>
    <span className="min-w-0 text-sm leading-tight"><span className="flex items-center gap-1.5 font-medium"><Dot status={s.status} /><span className="truncate">{s.name}</span></span><span className="block truncate text-xs text-ink-2">{s.status === "good" ? `${mt(s.kg)} bought` : s.note.split(". ")[0]}</span></span>
    <Meter value={s.score} max={100} status={s.status} /><span className="text-right text-sm tabular-nums">{int(s.score)}</span></button></li>)}</ul>;
}
/** Scorecard for clusters and farmers: dry, on-grade leaf that threshes well scores high. */
export function SuppliersPanel({ where, go }: PanelProps) {
  const query = useApi<SupplierView>("/api/suppliers");
  const [clusterId, farmerId] = pathOf(where);
  return <Body query={query}>{(d) => {
    const cluster = d.clusters.find((c) => c.id === clusterId) ?? null, farmer = d.farmers.find((f) => f.id === farmerId) ?? null;
    const farmers = cluster ? d.farmers.filter((f) => f.clusterId === cluster.id) : d.farmers;
    const weak = farmers.filter((f) => f.status !== "good"), strong = farmers.filter((f) => f.status === "good").sort((a, b) => b.score - a.score);
    const pickCluster = (c: SupplierScore) => go(withPath(where, c.id === clusterId && !farmerId ? [] : [c.id]));
    const pickFarmer = (f: SupplierScore) => go(withPath(where, f.id === farmerId ? [f.clusterId] : [f.clusterId, f.id]));
    const talk = farmers.filter((f) => f.status === "bad").length;
    return <>
      {farmer ? <Card s={farmer} waste={d.factoryWastePct} /> : cluster ? <Card s={cluster} waste={d.factoryWastePct} />
        : <Lead sub="Scored on dry leaf at buying, on-grade leaf, threshing loss and the grader's score. Pick a cluster or a farmer.">{talk ? `${talk} farmers need a talk before next season, and ${weak.length - talk} more are worth watching.` : `${weak.length} farmers are worth watching.`}</Lead>}
      <Section title="Clusters"><Rows list={d.clusters} at={clusterId ?? null} pick={pickCluster} /></Section>
      {weak.length > 0 && <Section title={`Farmers to talk to${cluster ? `, ${cluster.name.split(",")[0]}` : ""}`}><Rows list={weak} at={farmerId ?? null} pick={pickFarmer} /></Section>}
      {strong.length > 0 && <More label={`${strong.length} reliable farmers`}><Rows list={strong} at={farmerId ?? null} pick={pickFarmer} /></More>}
    </>;
  }}</Body>;
}
