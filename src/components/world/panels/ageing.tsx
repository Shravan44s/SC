"use client";
import { ArrowRight, CalendarClock, HandCoins, Shuffle, Timer, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { StatusPill } from "@/components/ui";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ActionKind, AgeingView, LotAgeing, ShelfLot } from "@/lib/contracts";
import { day, dec2, int, mt, usd } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import { aisleOf, aislesOf, readPath, type Aisle } from "@/scenes/explore/warehouse/aisles";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, More, Section, TraceButton, mark } from "./bits";

const ICON: Partial<Record<ActionKind, LucideIcon>> = { use_first: Timer, transfer: Shuffle, other_blend: Shuffle, sell: HandCoins };
const ms = (d: string) => Date.parse(d);

/** One lot's life on a shared time axis: the ageing window, and when the plan uses the leaf. Use after the window closes is hatched. */
function WindowBar({ lot, from, to }: { lot: LotAgeing; from: number; to: number }) {
  const x = (d: string) => Math.min(100, Math.max(0, ((ms(d) - from) / (to - from)) * 100));
  const open = x(lot.windowOpens!), close = x(lot.windowCloses!), s = lot.plannedFrom && x(lot.plannedFrom), e = lot.plannedTo && x(lot.plannedTo);
  return <div aria-hidden className="relative h-5">
    <div className={cn("absolute inset-y-1 rounded-full opacity-35", mark(lot.status))} style={{ left: `${open}%`, width: `${close - open}%` }} />
    {typeof s === "number" && typeof e === "number" && s < close && <div className="absolute inset-y-[0.4rem] rounded-full bg-ink" style={{ left: `${s}%`, width: `${Math.max(1.5, Math.min(e, Math.max(s, close)) - s)}%` }} />}
    {typeof s === "number" && typeof e === "number" && e > close && <div className="absolute inset-y-1 rounded-r-full border border-bad-mark" style={{ left: `${Math.max(s, close)}%`, width: `${e - Math.max(s, close)}%`, background: "repeating-linear-gradient(135deg, var(--bad-mark) 0 2px, transparent 2px 5px)" }} />}
    <span className={cn("absolute inset-y-0 w-0.5 rounded", mark(lot.status))} style={{ left: `calc(${close}% - 1px)` }} />
  </div>;
}
const spoken = (l: LotAgeing) => `${l.id}, ${mt(l.currentKg)}, ${l.gradeName}. ${l.statusLabel}. Window closes ${l.windowCloses ? day(l.windowCloses) : "not set"}.${l.plannedTo ? ` Planned use ends ${day(l.plannedTo)}.` : " No planned use."}`;

function Detail({ lot, shelf, role, go }: { lot: LotAgeing; shelf: ShelfLot | undefined; role: PanelProps["role"]; go: PanelProps["go"] }) {
  const Icon = ICON[lot.action] ?? CalendarClock, moved = lot.proposedTo && lot.plannedTo && lot.proposedTo !== lot.plannedTo;
  return <article className="rounded-2xl border border-line bg-surface p-4">
    <div className="flex items-start gap-3"><span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", lot.status === "bad" ? "bg-bad-soft text-bad" : lot.status === "warn" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent")}><Icon className="size-5" aria-hidden /></span>
      <div className="min-w-0"><h2 className="text-lg font-semibold leading-tight">{lot.actionLabel}</h2><p className="text-sm text-ink-2">{lot.id}, {mt(lot.currentKg)} of {lot.gradeName.toLowerCase()}, worth {usd(lot.valueUsd)}</p></div></div>
    {lot.daysLeft !== null && <div className="mt-4 flex items-end justify-between gap-3"><p><span className="text-4xl font-semibold tabular-nums tracking-tight">{int(lot.daysLeft)}</span> <span className="text-sm text-ink-2">days until the window closes</span></p><StatusPill status={lot.status}>{lot.statusLabel}</StatusPill></div>}
    {moved && <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl bg-surface-2 p-3 text-sm"><p><span className="block text-ink-2">Plan today ends</span><span className="font-semibold">{day(lot.plannedTo!)}</span></p><ArrowRight className="size-4 text-ink-3" aria-hidden /><p><span className="block text-ink-2">Proposed</span><span className="font-semibold">{day(lot.proposedTo!)}</span></p></div>}
    <p className="mt-3 text-pretty text-sm">{lot.reason}</p>
    {lot.market && lot.action === "sell" && <p className="mt-2 text-sm"><span className="text-ink-2">Outlet:</span> {lot.market.name}, about {usd(lot.market.valueUsd)}</p>}
    {shelf && <div className="mt-3"><ShelfWhatIf s={shelf} /></div>}
    {lot.score !== null && <div className="mt-2"><More label={`Risk score ${int(lot.score)} of 100`}><ul className="grid gap-2 text-sm">{lot.parts.map((p) => <li key={p.label}><div className="flex justify-between gap-3"><span>{p.label}</span><span className="tabular-nums text-ink-2">{int(p.points)} of {int(p.max)}</span></div><div aria-hidden className="mt-1 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: `${(p.points / p.max) * 100}%` }} /></div><p className="mt-0.5 text-xs text-ink-2">{p.detail}</p></li>)}</ul></More></div>}
    {can(role, "genealogy") && <div className="mt-2"><TraceButton onClick={() => go({ at: "valley", trace: lot.id })}>Where it came from</TraceButton></div>}
  </article>;
}
/** Days left in the window for each lot in one aisle, longest bar is the most time. Click a bar to pick the lot. */
function AisleChart({ aisle, lotId, pickLot }: { aisle: Aisle; lotId: string | null; pickLot: (id: string) => void }) {
  const max = Math.max(1, ...aisle.lots.map((l) => Math.abs(l.daysLeft ?? 0)));
  return <ul className="grid gap-1">{aisle.lots.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === lotId} onClick={() => pickLot(l.id)} aria-label={`${l.id}, ${l.daysLeft === null ? l.statusLabel : `${int(l.daysLeft)} days left`}`}
    className={cn("grid min-h-9 w-full grid-cols-[4.2rem_1fr_4.5rem] items-center gap-2 rounded-lg px-1.5 text-left text-sm hover:bg-surface-2", l.id === lotId && "bg-accent-soft")}>
    <span className="font-medium">{l.id}</span>
    <span aria-hidden className="h-3 rounded-full bg-line">{l.daysLeft !== null && <span className={cn("block h-full rounded-full", mark(l.status))} style={{ width: `${Math.max(2, (Math.max(0, l.daysLeft) / max) * 100)}%` }} />}</span>
    <span className="text-right text-xs tabular-nums text-ink-2">{l.daysLeft === null ? "Not started" : l.daysLeft < 0 ? "Closed" : `${int(l.daysLeft)} days`}</span></button></li>)}</ul>;
}
export function AgeingPanel({ role, where, go }: PanelProps) {
  const query = useApi<AgeingView>("/api/ageing");
  const top = useRef<HTMLDivElement>(null);
  const lots = query.data?.lots, at = readPath(lots ?? [], pathOf(where));
  useEffect(() => { top.current?.scrollIntoView({ block: "nearest" }); }, [at.lotId]);
  return <Body query={query}>{(d) => {
    const aisles = aislesOf(d.lots), aisle = aisles.find((a) => a.id === at.aisleId) ?? null;
    // Lot rows set aisle and lot together; picking the open lot again steps back to its aisle.
    const pickLot = (l: LotAgeing) => go(withPath(where, l.id === at.lotId ? [aisleOf(l)] : [aisleOf(l), l.id]));
    const pickAisle = (id: string) => go(withPath(where, id === at.aisleId ? [] : [id]));
    const ageing = d.lots.filter((l) => l.windowOpens && l.windowCloses), act = ageing.filter((l) => l.action !== "hold"), fine = ageing.filter((l) => l.action === "hold"), green = d.lots.filter((l) => l.kind === "green");
    const chosen = d.lots.find((l) => l.id === at.lotId) ?? null;
    const from = ms(query.data!.lots.reduce((a, l) => (l.windowOpens && l.windowOpens < a ? l.windowOpens : a), "9999")), to = Math.max(...ageing.map((l) => ms(l.windowCloses!)));
    const now = Date.UTC(2026, 11, 16), start = Math.max(from, now - 45 * 864e5), nowAt = ((now - start) / (to - start)) * 100;
    const months = Array.from({ length: 12 }, (_, i) => Date.UTC(2026, 11 + i, 1)).filter((t) => t > now + 35 * 864e5 && t < to);
    const rows = (lots: LotAgeing[]) => <ul className="grid">{lots.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === at.lotId} aria-label={spoken(l)} onClick={() => pickLot(l)} className={cn("grid min-h-11 w-full grid-cols-[4.2rem_1fr] items-center gap-2 rounded-lg px-1.5 text-left hover:bg-surface-2", l.id === at.lotId && "bg-accent-soft")}>
      <span className="text-sm leading-tight"><span className="block font-medium">{l.id}</span><span className="block text-xs text-ink-2">{mt(l.currentKg)}</span></span><WindowBar lot={l} from={start} to={to} /></button></li>)}</ul>;
    return <>
      <div ref={top} className="grid gap-4">{chosen ? <Detail lot={chosen} shelf={d.shelf.find((x) => x.id === chosen.id)} role={role} go={go} /> : aisle ? <Lead sub={`${aisle.warehouse}. Pick a lot here or in the rack.`}>{aisle.label} holds {mt(aisle.kg)}{aisle.atRiskKg ? `, ${mt(aisle.atRiskKg)} of it at high risk.` : ", none of it at high risk."}</Lead>
        : <Lead sub="Pick an aisle or a lot, here or in the racks.">{d.atRiskKg ? `${mt(d.atRiskKg)} could pass its best. It is worth ${usd(d.atRiskUsd)}.` : "All leaf is inside its window."}</Lead>}</div>
      <Section title="Aisles"><ul className="flex flex-wrap gap-1.5">{aisles.map((a) => <li key={a.id}><button type="button" aria-pressed={a.id === at.aisleId} onClick={() => pickAisle(a.id)}
        className={cn("flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm hover:bg-surface-2", a.id === at.aisleId && "border-accent bg-accent-soft")}><Dot status={a.status} />{a.id === "R" ? a.label : a.id}<span className="text-xs text-ink-2">{mt(a.kg)}</span></button></li>)}</ul></Section>
      {aisle && <Section title={`Days left in the window, ${aisle.id === "R" ? aisle.label.toLowerCase() : `aisle ${aisle.id}`}`}><AisleChart aisle={aisle} lotId={at.lotId} pickLot={(id) => pickLot(aisle.lots.find((l) => l.id === id)!)} /></Section>}
      {!chosen && !aisle && d.shelf.length > 0 && <Section title="Sell before shelf life"><ShelfList shelf={d.shelf} pick={(id) => pickLot(d.lots.find((l) => l.id === id)!)} /></Section>}
      <Section title="Needs a move">{<div className="relative">
        <div aria-hidden className="relative ml-[4.7rem] mr-1.5 h-5 text-[0.6875rem] text-ink-2"><span className="absolute -translate-x-1/2 font-medium text-ink" style={{ left: `${nowAt}%` }}>Today</span>{months.filter((_, i) => i % 2 === 0).map((m) => <span key={m} className="absolute -translate-x-1/2" style={{ left: `${((m - start) / (to - start)) * 100}%` }}>{new Date(m).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</span>)}</div>
        <div aria-hidden className="pointer-events-none absolute bottom-0 left-[4.7rem] right-1.5 top-5"><span className="absolute inset-y-0 w-px bg-ink-3" style={{ left: `${nowAt}%` }} /></div>{rows(act)}</div>}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2"><li className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-4 rounded-full bg-good-mark opacity-35" />Ageing window</li><li className="flex items-center gap-1.5"><span aria-hidden className="h-1.5 w-4 rounded-full bg-ink" />Planned use</li><li className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-4 rounded-sm border border-bad-mark" style={{ background: "repeating-linear-gradient(135deg, var(--bad-mark) 0 2px, transparent 2px 5px)" }} />Used too late</li></ul></Section>
      {fine.length > 0 && <More label={`${fine.length} lots on track`}>{rows(fine)}</More>}
      {green.length > 0 && <p className="text-sm text-ink-2">{green.length} green lots, {mt(green.reduce((a, l) => a + l.currentKg, 0))}, wait for threshing before they start to age.</p>}
    </>;
  }}</Body>;
}

/** Leaf left in the lot when its window closes, on today's plan and if the lot is used first, with what each outlet pays for the rest. */
function ShelfWhatIf({ s }: { s: ShelfLot }) {
  const w = (kg: number) => `${Math.max(kg > 0 ? 2 : 0, (kg / s.kg) * 100)}%`;
  return <div className="grid gap-2 rounded-xl bg-surface-2 p-3 text-sm">
    <p className="font-medium">Left when the window closes on {day(s.windowCloses)}</p>
    {([["Plan today", s.leftOnPlanKg], ["Used first", s.leftIfFirstKg]] as const).map(([label, kg]) => <div key={label} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2">
      <span className="text-ink-2">{label}</span><span aria-hidden className="h-2.5 rounded-full bg-line"><span className={cn("block h-full rounded-full", kg > 0 ? "bg-bad-mark" : "bg-good-mark")} style={{ width: w(kg) }} /></span><span className="text-right tabular-nums">{mt(kg)}</span></div>)}
    <p className="text-pretty">{s.adviceText}</p>
    {s.outlets.length > 0 && s.advice !== "use_first" && <ul className="grid gap-0.5 text-xs text-ink-2">{s.outlets.map((o, i) => <li key={o.name} className="flex justify-between gap-3"><span>{i === 0 ? "Best: " : ""}{o.name}</span><span className="tabular-nums">${dec2(o.usdPerKg)} a kg, {usd(o.valueUsd)}</span></li>)}</ul>}
  </div>;
}
/** Lots that would still hold leaf when their window closes, soonest first. */
function ShelfList({ shelf, pick }: { shelf: ShelfLot[]; pick: (id: string) => void }) {
  const total = shelf.reduce((a, s) => a + s.atRiskUsd, 0), saved = shelf.reduce((a, s) => a + s.savedUsd, 0);
  return <div className="grid gap-2">
    <p className="text-sm">{usd(total)} of leaf would still be in store when its window closes. Acting now keeps about {usd(saved)} of it.</p>
    <ul className="grid gap-1">{shelf.map((s) => <li key={s.id}><button type="button" onClick={() => pick(s.id)} className="grid min-h-11 w-full grid-cols-[4.2rem_1fr_auto] items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-surface-2">
      <span className="text-sm leading-tight"><span className="block font-medium">{s.id}</span><span className="block text-xs text-ink-2">{int(s.daysLeft)} days</span></span>
      <span className="text-pretty text-xs text-ink-2">{s.adviceText}</span>
      <span className="text-right text-sm tabular-nums">{usd(s.savedUsd)}</span></button></li>)}</ul>
  </div>;
}
