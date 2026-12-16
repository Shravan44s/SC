"use client";
import { Truck } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { MaterialRow, MaterialsView } from "@/lib/contracts";
import { day, int, usd } from "@/lib/format";
import { pathOf } from "@/lib/places";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, More, Section, mark } from "./bits";
import { cn } from "@/lib/cn";

const HORIZON = 45;
/** How far stock lasts, in production days. The gap before the next delivery is hatched. */
function Runway({ m }: { m: MaterialRow }) {
  const end = Math.min(HORIZON, m.coverDays), short = Math.min(HORIZON - end, m.shortDays), w = (d: number) => `${(d / HORIZON) * 100}%`;
  return <div aria-hidden className="relative h-6 rounded-md bg-surface-2"><div className={cn("absolute inset-y-0 left-0 rounded-md", mark(m.status))} style={{ width: w(end) }} />
    {short > 0 && <><div className="absolute inset-y-0" style={{ left: w(end), width: w(short), background: "repeating-linear-gradient(135deg, var(--bad-mark) 0 2px, transparent 2px 6px)" }} /><Truck className="absolute top-0.5 size-5 text-ink" style={{ left: `calc(${w(end + short)} + 4px)` }} /></>}</div>;
}
const Row = ({ m }: { m: MaterialRow }) => <li><div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span className="font-medium">{m.name}</span><StatusPill status={m.status}>{m.statusLabel}</StatusPill></div><Runway m={m} />
  <p className="mt-1.5 text-sm text-ink-2">{m.beyondHorizon ? "Outlasts the plan." : `Lasts ${int(m.coverDays)} production days${m.runsOutOn ? `, to ${day(m.runsOutOn)}` : ""}.`} {m.status !== "good" && <span className="text-ink">{m.action}</span>}</p></li>;
/** Materials are shared by every line, so the panel follows the 3D view only once a batch or pack is open: then it leads with what goes into a pack. */
export function MaterialsPanel({ where }: PanelProps) {
  const query = useApi<MaterialsView>("/api/materials"), path = pathOf(where), deep = path.length >= 3;
  return <Body query={query}>{(d) => {
    const look = d.materials.filter((m) => m.status !== "good" && !m.obsolete), old = d.materials.filter((m) => m.obsolete), fine = d.materials.filter((m) => m.status === "good" && !m.obsolete), first = look.find((m) => m.shortDays);
    return <>
      <Lead sub={first?.nextPo && `${first.nextPo.id} arrives ${day(first.nextPo.dueOn)}, ${int(first.shortDays)} production days too late.`}>{first ? `${first.name} runs out in ${int(first.coverDays)} production days` : "No material runs short"}</Lead>
      {deep && <Section title={path[3] ? `What ${path[3].replace("pack-", "pack ")} of ${path[2]} is made of` : `What the packs in ${path[2]} are made of`}>
        <ul className="grid gap-2">{d.materials.filter((m) => m.type !== "Board" && !m.obsolete).map((m) => <li key={m.id} className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2"><Dot status={m.status} />{m.name}</span><span className="text-ink-2">{m.beyondHorizon ? "Outlasts the plan" : `${int(m.coverDays)} days left`}</span></li>)}</ul>
        <p className="mt-2 text-xs text-ink-2">Plus the board blank for the pack design. Every line draws on the same stock.</p></Section>}
      {look.length > 0 && <Section title={`Days of stock, next ${HORIZON} production days`}><ul className="grid gap-5">{look.map((m) => <Row key={m.id} m={m} />)}</ul></Section>}
      {old.map((m) => { const o = m.obsolete!; return <div key={m.id} className="rounded-xl bg-warn-soft p-3 text-sm"><p className="font-medium">{m.name}</p><p className="mt-1">{usd(o.leftoverUsd)} of it will be left over when the pack changes on {day(o.on)}. {o.recommendation}</p></div>; })}
      <More label={`${fine.length} materials covered`}><ul className="grid gap-4">{fine.map((m) => <Row key={m.id} m={m} />)}</ul></More>
    </>;
  }}</Body>;
}
