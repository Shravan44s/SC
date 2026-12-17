"use client";
import { ArrowLeft } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Segmented, Skeleton, StatusPill } from "@/components/ui";
import type { Role } from "@/lib/access";
import type { OverviewView } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import { STOPS, STOP_INFO, isStop, viewsFor, type Stop, type Where } from "@/lib/places";
import type { ValleyData } from "@/scenes/valley/types";
import { AgeingPanel } from "./panels/ageing";
import { CoverPanel } from "./panels/cover";
import { BoughtPanel, OriginPanel } from "./panels/farms";
import { LossPanel } from "./panels/loss";
import { MaterialsPanel } from "./panels/materials";
import { ShippedPanel } from "./panels/markets";
import { SuppliersPanel } from "./panels/suppliers";
import { PlanPanel } from "./panels/plan";
import { WastePanel } from "./panels/waste";
import { AttentionPanel, GlancePanel } from "./panels/overview";

export interface PanelProps { role: Role; where: Where; go: (w: Partial<Where>) => void; data: ValleyData; overview: OverviewView | undefined }
const CONTENT: Record<string, (p: PanelProps) => React.ReactNode> = { origin: OriginPanel, bought: BoughtPanel, suppliers: SuppliersPanel, loss: LossPanel, ageing: AgeingPanel, cover: CoverPanel, waste: WastePanel, plan: PlanPanel, materials: MaterialsPanel, shipped: ShippedPanel };
const KIND: Record<Stop, string> = { farms: "cluster", plant: "plant", warehouse: "warehouse", factory: "factory", markets: "market" };

/** For roles without a detailed view here: the figures everyone may see. */
function SiteOnly({ data, stop }: { data: ValleyData; stop: Stop }) {
  return <ul className="grid gap-4">{data.sites.filter((s) => s.kind === KIND[stop] && !s.summaryOnly).map((s) => <li key={s.id}><p className="font-medium">{s.name}</p>
    <dl className="mt-1 grid gap-1 text-sm">{s.stats.map((x) => <div key={x.label} className="flex justify-between gap-3"><dt className="text-ink-2">{x.label}</dt><dd className="font-medium tabular-nums">{x.value}</dd></div>)}</dl></li>)}</ul>;
}
/** The one panel. What it shows depends on how far you have drilled in. */
export function Panel({ role, where, go, overview, data }: { role: Role; where: Where; go: PanelProps["go"]; overview: UseQueryResult<OverviewView>; data: ValleyData }) {
  const { at } = where, stop = isStop(at) ? at : null;
  const views = stop ? viewsFor(role, stop) : [];
  const view = views.find((v) => v.id === where.view) ?? views[0];
  const Content = view ? CONTENT[view.id] : undefined;
  const props: PanelProps = { role, where, go, data, overview: overview.data };
  return <section aria-label={stop ? STOP_INFO[stop].label : at === "world" ? "At a glance" : "Needs attention"} className="glass pointer-events-auto flex max-h-full flex-col overflow-hidden max-md:max-h-[46dvh] max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0">
    {at !== "world" && <nav aria-label="Stops" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line p-1.5 md:hidden">{STOPS.map((s) => <button key={s} type="button" aria-current={s === at ? "step" : undefined} onClick={() => go({ at: s })} className={cn("min-h-11 shrink-0 rounded-control px-3 text-sm font-medium text-ink-2", s === at && "bg-accent-soft text-ink")}>{STOP_INFO[s].short}</button>)}</nav>}
    {stop && <header className="shrink-0 px-4 pt-4 sm:px-5">
      <button type="button" onClick={() => go({ at: "valley" })} className="-ml-2 mb-1 flex min-h-9 items-center gap-1.5 rounded-control px-2 text-sm text-ink-2 hover:text-ink max-md:hidden"><ArrowLeft className="size-4" aria-hidden />Whole valley</button>
      <h1 className="text-xl font-semibold tracking-tight">{STOP_INFO[stop].label}</h1><p className="text-sm text-ink-2">{STOP_INFO[stop].about}</p>
      {views.length > 1 && <div className="mt-3"><Segmented label="What to show" options={views.map((v) => ({ value: v.id, label: v.label }))} value={view!.id} onChange={(v) => go({ at, view: v })} /></div>}
    </header>}
    <div className="fade-up min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5" key={`${at}-${view?.id}`}>
      {overview.error ? <p role="alert">{overview.error.message} <StatusPill status="bad">Not loaded</StatusPill></p> : !overview.data ? <div role="status" aria-label="Loading"><Skeleton className="h-64" /></div>
        : at === "world" ? <GlancePanel {...props} /> : !stop ? <AttentionPanel {...props} /> : Content ? <Content {...props} /> : <SiteOnly data={data} stop={stop} />}
    </div>
  </section>;
}
