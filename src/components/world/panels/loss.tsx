"use client";
import { Select } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useApi } from "@/lib/api";
import type { JourneyStage, JourneyView } from "@/lib/contracts";
import { day, dec1, int, kg, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import type { PanelProps } from "../panel";
import { Body, Lead, Section } from "./bits";

/** Same id the 3D explorer puts in the URL for a stage. */
const idOf = (s: JourneyStage) => s.name.toLowerCase();

/** One stage's input split into what came out and what was lost. */
function StageSplit({ s }: { s: JourneyStage }) {
  const out = (s.outputKg / Math.max(1, s.inputKg)) * 100;
  return <Section title={`${s.name}: what went in`}>
    <div aria-hidden className="flex h-6 overflow-hidden rounded-md bg-surface-2"><div className="bg-leaf" style={{ width: `${out}%` }} /><div style={{ width: `${100 - out}%`, background: "repeating-linear-gradient(135deg, var(--bad-mark) 0 2px, transparent 2px 5px)", opacity: s.plannedLoss ? 0.45 : 1 }} /></div>
    <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
      {[["Went in", kg(s.inputKg)], ["Came out", kg(s.outputKg)], ["Lost", `${kg(s.lossKg)}, ${pct(s.lossPct)}`]].map(([l, v]) => <div key={l}><dt className="text-xs text-ink-2">{l}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
    </dl>
    <p className="mt-2 text-xs text-ink-2">{s.note}. {s.plannedLoss ? "This loss is planned." : "This loss is not planned."} Quality {dec1(s.quality)} out of 100.</p>
  </Section>;
}
/** Lab moisture over time for the lot shown. */
function MoistureTrend({ points }: { points: JourneyView["moisture"] }) {
  if (points.length < 2) return null;
  const v = points.map((p) => p.pct), lo = Math.min(...v) - 0.3, hi = Math.max(...v) + 0.3;
  return <Section title="Moisture at lab sampling, %">
    <div aria-hidden><svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-14 w-full overflow-visible"><polyline vectorEffect="non-scaling-stroke" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => `${(i / (points.length - 1)) * 100},${24 - ((p.pct - lo) / (hi - lo)) * 24}`).join(" ")} /></svg></div>
    <ol className="mt-1 flex justify-between text-xs tabular-nums text-ink-2">{points.map((p) => <li key={p.date}><span className="font-medium text-ink">{pct(p.pct)}</span> {day(p.date)}</li>)}</ol>
  </Section>;
}

/** What is left of 100 kg after each stage. The lighter cap is what that stage lost. Lot and stage follow the 3D drill path. */
export function LossPanel({ where, go }: PanelProps) {
  const path = pathOf(where), want = path[0] ?? "";
  const all = useApi<JourneyView>("/api/journey");
  const lot = all.data?.lots.some((l) => l.id === want) ? want : "";
  const query = useApi<JourneyView>(lot ? `/api/journey?lot=${lot}` : "/api/journey");
  const setPath = (p: string[]) => go(withPath(where, p));
  return <Body query={query}>{(d) => {
    const worst = [...d.stages].sort((a, b) => b.lossPct - a.lossPct)[0], last = d.stages.at(-1), avoid = d.stages.filter((s) => !s.plannedLoss).sort((a, b) => b.lossPct - a.lossPct)[0];
    const stage = lot && d.lot === lot ? d.stages.find((s) => idOf(s) === path[1]) : undefined;
    return <>
      {last && worst && <Lead sub={avoid && `Largest loss that is not planned: ${avoid.name.toLowerCase()}, ${pct(avoid.lossPct)}. ${avoid.note}.`}>{int(last.remainingPer100)} kg of every 100 kg bought ends up in product. {worst.name} takes the most.</Lead>}
      <Select label="Lot" value={lot} onChange={(v) => setPath(v ? [v] : [])} options={[{ value: "", label: "All lots" }, ...(all.data ?? d).lots.map((l) => ({ value: l.id, label: l.label }))]} className="[&>select]:w-full" />
      <ol className="grid grid-cols-5 gap-2">{d.stages.map((s) => { const before = s.remainingPer100 / (1 - s.lossPct / 100), on = stage?.seq === s.seq; return <li key={s.seq} className="text-center">
        {/* With a lot chosen, a stage opens in 3D too. */}
        <button type="button" disabled={!lot} onClick={() => setPath(on ? [lot] : [lot, idOf(s)])} aria-pressed={lot ? on : undefined} className={cn("w-full rounded-lg p-0.5 enabled:hover:bg-surface-2", on && "ring-2 ring-accent")}>
          <p className="text-lg font-semibold tabular-nums">{int(s.remainingPer100)}</p><div aria-hidden className="relative mx-auto mt-1 h-40 w-full max-w-14 overflow-hidden rounded-lg bg-surface-2"><div className="absolute inset-x-0 bottom-0" style={{ height: `${before}%`, background: "repeating-linear-gradient(135deg, var(--bad-mark) 0 2px, transparent 2px 5px)", opacity: s.plannedLoss ? 0.45 : 1 }} /><div className="absolute inset-x-0 bottom-0 bg-leaf" style={{ height: `${s.remainingPer100}%` }} /></div>
          <p className="mt-2 truncate text-xs font-medium" title={s.name}>{{ Manufacturing: "Making" }[s.name as string] ?? s.name}</p><p className="text-xs tabular-nums text-ink-2">−{pct(s.lossPct)}</p>
        </button></li>; })}</ol>
      <p className="text-xs text-ink-2">Kilograms left of every 100 kg bought. Hatching is what the stage lost, paler where the loss is planned.{lot && " Pick a stage to split it."}</p>
      {stage && <StageSplit s={stage} />}
      {lot && d.lot === lot && <MoistureTrend points={d.moisture} />}
      <Section title="Leaf quality score, out of 100"><div aria-hidden><svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-14 w-full overflow-visible"><polyline vectorEffect="non-scaling-stroke" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={d.stages.map((s, i) => `${10 + i * 20},${24 - ((s.quality - 60) / 40) * 24}`).join(" ")} /></svg></div>
        <ol className="grid grid-cols-5 gap-2 text-center text-sm font-medium tabular-nums">{d.stages.map((s) => <li key={s.seq}><span className="sr-only">{s.name}: </span>{dec1(s.quality)}</li>)}</ol></Section>
    </>;
  }}</Body>;
}
