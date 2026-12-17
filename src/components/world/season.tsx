"use client";
import { Fragment, useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Button, Loaded, Segmented, Sheet, Sources, StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { SeasonFigures, SeasonMeasure, SeasonRow, SeasonVerdict, SeasonView, Status } from "@/lib/contracts";
import { dec1, int, mt, pct } from "@/lib/format";
import type { Where } from "@/lib/places";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { More } from "./panels/bits";

const MEASURES: { value: SeasonMeasure; label: string }[] = [{ value: "moisture", label: "Moisture" }, { value: "wet", label: "Wet leaf" }, { value: "score", label: "Grade" }, { value: "weight", label: "Weight" }];
/** `max` fixes a bar's full length; without one the longest bar sets it. */
const SHOW: Record<SeasonMeasure, { of: (f: SeasonFigures) => number; text: (v: number) => string; max?: number; about: string }> = {
  moisture: { of: (f) => f.moisturePct, text: (v) => pct(v), max: 18, about: "Lower is better" },
  wet: { of: (f) => f.wetSharePct, text: (v) => pct(v, 0), max: 100, about: "Lower is better" },
  score: { of: (f) => f.qualityScore, text: dec1, max: 100, about: "Higher is better" },
  weight: { of: (f) => f.kg, text: mt, about: "" },
};
const VERDICT: Record<SeasonVerdict, [Status, string]> = { better: ["good", "Better"], same: ["neutral", "Same"], worse: ["warn", "Worse"], none: ["neutral", "No delivery yet"], new: ["neutral", "New this crop"] };
const Verdict = ({ v }: { v: SeasonVerdict }) => <StatusPill status={VERDICT[v][0]}>{VERDICT[v][1]}</StatusPill>;
// Last season stays grey and this season takes the accent. Each bar also says which crop it is.
const BAR = { last: "bg-ink-3/75", now: "bg-accent" } as const;

/** A cluster's two seasons as a pair of bars from zero. Picking it lists its farmers below. */
function Pair({ r, d, m, max, on, onPick }: { r: SeasonRow; d: SeasonView; m: SeasonMeasure; max: number; on: boolean; onPick: () => void }) {
  const s = SHOW[m];
  return <li><button type="button" aria-pressed={on} onClick={onPick} className={cn("grid w-full gap-2 rounded-xl border p-3 text-left transition-colors", on ? "border-accent bg-accent-soft/50" : "border-line hover:bg-surface-2")}>
    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="font-semibold">{r.name.split(",")[0]}</span>{m !== "weight" && <Verdict v={r.verdict[m]} />}</span>
    <span className="grid grid-cols-[2.25rem_1fr_4.5rem] items-center gap-x-2 text-sm tabular-nums">{([["last", d.lastCrop], ["now", d.thisCrop]] as const).map(([k, crop]) => { const f = r[k]; return <Fragment key={k}>
      <span className="text-xs text-ink-2">{crop}</span>
      <span aria-hidden className="block py-1"><span className={cn("block h-3 rounded-r", BAR[k])} style={{ width: f ? `${Math.min(100, (s.of(f) / max) * 100)}%` : 0 }} /></span>
      <span className={cn("whitespace-nowrap text-right", k === "now" ? "font-semibold" : "text-ink-2")}>{f ? s.text(s.of(f)) : "None yet"}</span></Fragment>; })}</span>
  </button></li>;
}
const FIRST = 5;
/** The picked cluster's farmers who have delivered, most changed first. A row opens the farmer. */
function Farmers({ c, d, m, onShow }: { c: SeasonRow; d: SeasonView; m: SeasonMeasure; onShow: (r: SeasonRow) => void }) {
  const [all, setAll] = useState(false), s = SHOW[m], moved = (f: SeasonRow) => Math.abs(f.change?.[m] ?? 0);
  const mine = d.farmers.filter((f) => f.clusterId === c.id), sold = mine.filter((f) => f.now).sort((a, b) => moved(b) - moved(a) || a.name.localeCompare(b.name)), waiting = mine.length - sold.length;
  return <section><h3 className="font-semibold">Farmers in {c.name.split(",")[0]}</h3>
    <ul className="-mx-2 mt-1 grid">{(all ? sold : sold.slice(0, FIRST)).map((r) => <li key={r.id}><button type="button" aria-label={`${r.name}, ${r.last ? `${s.text(s.of(r.last))} last season, ` : ""}${s.text(s.of(r.now!))} this season${m === "weight" ? "" : `, ${VERDICT[r.verdict[m]][1]}`}. Show me`} onClick={() => onShow(r)} className="group flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-surface-2">
      <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
      <span className="flex shrink-0 items-center gap-1 tabular-nums"><span className="text-ink-2">{r.last ? s.text(s.of(r.last)) : "None"}</span><ArrowRight className="size-3.5 text-ink-3" aria-hidden /><span className="font-semibold">{s.text(s.of(r.now!))}</span></span>
      {m !== "weight" && <span className="flex w-[4.75rem] shrink-0 justify-end"><Verdict v={r.verdict[m]} /></span>}
      <ChevronRight className="size-4 shrink-0 text-ink-3 group-hover:text-ink" aria-hidden /></button></li>)}</ul>
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">{sold.length > FIRST ? <Button variant="link" size="sm" aria-expanded={all} onClick={() => setAll(!all)} className="-ml-2 px-2">{all ? "Show fewer" : `Show all ${int(sold.length)}`}</Button> : <span />}
      {waiting > 0 && <p className="text-sm text-ink-2">{int(waiting)} not delivered yet</p>}</div>
  </section>;
}

function Compare({ d, onShow }: { d: SeasonView; onShow: (r: SeasonRow) => void }) {
  const [m, setM] = useState<SeasonMeasure>("moisture"), [id, setId] = useState(d.leadId);
  const s = SHOW[m], at = d.clusters.find((c) => c.id === id) ?? d.clusters[0]!, values = d.clusters.flatMap((c) => [c.last, c.now]).filter((f) => f !== null).map(s.of), now = d.total.now;
  return <div className="grid gap-5">
    <p className="text-balance text-lg font-semibold leading-snug">{d.headline}</p>
    <div className="grid gap-3">
      <div className="max-sm:[&_button]:px-1 max-sm:[&_button]:text-xs"><Segmented label="What to compare" options={MEASURES} value={m} onChange={setM} /></div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-2">
        <ul className="flex gap-4">{(["last", "now"] as const).map((k) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden className={cn("h-2.5 w-4 rounded-sm", BAR[k])} />{k === "last" ? "Last season" : "This season"}</li>)}</ul>
        {/* Weight follows the plan, so it says how far along buying is, not better or worse. */}
        <p>{m !== "weight" ? s.about : d.planKg !== null && `${mt(now?.kg ?? 0)} of ${mt(d.planKg)} planned`}</p></div>
      <ul aria-label="Clusters" className="grid gap-2">{d.clusters.map((c) => <Pair key={c.id} r={c} d={d} m={m} max={s.max ?? Math.max(...values, 1)} on={c.id === at.id} onPick={() => setId(c.id)} />)}</ul>
    </div>
    <Farmers key={at.id} c={at} d={d} m={m} onShow={onShow} />
    <div className="border-t border-line pt-1"><More label="How this is worked out"><ul className="grid list-disc gap-1.5 pl-4 text-sm text-ink-2">
      <li>Based on {int(now?.deliveries ?? 0)} deliveries this season and {int(d.total.last?.deliveries ?? 0)} last season. Many farmers have made only one so far, so it is an early sign.</li>
      <li>Leaf above {WET_AT_BUYING}% moisture counts as wet.</li>
      <li>Same means a change under {d.deadBand.moisture} point of moisture, {d.deadBand.wet} points of wet leaf or {d.deadBand.score} points of grade.</li>
      {d.planKg !== null && d.total.last && d.planKg < d.total.last.kg && <li>This season&apos;s buying plan is smaller, so less weight is expected.</li>}</ul></More></div>
    <Sources sources={d.sources} />
  </div>;
}
/** This crop against the last one, on what is fair to compare: how dry the leaf is and how it was graded. Weight follows the plan, so it is shown but not judged. */
export function SeasonSheet({ open, onOpenChange, go }: { open: boolean; onOpenChange: (v: boolean) => void; go: (w: Partial<Where>) => void }) {
  const query = useApi<SeasonView>(open ? "/api/seasons" : null);
  const show = (r: SeasonRow) => { onOpenChange(false); go({ at: "farms", view: null, item: r.clusterId, sub: r.id, trace: null }); };
  return <Sheet open={open} onOpenChange={onOpenChange} title="Compare seasons"><Loaded query={query}>{(d) => <Compare d={d} onShow={show} />}</Loaded></Sheet>;
}
