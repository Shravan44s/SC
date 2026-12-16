"use client";
import { StatusPill } from "@/components/ui";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { AgeingView, DemandView, GradeCover } from "@/lib/contracts";
import { dayYear, dec1, mt, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import { aislesOf, readPath } from "@/scenes/explore/warehouse/aisles";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, Meter, Section } from "./bits";

/** Leaf needed next quarter against what is in the racks. Follows the aisle and lot picked in the racks. */
export function CoverPanel({ role, where, go }: PanelProps) {
  const query = useApi<DemandView>("/api/demand");
  const ageing = useApi<AgeingView>(can(role, "ageing") ? "/api/ageing" : null);
  const lots = ageing.data?.lots ?? [], at = readPath(lots, pathOf(where));
  const aisle = aislesOf(lots).find((a) => a.id === at.aisleId) ?? null, lot = aisle?.lots.find((l) => l.id === at.lotId) ?? null;
  return <Body query={query}>{(d) => {
    const grade = lot && d.grades.find((g) => g.gradeId === lot.gradeId), inAisle = new Set(aisle?.lots.map((l) => l.gradeId));
    const main = [...d.blends].sort((a, b) => b.leafNeededKg - a.leafNeededKg)[0]!, short = d.blends.filter((b) => b.gapKg < -1), max = Math.max(...d.blends.map((b) => Math.max(b.leafNeededKg, b.availableKg))), top = Math.max(...d.grades.map((g) => Math.max(g.availableKg, g.kinaxisTargetKg, g.amaxTargetKg))) * 1.08;
    return <>
      <Lead sub={`Demand times recipe share, divided by the ${pct(main.yieldPct, 0)} yield, for ${d.quarter.label}.`}>{main.blend.name} needs {mt(main.leafNeededKg)}. {mt(main.availableKg)} is here{main.offGradeKg ? `, but ${mt(main.offGradeKg)} of it is off-grade` : ""}.</Lead>
      {lot && grade && <p className="text-sm"><span className="font-medium">{lot.id}</span> holds {mt(lot.currentKg)} of the {mt(grade.availableKg)} of {grade.gradeName.toLowerCase()} here{lot.blend ? `, planned for ${lot.blend.name}` : ""}. That grade is {grade.statusLabel.toLowerCase()}.</p>}
      {aisle && <Section title={`In ${aisle.id === "R" ? aisle.label.toLowerCase() : `aisle ${aisle.id}`}`}><ul className="grid gap-1">{aisle.lots.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === at.lotId} onClick={() => go(withPath(where, l.id === at.lotId ? [aisle.id] : [aisle.id, l.id]))}
        className={cn("grid min-h-9 w-full grid-cols-[auto_4.2rem_1fr_auto] items-center gap-2 rounded-lg px-1.5 text-left text-sm hover:bg-surface-2", l.id === at.lotId && "bg-accent-soft")}><Dot status={l.status} /><span className="font-medium">{l.id}</span><span className="truncate text-ink-2">{l.gradeName}{l.blend ? `, ${l.blend.name}` : ""}</span><span className="tabular-nums">{mt(l.currentKg)}</span></button></li>)}</ul></Section>}
      <Section title="Leaf for each blend"><ul className="grid gap-4">{d.blends.map((b) => { const w = (v: number) => `${(v / max) * 100}%`, good = b.availableKg - b.offGradeKg; return <li key={b.blend.id}>
        <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{b.blend.name}</span><span className="text-ink-2">{b.gapKg < -1 ? `${mt(-b.gapKg)} short` : b.gapKg > 1 ? `${mt(b.gapKg)} over` : "Matched"}</span></div>
        <div aria-hidden className="relative mt-1.5 h-7"><div className="absolute inset-y-0 left-0 flex gap-0.5 overflow-hidden rounded-md" style={{ width: w(b.availableKg) }}><div className="bg-leaf" style={{ flexGrow: good }} />{b.offGradeKg > 0 && <div style={{ flexGrow: b.offGradeKg, background: "repeating-linear-gradient(135deg, var(--leaf) 0 2px, transparent 2px 6px)" }} />}</div><div className="absolute -inset-y-1 left-0 rounded-md border-2 border-ink" style={{ width: w(b.leafNeededKg) }} /></div>
        <p className="mt-1.5 text-xs text-ink-2">Needs {mt(b.leafNeededKg)}, has {mt(good)}{b.offGradeKg > 0 && ` and ${mt(b.offGradeKg)} off-grade (hatched)`}</p></li>; })}</ul>
        {short.length > 0 && <p className="mt-3 text-sm">{short.map((b) => `${b.blend.name} lacks ${b.byGrade.filter((g) => g.gapKg < -1).map((g) => `${mt(-g.gapKg)} of ${g.gradeName.toLowerCase()}`).join(" and ")}`).join(". ")}.</p>}</Section>
      <Section title="Weeks of cover at next quarter's pace"><WeeksChart grades={d.grades} focus={lot?.gradeId ?? null} /></Section>
      <Section title="Stock against safety targets"><ul className="grid gap-3.5">{d.grades.map((g) => <li key={g.gradeId} className={cn("rounded-lg", g.gradeId === lot?.gradeId && "-mx-1.5 bg-accent-soft p-1.5", !lot && aisle && !inAisle.has(g.gradeId) && "opacity-55")}><div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span>{g.gradeName}{aisle && inAisle.has(g.gradeId) && <span className="text-ink-2"> · in {aisle.id}</span>}</span><StatusPill status={g.status}>{g.statusLabel}</StatusPill></div>
        <Meter value={g.availableKg} max={top} status={g.status} ticks={g.targetsDiffer ? [g.kinaxisTargetKg, g.amaxTargetKg] : [g.kinaxisTargetKg]} /><p className="mt-1.5 text-xs text-ink-2">{mt(g.availableKg)} here. {g.targetsDiffer ? `Targets: Kinaxis ${mt(g.kinaxisTargetKg)}, AMAX ${mt(g.amaxTargetKg)}` : `Target ${mt(g.kinaxisTargetKg)}`}</p></li>)}</ul></Section>
    </>;
  }}</Body>;
}

/** How many weeks each grade lasts at next quarter's weekly need, against the Kinaxis and AMAX safety stock in weeks. */
function WeeksChart({ grades, focus }: { grades: GradeCover[]; focus: string | null }) {
  const max = Math.max(...grades.map((g) => Math.max(g.coverWeeks, g.quarterWeeks, g.kinaxisWeeks, g.amaxWeeks))) * 1.05;
  const at = (w: number) => `${Math.min(100, (w / max) * 100)}%`;
  const q = grades[0]?.quarterWeeks ?? 13;
  const tightest = [...grades].sort((a, b) => a.coverWeeks - a.kinaxisWeeks - (b.coverWeeks - b.kinaxisWeeks))[0];
  return <div className="grid gap-3">
    {tightest && <p className="text-sm">{tightest.gradeName} is the tightest: {dec1(tightest.coverWeeks)} weeks of stock{tightest.safetyHitOn ? `, down to its safety stock by ${dayYear(tightest.safetyHitOn)}` : ""}.</p>}
    <ul className="grid gap-3">{grades.map((g) => { const thin = g.coverWeeks < g.kinaxisWeeks + q; return <li key={g.gradeId} className={cn(g.gradeId === focus && "-mx-1.5 rounded-lg bg-accent-soft p-1.5")}>
      <div className="flex items-baseline justify-between gap-3 text-sm"><span>{g.gradeName}</span><span className="tabular-nums">{dec1(g.coverWeeks)} weeks</span></div>
      <div aria-hidden className="relative mt-1.5 h-3 rounded-full bg-line">
        <div className={cn("h-full rounded-full", g.coverWeeks < g.kinaxisWeeks ? "bg-bad-mark" : thin ? "bg-warn-mark" : "bg-good-mark")} style={{ width: at(g.coverWeeks) }} />
        <span className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: at(g.kinaxisWeeks) }} />
        {g.targetsDiffer && <span className="absolute -inset-y-1 w-0.5 rounded bg-ink-2" style={{ left: at(g.amaxWeeks) }} />}
        <span className="absolute -inset-y-1.5 w-px border-l border-dashed border-ink-3" style={{ left: at(q) }} />
      </div>
      <p className="mt-1 text-xs text-ink-2">{mt(g.weeklyNeedKg)} a week. Safety stock: Kinaxis {dec1(g.kinaxisWeeks)} weeks{g.targetsDiffer ? `, AMAX ${dec1(g.amaxWeeks)}` : ""}.{g.safetyHitOn ? ` Reaches it ${dayYear(g.safetyHitOn)}.` : ""}</p>
    </li>; })}</ul>
    <p className="text-xs text-ink-3">Dark tick: Kinaxis safety stock. Grey tick: AMAX, where it differs. Dashed line: the {dec1(q)} weeks of {"the quarter"}.</p>
  </div>;
}
