"use client";
import { ChevronRight, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { GenealogyView, GraphNode } from "@/lib/contracts";
import { int, mt } from "@/lib/format";
import { traceFrom } from "@/lib/trace";

const SHOWN = 4;
const plural = (n: number, w: string) => `${int(n)} ${w}${n === 1 ? "" : "s"}`;
/** Everything on one item's trail, sorted into the steps leaf goes through. */
function trail(g: GenealogyView, id: string) {
  const { nodes: lit } = traceFrom(g.links, id), on = g.nodes.filter((n) => lit.has(n.id));
  const of = (k: GraphNode["kind"]) => on.filter((n) => n.kind === k);
  return { clusters: of("cluster"), farmers: of("farmer"), green: of("green"), processed: of("processed"), blends: of("blend") };
}
type Trail = ReturnType<typeof trail>;
/** The whole trail in one sentence. */
function say(n: GraphNode, t: Trail) {
  const lots = plural(t.green.length, "lot"), threshed = plural(t.processed.length, "lot"), blends = t.blends.map((b) => b.label).join(", ").replace(/, ([^,]*)$/, " and $1");
  if (n.kind === "blend") return `${plural(t.farmers.length, "farmer")} grew the leaf. We bought it in ${lots}, threshed it into ${threshed} and mixed those into ${n.label}.`;
  if (n.kind === "processed" || n.kind === "green") return `${plural(t.farmers.length, "farmer")} grew the leaf in ${n.label}.${blends ? ` It is used in ${blends}.` : ""}`;
  return `This leaf went into ${lots}${t.processed.length ? `, was threshed into ${threshed}` : ""}${blends ? ` and is used in ${blends}` : ""}.`;
}

interface Item { id: string; name: string; value: string; bad?: boolean }
function Step({ n, name, total, items, trace, onTrace }: { n: number; name: string; total: string; items: Item[]; trace: string; onTrace: (id: string) => void }) {
  const [all, setAll] = useState(false), list = all ? items : items.slice(0, items.length === SHOWN + 1 ? SHOWN + 1 : SHOWN), rest = items.length - list.length;
  return <li className="relative min-w-0 rounded-xl bg-surface-2 p-3">
    {n > 1 && <ChevronRight aria-hidden className="absolute -left-[1.125rem] top-3 size-5 text-ink-3 max-md:hidden" />}
    <h3 className="flex items-center gap-2 font-semibold"><span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs tabular-nums text-accent-ink">{n}</span>{name}</h3>
    <p className="mt-0.5 text-sm text-ink-2">{total}</p>
    <ul className="mt-1.5 grid max-h-48 gap-0.5 overflow-y-auto">{list.map((i) => <li key={i.id}><button type="button" aria-current={i.id === trace || undefined} onClick={() => onTrace(i.id)} className={cn("flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-sm", i.id === trace ? "bg-accent-soft font-semibold" : "hover:bg-surface")}>
      <span className="truncate">{i.name}</span><span className={cn("shrink-0 text-xs tabular-nums", i.bad ? "text-bad" : "text-ink-2")}>{i.value}</span></button></li>)}
      {(rest > 0 || all) && <li><Button variant="link" size="sm" onClick={() => setAll(!all)} className="px-2">{all ? "Show fewer" : `Show ${int(rest)} more`}</Button></li>}</ul>
  </li>;
}

/** Where leaf came from or went, as four numbered steps. Picking anything follows that instead. */
export function TraceSteps({ graph, trace, onTrace }: { graph: { data: GenealogyView | undefined; error: Error | null; refetch: () => unknown }; trace: string; onTrace: (id: string | null) => void }) {
  const data = graph.data, known = data?.nodes.find((n) => n.id === trace);
  const t = useMemo(() => (data && known ? trail(data, trace) : null), [data, known, trace]);
  const onward = known?.kind === "farmer" || known?.kind === "cluster" || known?.kind === "bale";
  // Lots give only part of their weight to a blend, so every weight here is what went into the blends on this trail: the steps add up.
  // A farmer's or cluster's leaf is mixed with others' in a lot, so on their trails the lot's weight would not be theirs and is left out.
  const on = new Set(t?.blends.map((b) => b.id)), threshedOn = new Set(t?.processed.map((n) => n.id));
  const used = (id: string) => data!.links.filter((l) => (l.from === id && on.has(l.to)) || (l.to === id && threshedOn.has(l.from))).reduce((v, l) => v + l.kg, 0);
  const lot = (n: GraphNode): Item => ({ id: n.id, name: n.label, value: n.offGrade ? "Off-grade" : "", bad: n.offGrade });
  const threshed = (n: GraphNode): Item => { const v = used(n.id); return onward || n.offGrade || !v ? lot(n) : { id: n.id, name: n.label, value: `${mt(v)} used` }; };
  const blend = (n: GraphNode): Item => { const v = used(n.id); return { id: n.id, name: n.label, value: onward ? "" : n.kg - v < 50 ? mt(n.kg) : `${mt(v)} of ${mt(n.kg)}` }; };
  const farm = (c: GraphNode): Item => ({ id: c.id, name: c.label.split(",")[0]!, value: plural(t!.farmers.filter((f) => f.clusterId === c.id).length, "farmer") });
  const steps = t && [
    { name: "Grown", total: known!.kind === "farmer" ? `By ${known!.label}` : plural(t.farmers.length, "farmer"), items: t.clusters.map(farm) },
    { name: "Bought", total: plural(t.green.length, "green lot"), items: t.green.map(lot) },
    { name: "Threshed", total: plural(t.processed.length, "processed lot"), items: t.processed.map(threshed) },
    { name: "Blended", total: plural(t.blends.length, "blend"), items: t.blends.map(blend) },
  ].filter((s) => s.items.length > 0);
  return <section aria-label="Trace" className="glass pointer-events-auto mx-auto flex w-full max-w-5xl flex-col gap-3 p-4 max-md:max-h-[58dvh] max-md:overflow-y-auto max-md:rounded-b-none">
    <header className="flex items-start gap-3"><div className="min-w-0 flex-1">
      <h2 className="text-lg font-semibold leading-tight">{known ? (onward ? `Where the leaf from ${known.label} went` : `Where ${known.label} came from`) : "Trace"}</h2>
      {t && <p className="text-pretty text-sm text-ink-2">{say(known!, t)}</p>}</div>
      <Button size="icon" variant="ghost" aria-label="Close the trace" onClick={() => onTrace(null)}><X className="size-5" aria-hidden /></Button></header>
    {graph.error ? <p role="alert">{graph.error.message}</p> : !data ? <Skeleton className="h-40" /> : !steps ? <p>There is no record called {trace}.</p>
      : <ol key={trace} className="grid gap-2 md:auto-cols-fr md:grid-flow-col md:gap-4">{steps.map((s, i) => <Step key={s.name} n={i + 1} {...s} trace={trace} onTrace={onTrace} />)}</ol>}
  </section>;
}
