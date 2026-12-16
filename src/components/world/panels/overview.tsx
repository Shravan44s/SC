"use client";
import { ArrowRight, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button, Skeleton, Sources, StatusPill } from "@/components/ui";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { Alert, Narrative, Source } from "@/lib/contracts";
import { readWhere } from "@/lib/places";
import type { PanelProps } from "../panel";
import { Dot, Lead, More } from "./bits";

const to = (href: string) => readWhere(new URLSearchParams(href.split("?")[1] ?? ""));

function Summary() {
  const q = useApi<Narrative & { sources: Source[] }>("/api/summary");
  if (!q.data) return <Skeleton className="h-16" />;
  return <div className="text-sm"><p className="text-pretty">{q.data.text}</p><p className="mt-2 text-xs text-ink-3">{q.data.by === "ai" ? "Written by AI from the figures below." : "AI not connected. Written from the platform's own figures."}</p><Sources sources={q.data.sources} className="mt-1" /></div>;
}
/** World level: every KPI as one small tile that flies to its place. */
export function GlancePanel({ overview, go }: PanelProps) {
  const kpis = overview!.kpis, off = kpis.filter((k) => k.status === "bad").length;
  return <div className="grid gap-4">
    <Lead sub="Pick a figure to go to where it happens.">{off ? `${off} of ${kpis.length} measures need action` : "Every measure is on track"}</Lead>
    <ul className="grid grid-cols-2 gap-2">{kpis.map((k) => <li key={k.id}><button type="button" onClick={() => go(to(k.href))} aria-label={`${k.label}: ${k.display}. ${k.statusLabel}. ${k.detail}`} title={k.detail} className="h-full w-full rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-accent">
      <span className="flex items-start justify-between gap-2 text-xs text-ink-2">{k.label}<Dot status={k.status} className="mt-1" /></span><span className="mt-1 block text-xl font-semibold tabular-nums tracking-tight">{k.display}</span><span className="block truncate text-xs text-ink-2">{k.statusLabel}</span></button></li>)}</ul>
    <Button variant="primary" onClick={() => go({ at: "valley" })}>See how Brazil runs<ArrowRight className="size-4" aria-hidden /></Button>
    <More label="This week in words"><Summary /></More>
  </div>;
}
function AlertRow({ a, go }: { a: Alert; go: PanelProps["go"] }) {
  return <li><button type="button" onClick={() => go(to(a.href))} className="group w-full rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-accent">
    <StatusPill status={a.severity}>{a.module}</StatusPill><span className="mt-1.5 block font-medium leading-snug">{a.title}</span><span className="mt-0.5 block text-sm text-ink-2">{a.action}</span></button></li>;
}
/** Valley level: what needs a decision, each one a way in. */
export function AttentionPanel({ overview, go, role }: PanelProps) {
  const alerts = overview!.alerts, [all, setAll] = useState(false), urgent = alerts.filter((a) => a.severity === "bad").length;
  return <div className="grid gap-4">
    <Lead>{urgent ? `${urgent} things need a decision` : alerts.length ? "Nothing urgent" : "Nothing needs a decision"}</Lead>
    <ul className="grid gap-2">{(all ? alerts : alerts.slice(0, 3)).map((a) => <AlertRow key={a.id} a={a} go={go} />)}</ul>
    {alerts.length > 3 && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${alerts.length - 3} more`}</Button>}
    {can(role, "genealogy") && <Button onClick={() => go({ at: "valley", trace: "BX" })}><Sparkles className="size-4" aria-hidden />Trace Blend X back to its farms</Button>}
  </div>;
}
