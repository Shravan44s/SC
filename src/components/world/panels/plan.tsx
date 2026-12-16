"use client";
import { StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ExecutionView } from "@/lib/contracts";
import { day, dec1, month, msticks, pct } from "@/lib/format";
import type { PanelProps } from "../panel";
import { pathOf, withPath } from "@/lib/places";
import { Body, Lead, Meter, More, Section } from "./bits";

/** From plan to actual, one step per cause. */
export function PlanPanel({ where, go }: PanelProps) {
  const query = useApi<ExecutionView>("/api/execution?days=30"), line = pathOf(where)[0] ?? null;
  // A step or line opens that line in the 3D view; picking the open one again steps back out.
  const drill = (id: string) => go(withPath(where, id === line ? [] : [id]));
  return <Body query={query}>{(d) => {
    const causes = d.causes.filter((c) => c.points >= 0.05), floor = Math.min(80, Math.floor(d.factory.attainmentPct / 10) * 10 - 10), x = (v: number) => ((v - floor) / (100 - floor)) * 100;
    const steps = causes.map((c, i) => { const before = causes.slice(0, i).reduce((v, p) => v - p.points, 100); return { ...c, left: before - c.points, width: c.points }; });
    return <>
      <Lead sub={`${msticks(d.factory.actual)} of ${msticks(d.factory.plan)} sticks made, ${day(d.from)} to ${day(d.to)}.`}>{d.factory.name} made {pct(d.factory.attainmentPct)} of plan{causes[0] && `. ${causes[0].label} cost the most`}.</Lead>
      <ol className="grid gap-3"><li><p className="mb-1 flex justify-between text-sm"><span>Plan</span><span className="tabular-nums">100%</span></p><div aria-hidden className="h-6 rounded-md bg-line-strong" /></li>
        {steps.map((s) => <li key={s.id}><button type="button" disabled={!s.lineId} aria-pressed={!!s.lineId && s.lineId === line} onClick={() => s.lineId && drill(s.lineId)} className={cn("w-full cursor-default rounded-lg text-left", s.lineId && "cursor-pointer hover:bg-surface-2", s.lineId && s.lineId === line && "bg-accent-soft")}><span className="mb-1 flex justify-between gap-3 text-sm"><span className="font-medium">{s.label}</span><span className="tabular-nums">−{dec1(s.points)} pts</span></span><span aria-hidden className="relative block h-6 rounded-md bg-surface-2"><span className="absolute inset-y-0 rounded-md bg-bad-mark" style={{ left: `${x(s.left)}%`, width: `${x(s.left + s.width) - x(s.left)}%` }} /></span><span className="mt-1 block text-xs text-ink-2">{s.detail}</span></button></li>)}
        <li><p className="mb-1 flex justify-between text-sm font-medium"><span>Made</span><span className="tabular-nums">{pct(d.factory.attainmentPct)}</span></p><div aria-hidden className="h-6 rounded-md bg-surface-2"><div className="h-full rounded-md bg-accent" style={{ width: `${x(d.factory.attainmentPct)}%` }} /></div></li></ol>
      <p className="-mt-2 text-xs text-ink-2">Bars start at {floor}% of plan.</p>
      <Section title="Made against plan, by line"><ul className="grid gap-1">{d.lines.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === line} onClick={() => drill(l.id)} className={cn("w-full rounded-lg border border-transparent p-2 text-left hover:bg-surface-2", l.id === line && "border-line bg-surface")}>
        <span className="mb-1.5 flex items-center justify-between gap-2 text-sm"><span className="font-medium">{l.name}</span><span className="flex items-center gap-2 tabular-nums">{pct(l.attainmentPct)}<StatusPill status={l.status}>{l.statusLabel}</StatusPill></span></span>
        <Meter value={l.attainmentPct} max={Math.max(100, ...d.lines.map((x) => x.attainmentPct))} ticks={[100]} status={l.status} /><span className="mt-1 block text-xs text-ink-2">{msticks(l.actual)} of {msticks(l.plan)} sticks</span></button></li>)}</ul></Section>
      <More label="The explanation"><p className="text-pretty text-sm">{d.narrative.text}</p><p className="mt-2 text-xs text-ink-3">{d.narrative.by === "ai" ? "Written by AI from these figures." : "AI not connected. Written from the platform's own figures."}</p></More>
    </>;
  }}</Body>;
}
/** Shipments against demand by region. The outline is demand. */
export function ShippedPanel({ where, go, data }: PanelProps) {
  const query = useApi<ExecutionView>("/api/execution?days=30");
  return <Body query={query}>{(d) => {
    const worst = [...d.markets].sort((a, b) => a.attainmentPct - b.attainmentPct)[0], max = Math.max(...d.markets.map((m) => m.plan));
    return <>
      {worst && <Lead sub={`Shipments against demand, ${month(d.marketMonth)}.`}>{worst.name} got {pct(worst.attainmentPct)} of what it asked for</Lead>}
      <ul className="grid grid-cols-3 gap-2">{d.markets.map((m) => { const id = data.sites.find((s) => s.name === m.name)?.id ?? null; return <li key={m.id}><button type="button" aria-pressed={where.item === id} onClick={() => go({ ...where, item: where.item === id ? null : id })} className={cn("grid w-full justify-items-center gap-2 rounded-xl border border-transparent p-2 hover:bg-surface-2", where.item === id && "border-accent bg-surface")}>
        <span className="text-xl font-semibold tabular-nums">{pct(m.attainmentPct, 0)}</span>
        <span aria-hidden className="flex h-40 w-full max-w-16 items-end"><span className="relative block w-full rounded-lg border-2 border-ink" style={{ height: `${(m.plan / max) * 100}%` }}><span className={cn("absolute inset-x-0.5 bottom-0.5 rounded", m.status === "bad" ? "bg-bad-mark" : m.status === "warn" ? "bg-warn-mark" : "bg-good-mark")} style={{ height: `calc(${Math.min(100, m.attainmentPct)}% - 4px)` }} /></span></span>
        <span className="text-center text-sm font-medium leading-tight">{m.name.replace("Brazil ", "")}</span><span className="text-center text-xs text-ink-2">{msticks(m.actual)} of {msticks(m.plan)}</span><StatusPill status={m.status}>{m.status === "warn" ? "Slightly under" : m.statusLabel}</StatusPill></button></li>; })}</ul>
      <p className="text-xs text-ink-2">Sticks shipped. The outline is demand.</p>
    </>;
  }}</Body>;
}
