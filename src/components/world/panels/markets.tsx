"use client";
import { ArrowLeft } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ExecutionView, Status } from "@/lib/contracts";
import { month, msticks, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import type { PanelProps } from "../panel";
import { Body, Lead } from "./bits";

const fill = (s: Status) => (s === "bad" ? "bg-bad-mark" : s === "warn" ? "bg-warn-mark" : s === "good" ? "bg-good-mark" : "bg-line-strong");
const said = (s: Status, label: string) => (s === "warn" ? "Slightly under" : label);

/**
 * Shipments against demand. With no region picked: the three regions. With one: its SKUs, shipped against
 * demand. Follows and sets the explorer's drill path (region, then SKU), so panel and scene stay together.
 */
export function ShippedPanel({ where, go, data }: PanelProps) {
  const query = useApi<ExecutionView>("/api/execution?days=30");
  const path = pathOf(where), to = (p: string[]) => go(withPath(where, p));
  return <Body query={query}>{(d) => {
    const site = data.sites.find((s) => s.kind === "market" && s.id === path[0]);
    const region = site && d.markets.find((m) => m.name === site.name);
    if (!site || !region) {
      const worst = [...d.markets].sort((a, b) => a.attainmentPct - b.attainmentPct)[0], max = Math.max(...d.markets.map((m) => m.plan));
      return <>
        {worst && <Lead sub={`Shipments against demand, ${month(d.marketMonth)}.`}>{worst.name} got {pct(worst.attainmentPct)} of what it asked for</Lead>}
        <ul className="grid grid-cols-3 gap-2">{d.markets.map((m) => { const id = data.sites.find((s) => s.name === m.name)?.id ?? null; return <li key={m.id}><button type="button" disabled={!id} onClick={() => id && to([id])} className="grid w-full justify-items-center gap-2 rounded-xl border border-transparent p-2 hover:bg-surface-2">
          <span className="text-xl font-semibold tabular-nums">{pct(m.attainmentPct, 0)}</span>
          <span aria-hidden className="flex h-40 w-full max-w-16 items-end"><span className="relative block w-full rounded-lg border-2 border-ink" style={{ height: `${(m.plan / max) * 100}%` }}><span className={cn("absolute inset-x-0.5 bottom-0.5 rounded", fill(m.status))} style={{ height: `calc(${Math.min(100, m.attainmentPct)}% - 4px)` }} /></span></span>
          <span className="text-center text-sm font-medium leading-tight">{m.name.replace("Brazil ", "")}</span><span className="text-center text-xs text-ink-2">{msticks(m.actual)} of {msticks(m.plan)}</span><StatusPill status={m.status}>{said(m.status, m.statusLabel)}</StatusPill></button></li>; })}</ul>
        <p className="text-xs text-ink-2">Sticks shipped. The outline is demand. Pick a region to see its SKUs.</p>
      </>;
    }
    const skus = d.marketSkus.filter((s) => s.market === region.name).sort((a, b) => b.plan - a.plan), max = Math.max(...skus.map((s) => Math.max(s.plan, s.actual)), 1e-9);
    const worst = [...skus].sort((a, b) => a.attainmentPct - b.attainmentPct)[0];
    return <>
      <button type="button" onClick={() => to([])} className="-ml-2 -mb-2 flex min-h-9 items-center gap-1.5 self-start rounded-control px-2 text-sm text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden />All regions</button>
      <Lead sub={`${msticks(region.actual)} of ${msticks(region.plan)} sticks shipped, ${month(d.marketMonth)}.`}>{region.name} got {pct(region.attainmentPct)} of its demand{worst && worst.status !== "good" ? `. ${worst.name} fell shortest` : ""}</Lead>
      <ul className="grid gap-2" aria-label={`SKUs shipped to ${region.name}`}>{skus.map((s) => { const on = path[1] === s.skuId; return <li key={s.skuId}>
        <button type="button" aria-pressed={on} onClick={() => to(on ? [site.id] : [site.id, s.skuId])} className={cn("w-full rounded-xl border border-transparent p-2 text-left hover:bg-surface-2", on && "border-accent bg-surface")}>
          <span className="mb-1 flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{s.name}</span><span className="tabular-nums">{pct(s.attainmentPct)}</span></span>
          <span aria-hidden className="relative block h-5"><span className="absolute inset-y-0 left-0 rounded-md border-2 border-ink" style={{ width: `${(s.plan / max) * 100}%` }} /><span className={cn("absolute inset-y-[3px] left-[3px] rounded", fill(s.status))} style={{ width: `calc(${(s.actual / max) * 100}% - 6px)` }} /></span>
          <span className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-2"><span className="tabular-nums">{msticks(s.actual)} of {msticks(s.plan)} · {s.blend.name}</span><StatusPill status={s.status}>{said(s.status, s.statusLabel)}</StatusPill></span>
        </button></li>; })}</ul>
      <p className="text-xs text-ink-2">Sticks shipped. The outline is demand. Pick a SKU to open its pallet.</p>
    </>;
  }}</Body>;
}
