"use client";
import type { ReactNode } from "react";
import { Loaded, Skeleton, StatusPill } from "@/components/ui";
import { LeafMark } from "@/components/ui/leaf";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ReportView } from "@/lib/contracts";
import { day, dayYear, dec1, kg, pct, usd } from "@/lib/format";
import { ReportToolbar } from "./toolbar";

/** Paper is always light, also when printed from the dark theme. */
const PAPER = "print:[color-scheme:light] print:[--surface:#fff] print:[--surface-2:#eef0f3] print:[--line:#dcdfe5] print:[--ink:#151a23] print:[--ink-2:#4a5261] print:[--ink-3:#626b7b] print:[--accent:#2f55d4] print:[--bad:#c22f2f] print:[--bad-soft:#fbe4e3] print:[--good:#16794a] print:[--good-soft:#e0f3e9]";

export function WeeklyReport() {
  const query = useApi<ReportView>("/api/report");
  return <main className={cn("min-h-dvh bg-bg px-3 pb-10 pt-3 text-ink sm:px-6 sm:pt-5 print:min-h-0 print:bg-surface print:p-0", PAPER)}>
    {/* The page size and the paper behind <main> are out of reach of classes set here. */}
    <style>{"@page{size:A4;margin:12mm}@media print{:root[data-theme]{color-scheme:light;background:#fff}body{background:#fff}}"}</style>
    <div className="mx-auto max-w-[52rem] print:max-w-none">
      <ReportToolbar fileName={query.data?.fileName} range={query.data?.range} />
      <Loaded query={query} skeleton={<Skeleton className="h-[60rem]" />}>{(r) => <Paper r={r} />}</Loaded>
    </div>
  </main>;
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <section className={cn("min-w-0 break-inside-avoid", className)}><h2 className="border-b border-line pb-2 font-semibold">{title}</h2><div className="pt-3">{children}</div></section>;
}

/** Keeps ids such as LOT-17 on one line. */
const whole = (text: string) => text.split(/\b([A-Z]+-\d+)\b/).map((s, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{s}</span> : s));

function Paper({ r }: { r: ReportView }) {
  const top = Math.max(...(r.loss?.stages ?? []).map((s) => s.lossPct), 0.1), expected = r.loss?.stages.filter((s) => s.plannedLoss).map((s) => s.name.toLowerCase()) ?? [];
  // Printing scales the sheet a little, so the fullest week still fits one page.
  return <article className="grid gap-7 rounded-lg border border-line bg-surface p-5 shadow-[0_1px_2px_rgb(15_23_42/0.06),0_24px_48px_-24px_rgb(15_23_42/0.28)] sm:p-10 print:gap-6 print:rounded-none print:border-0 print:p-0 print:shadow-none print:[print-color-adjust:exact] print:[zoom:0.8]">
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex items-center gap-3"><LeafMark /><div><h1 className="text-2xl font-semibold leading-tight">Weekly report</h1><p className="text-sm text-ink-3">Leaf to Line</p></div></div>
      <div className="sm:text-right"><p className="font-semibold">{r.range}</p><p className="text-sm text-ink-3">For the {r.roleLabel}</p></div>
    </header>
    <p className="text-pretty text-lg font-medium leading-snug sm:text-xl sm:leading-snug">{whole(r.headline)}</p>
    {r.figures.length > 0 && <dl className={cn("grid grid-cols-2 gap-x-5 gap-y-5 border-y border-line py-5", r.figures.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
      {r.figures.map((f) => <div key={f.id} className="flex min-w-0 flex-col"><dt className="text-sm text-ink-2">{f.label}</dt>
        <dd className={cn("mt-1 whitespace-nowrap text-2xl font-semibold tabular-nums tracking-tight", f.bad && "text-bad")}>{f.display}</dd>
        <dd className="mt-1 text-xs text-ink-3">{f.detail}</dd>{f.change && <dd className="text-xs text-ink-3">{f.change}</dd>}</div>)}
    </dl>}
    {r.actions.length > 0 && <Block title="What needs doing">
      <ol className="grid gap-4 print:gap-3">{r.actions.map((a, i) => <li key={a.id} className="grid grid-cols-[1.25rem_1fr_auto] gap-x-2 text-sm">
        <span className="font-semibold tabular-nums text-accent" aria-hidden>{i + 1}</span>
        <div className="min-w-0"><p className="font-semibold">{whole(a.title)}</p><p className="mt-0.5 text-pretty text-ink-2 print:line-clamp-2">{whole(a.step)}</p></div>
        <div className="pl-2 text-right tabular-nums sm:pl-6"><p className="font-semibold">{usd(a.valueUsd)}</p><p className="mt-0.5 whitespace-nowrap text-xs text-ink-3">{a.due ? `by ${dayYear(a.due)}` : "now"}</p></div>
      </li>)}</ol>
    </Block>}
    <div className={cn("grid gap-7", r.loss && (r.week || r.nextLot) && "sm:grid-cols-[1.35fr_1fr] sm:gap-10")}>
      {(r.week || r.nextLot) && <Block title="What happened this week"><div className="grid gap-3 text-sm">
        {r.week && r.week.deliveries.length > 0 && <ul className="grid gap-3">{r.week.deliveries.map((d) => <li key={d.id} className="flex items-center gap-2 tabular-nums sm:gap-3">
          <span className="w-12 shrink-0 whitespace-nowrap text-ink-2">{day(d.day)}</span>
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.farmer}</span><span className="block truncate text-xs text-ink-3">{d.cluster}</span></span>
          <span className="shrink-0 text-right"><span className="block">{kg(d.kg)}</span><span className="block text-xs text-ink-3">{dec1(d.moisturePct)}%<span className="max-sm:hidden"> moisture</span></span></span>
          <StatusPill status={d.wet ? "bad" : "good"} className="shrink-0">{d.wet ? "Wet" : "Dry"}</StatusPill>
        </li>)}</ul>}
        {r.week?.note && <p className="text-ink-2">{r.week.note}</p>}
        {r.nextLot && <p className="text-pretty text-ink-2">{whole(r.nextLot)}</p>}
      </div></Block>}
      {r.loss && <Block title="Where leaf is lost">
        <ul className="grid gap-3 text-sm">{r.loss.stages.map((s) => <li key={s.name} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-2">
          <span>{s.name}</span><span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden><span className="block h-full min-w-0.5 rounded-full bg-accent" style={{ width: `${(Math.max(0, s.lossPct) / top) * 100}%` }} /></span>
          <span className="text-right font-semibold tabular-nums">{pct(s.lossPct)}</span></li>)}</ul>
        <p className="mt-3 text-pretty text-xs text-ink-3">{expected.length > 0 && `Most of the ${expected.join(" and ")} loss is expected. `}{r.loss.note}</p>
      </Block>}
    </div>
    <footer className="border-t border-line pt-3 text-xs text-ink-3"><p className="font-semibold text-ink-2">Illustrative data, not BAT data</p>
      <p className="mt-1">Sources. {[...new Set(r.sources.map((s) => s.system))].map((sys) => `${sys}: ${r.sources.filter((s) => s.system === sys).map((s) => s.detail).join(", ")}`).join(". ")}.</p></footer>
  </article>;
}
