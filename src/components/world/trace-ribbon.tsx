"use client";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { GenealogyView, GraphNode } from "@/lib/contracts";
import { int, mt } from "@/lib/format";
import { traceFrom } from "@/lib/trace";

const H = 100, GAP = 3.2, X_AT = [0, 37, 68, 100] as const;
interface Box { id: string; y: number; h: number; /** Weight passed on along this trail. */ out: number; inn: number; inY: number; outY: number; node: GraphNode }
interface Band { key: string; d: string; from: string; to: string }

/** Lays the trail out left to right: clusters, green lots, processed lots, blends. Height is weight, on one scale. */
function layout(g: GenealogyView, id: string) {
  const { nodes: lit } = traceFrom(g.links, id);
  const node = new Map(g.nodes.map((n) => [n.id, n])), links = g.links.filter((l) => lit.has(l.from) && lit.has(l.to));
  const flows = new Map<string, { from: string; to: string; kg: number }>();
  const add = (from: string, to: string, kg: number) => { const k = `${from}>${to}`, f = flows.get(k); if (f) f.kg += kg; else flows.set(k, { from, to, kg }); };
  for (const l of links) {
    const a = node.get(l.from)!, b = node.get(l.to)!;
    if (a.kind === "bale") { if (a.clusterId) add(a.clusterId, l.to, l.kg); } else if (b.kind !== "farmer" && b.kind !== "bale") add(l.from, l.to, l.kg);
  }
  const kinds = ["cluster", "green", "processed", "blend"] as const, all = [...flows.values()];
  const size = (n: string) => Math.max(all.filter((f) => f.from === n).reduce((a, f) => a + f.kg, 0), all.filter((f) => f.to === n).reduce((a, f) => a + f.kg, 0));
  const clusterOf = (n: string): string => { const i = all.filter((f) => f.to === n).sort((a, b) => b.kg - a.kg)[0]; return i ? clusterOf(i.from) : n; };
  const cols = kinds.map((k) => [...new Set(all.flatMap((f) => [f.from, f.to]))].filter((n) => node.get(n)!.kind === k).sort((a, b) => clusterOf(a).localeCompare(clusterOf(b)) || a.localeCompare(b)));
  const gaps = cols.map((c, i) => (i === 1 ? Math.min(GAP, 24 / Math.max(1, c.length)) : GAP * 1.6));
  const scale = Math.min(...cols.map((c, i) => (c.length ? (H - gaps[i]! * (c.length - 1)) / c.reduce((a, n) => a + size(n), 0) : Infinity)));
  const box = new Map<string, Box>();
  cols.forEach((c, i) => {
    let y = (H - c.reduce((a, n) => a + size(n) * scale, 0) - gaps[i]! * (c.length - 1)) / 2;
    for (const n of c) { const h = size(n) * scale; box.set(n, { id: n, y, h, out: all.filter((f) => f.from === n).reduce((a, f) => a + f.kg, 0), inn: all.filter((f) => f.to === n).reduce((a, f) => a + f.kg, 0), inY: y, outY: y, node: node.get(n)! }); y += h + gaps[i]!; }
  });
  const col = (n: string) => kinds.indexOf(node.get(n)!.kind as (typeof kinds)[number]);
  const bands = all.sort((a, b) => box.get(a.to)!.y - box.get(b.to)!.y || box.get(a.from)!.y - box.get(b.from)!.y).map((f): Band => {
    const a = box.get(f.from)!, b = box.get(f.to)!, h = f.kg * scale, x0 = X_AT[col(f.from)]!, x1 = X_AT[col(f.to)]!, m = (x0 + x1) / 2, y0 = a.outY, y1 = b.inY;
    a.outY += h; b.inY += h;
    return { key: `${f.from}>${f.to}`, from: f.from, to: f.to, d: `M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}L${x1} ${y1 + h}C${m} ${y1 + h} ${m} ${y0 + h} ${x0} ${y0 + h}Z` };
  });
  return { lit, bands, cols: cols.map((c) => c.map((n) => box.get(n)!)), farmers: g.nodes.filter((n) => n.kind === "farmer" && lit.has(n.id)) };
}
const plural = (n: number, w: string) => `${int(n)} ${w}${n === 1 ? "" : "s"}`;

/** Genealogy as one readable picture: where leaf came from, left to right. Every piece can be picked to narrow the trail. */
export function TraceRibbon({ graph, trace, onTrace }: { graph: { data: GenealogyView | undefined; error: Error | null; refetch: () => unknown }; trace: string; onTrace: (id: string | null) => void }) {
  const [hover, setHover] = useState<string | null>(null), [cluster, setCluster] = useState<string | null>(null);
  const data = graph.data, known = data?.nodes.find((n) => n.id === trace);
  const map = useMemo(() => (data && known ? layout(data, trace) : null), [data, known, trace]);
  const near = useMemo(() => (hover && data ? traceFrom(data.links, hover).nodes : null), [hover, data]);
  const title = (n: GraphNode) => (n.kind === "cluster" ? n.label.split(",")[0]! : n.label);
  return <section aria-label="Trace" className="glass pointer-events-auto flex flex-col gap-3 p-4 max-md:max-h-[58dvh] max-md:overflow-y-auto max-md:rounded-b-none">
    <header className="flex flex-wrap items-start gap-x-4 gap-y-2"><div className="min-w-0 flex-1">
      <h2 className="text-lg font-semibold leading-tight">{known ? `Where ${known.label} ${known.kind === "farmer" || known.kind === "cluster" || known.kind === "bale" ? "went" : "came from"}` : "Trace"}</h2>
      {map && <p className="text-sm text-ink-2">{[map.cols[2]!.length && plural(map.cols[2]!.length, "processed lot"), map.cols[1]!.length && plural(map.cols[1]!.length, "green lot"), map.farmers.length && plural(map.farmers.length, "farmer"), map.cols[0]!.length && plural(map.cols[0]!.length, "cluster")].filter(Boolean).join(", ")}</p>}</div>
      <div className="flex items-center gap-1" role="group" aria-label="Blend to trace">{data?.nodes.filter((n) => n.kind === "blend").map((b) => <Button key={b.id} size="sm" variant={trace === b.id ? "primary" : "ghost"} aria-pressed={trace === b.id} onClick={() => onTrace(b.id)}>{b.label}</Button>)}
        <Button size="icon" variant="ghost" aria-label="Close the trace" onClick={() => onTrace(null)}><X className="size-5" aria-hidden /></Button></div></header>
    {graph.error ? <p role="alert">{graph.error.message}</p> : !data ? <Skeleton className="h-52" /> : !map ? <p>There is no record called {trace}.</p> : <>
      <div className="grid grid-cols-[37fr_31fr_32fr] pr-32 text-xs font-medium text-ink-2" aria-hidden><span>Farm clusters</span><span>Green lots</span><span>Processed lots, weight allocated</span></div>
      <div className="relative h-[clamp(11rem,30dvh,19rem)]">
        <div className="absolute inset-y-0 left-0 right-32"><svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>{map.bands.map((b) => <path key={b.key} d={b.d} fill="var(--leaf)" className="transition-opacity" opacity={near ? (near.has(b.from) && near.has(b.to) ? 0.85 : 0.1) : 0.42} />)}</svg>
          {map.cols.map((c, i) => c.map((b) => { const wide = i !== 1; return <button key={b.id} type="button" aria-label={`${b.node.label}, ${mt(b.node.kg)}. ${b.node.detail}`} title={`${b.node.label}, ${mt(b.node.kg)}`} aria-expanded={i === 0 ? cluster === b.id : undefined}
            onClick={() => (i === 0 ? setCluster(cluster === b.id ? null : b.id) : onTrace(b.id))} onPointerEnter={() => setHover(b.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(b.id)} onBlur={() => setHover(null)}
            className={cn("group absolute flex items-center text-left transition-opacity", near && !near.has(b.id) && "opacity-30")} style={{ left: `${X_AT[i]}%`, top: `${b.y}%`, height: `${Math.max(b.h, 1.5)}%`, minHeight: 6 }}>
            <span className={cn("h-full w-2 shrink-0 rounded-sm bg-leaf group-hover:bg-accent", trace === b.id && "bg-accent", b.node.offGrade && "bg-line-strong")} />
            {wide && <span className="ml-2 whitespace-nowrap rounded-md bg-surface/85 px-1.5 py-0.5 text-sm leading-tight"><span className="block font-semibold">{title(b.node)}</span><span className="block text-xs text-ink-2">{i === 0 ? plural(map.farmers.filter((f) => f.clusterId === b.id).length, "farmer") : b.node.offGrade ? "Off-grade" : i === 3 && trace !== b.id ? `${mt(b.inn)} of ${mt(b.node.kg)}` : mt(b.out || b.node.kg)}</span></span>}</button>; }))}</div>
      </div>
      {cluster && <div><p className="mb-1.5 text-sm text-ink-2">Farmers in this trail. Pick one to follow only their leaf.</p><ul className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">{map.farmers.filter((f) => f.clusterId === cluster).map((f) => <li key={f.id}><button type="button" onClick={() => { onTrace(f.id); setCluster(null); }} className="min-h-9 rounded-full border border-line bg-surface px-3 text-sm hover:border-accent">{f.label}</button></li>)}</ul></div>}
    </>}
  </section>;
}
