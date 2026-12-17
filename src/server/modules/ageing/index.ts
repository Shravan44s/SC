import "server-only";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { AS_OF, NEXT_QUARTER, addMonths, daysBetween } from "@/lib/dates";
import { dayYear, mt, usd } from "@/lib/format";
import type { ActionKind, AgeingView, LotAgeing, ShelfLot, Status } from "@/lib/contracts";
import { DRY_STORE_MAX_HUMIDITY } from "@/lib/thresholds";
import { getDemand } from "../demand";
import { SRC, round, sum } from "../shared";

/** Time left counts in full from this many days before the window closes. */
const HORIZON_DAYS = 240;
/** Outlets that take each grade, with the share of book value they usually pay after freight. Illustrative reference data. */
const OUTLETS: Record<string, { name: string; factor: number }[]> = {
  OFF: [{ name: "Filler-leaf buyers, Eastern Europe", factor: 0.85 }, { name: "Filler-leaf buyers, North Africa", factor: 0.79 }],
  LF1: [{ name: "Flavour-leaf buyers, South-East Asia", factor: 0.8 }, { name: "Flavour-leaf buyers, Middle East", factor: 0.76 }],
  CT1: [{ name: "Cutter buyers, Western Europe", factor: 0.82 }, { name: "Cutter buyers, South-East Asia", factor: 0.77 }],
  LG2: [{ name: "Filler-leaf buyers, North Africa", factor: 0.78 }, { name: "Filler-leaf buyers, Eastern Europe", factor: 0.74 }],
  TP2: [{ name: "Strong-leaf buyers, Middle East", factor: 0.8 }, { name: "Strong-leaf buyers, Western Europe", factor: 0.75 }],
};
type Lot = typeof t.leafLots.$inferSelect;
type Use = { from: string | null; to: string | null; takes: [string, number][] };
const usedBy = (u: Use, day: string) => sum(u.takes.filter(([d]) => d <= day).map(([, kg]) => kg));

/** Walks the quarter's leaf plan day by day and uses lots in the given order. `to` is null if a lot is not finished. */
function allocate(lots: Lot[], need: { day: string; kg: number }[]): Map<string, Use> {
  const out = new Map<string, Use>(lots.map((l) => [l.id, { from: null, to: null, takes: [] }]));
  const left = lots.map((l) => l.currentKg);
  let i = 0;
  for (const { day, kg } of need) {
    let want = kg;
    while (want > 1e-6 && i < lots.length) {
      const use = out.get(lots[i]!.id)!;
      use.from ??= day;
      const take = Math.min(want, left[i]!);
      left[i]! -= take; want -= take; use.takes.push([day, take]);
      if (left[i]! < 1) { use.to = day; i++; }
    }
  }
  return out;
}

/** Module 5. Ageing risk per lot and the action that fits it. */
export async function getAgeing(): Promise<AgeingView> {
  const db = await getDb();
  const [lots, grades, blends, recipe, samples, origins, plan, demand] = await Promise.all([
    db.select().from(t.leafLots).orderBy(t.leafLots.id), db.select().from(t.grades), db.select().from(t.blends), db.select().from(t.blendRecipe), db.select().from(t.labSamples).orderBy(t.labSamples.sampledOn),
    rows<{ lot: string; name: string }>(sql`select distinct x.lot, c.name from (select lot_id as lot, farmer_id from bale_cards union select k.to_lot, b.farmer_id from lot_links k join bale_cards b on b.lot_id = k.from_lot) x
      join farmers f on f.id = x.farmer_id join clusters c on c.id = f.cluster_id order by 1, 2`),
    rows<{ day: string; blend: string; kg: number }>(sql`select day::text as day, blend_id as blend, sum(leaf_kg)::float8 as kg from consumption_plan where day between ${NEXT_QUARTER.from} and ${NEXT_QUARTER.to} group by 1, 2 order by 1`),
    getDemand(),
  ]);
  const windowOfLot = (l: Lot) => { const g = grades.find((x) => x.id === l.gradeId)!; return { opens: addMonths(l.createdOn, g.windowMinMonths), closes: addMonths(l.createdOn, g.windowMaxMonths) }; };
  const planned = new Map<string, Use>(), proposed = new Map<string, Use>();
  for (const r of recipe) {
    const group = lots.filter((l) => l.kind === "processed" && l.blendId === r.blendId && l.gradeId === r.gradeId && l.plannedSeq !== null && l.currentKg > 0);
    const need = plan.filter((p) => p.blend === r.blendId).map((p) => ({ day: p.day, kg: p.kg * r.share }));
    allocate([...group].sort((a, b) => a.plannedSeq! - b.plannedSeq!), need).forEach((v, k) => planned.set(k, v));
    allocate([...group].sort((a, b) => windowOfLot(a).closes.localeCompare(windowOfLot(b).closes)), need).forEach((v, k) => proposed.set(k, v));
  }
  const dryStore = lots.find((l) => l.kind === "processed" && l.humidityPct <= DRY_STORE_MAX_HUMIDITY)?.warehouse;

  const views = lots.filter((l) => l.currentKg > 0).map((l): LotAgeing => {
    const g = grades.find((x) => x.id === l.gradeId)!;
    const blend = blends.find((b) => b.id === l.blendId);
    const green = l.kind === "green";
    const w = windowOfLot(l), daysLeft = green ? null : daysBetween(AS_OF, w.closes);
    const moisture = samples.filter((s) => s.lotId === l.id).at(-1)?.moisturePct ?? null;
    const use = planned.get(l.id) ?? { from: null, to: null, takes: [] }, better = proposed.get(l.id) ?? { from: null, to: null, takes: [] };
    const late = !green && (!use.to || use.to > w.closes);
    const wet = moisture !== null && (moisture < g.moistureMin || moisture > g.moistureMax);
    const humid = l.humidityPct > DRY_STORE_MAX_HUMIDITY;
    const parts = green ? [] : [
      { label: "Time left in window", points: round(60 * Math.min(1, Math.max(0, 1 - daysLeft! / HORIZON_DAYS)), 1), max: 60, detail: daysLeft! >= 0 ? `${daysLeft} days until ${dayYear(w.closes)}` : `Closed ${-daysLeft!} days ago` },
      { label: "Planned use", points: late ? 20 : 0, max: 20, detail: use.to ? `Used up on ${dayYear(use.to)}${late ? ", after the window closes" : ""}` : use.from ? "Not used up in the planned quarter" : "No planned use" },
      { label: "Moisture", points: wet ? 12 : 0, max: 12, detail: moisture === null ? "No sample" : `${moisture}% against ${g.moistureMin} to ${g.moistureMax}%` },
      { label: "Storage humidity", points: humid ? 8 : 0, max: 8, detail: `${round(l.humidityPct, 0)}% in ${l.warehouse}` },
    ];
    const score = green ? null : Math.round(sum(parts.map((p) => p.points)));
    const [status, statusLabel]: [Status, string] = score === null ? ["neutral", "Not started"] : score >= 70 ? ["bad", "High risk"] : score >= 40 ? ["warn", "Watch"] : ["good", "Low risk"];

    let action: ActionKind = "hold", reason = "Planned use falls inside the ageing window.", market: LotAgeing["market"] = null;
    const sell = () => { const o = OUTLETS[g.id]?.[0]; if (o) { const usdPerKg = round(g.usdPerKg * o.factor); market = { name: o.name, usdPerKg, valueUsd: usdPerKg * l.currentKg }; } action = "sell"; };
    const taker = demand.blends.find((b) => b.blend.id !== l.blendId && b.byGrade.some((x) => x.gradeId === l.gradeId && x.gapKg < -1));
    if (green) { action = "not_started"; reason = "Waiting for threshing. The ageing window starts after that."; }
    else if (l.offGrade) { sell(); reason = `No blend recipe uses this grade, so ${mt(l.currentKg)} is surplus.`; }
    else if (score! >= 70 && better.to && better.to <= w.closes) {
      action = "use_first";
      reason = `The current plan uses it up on ${use.to ? dayYear(use.to) : "no date in the quarter"}, after its window closes on ${dayYear(w.closes)}. Used first, it is finished by ${dayYear(better.to)}.`;
    } else if (l.plannedSeq === null && taker) {
      const gap = -taker.byGrade.find((x) => x.gradeId === l.gradeId)!.gapKg;
      action = "other_blend"; reason = `${blend?.name ?? "Its blend"} does not need it. ${taker.blend.name} is short ${mt(gap)} of this grade and can take ${mt(Math.min(gap, l.currentKg))}.`;
    } else if (l.plannedSeq === null || score! >= 70) { sell(); reason = "No blend can use it before its window closes."; }
    else if (humid) { action = "transfer"; reason = `${l.warehouse} is at ${round(l.humidityPct, 0)}% humidity${wet ? ` and the leaf is at ${moisture}% moisture` : ""}. Move it to ${dryStore ?? "a drier store"} before use.`; }
    const actionLabel = { use_first: "Use first", transfer: "Move to drier store", other_blend: "Use in another blend", sell: "Sell", hold: "Keep as planned", not_started: "Waiting for threshing" }[action];
    return {
      id: l.id, kind: l.kind, gradeId: g.id, gradeName: g.name, offGrade: l.offGrade, blend: blend ? { id: blend.id, name: blend.name } : null, origin: origins.filter((o) => o.lot === l.id).map((o) => o.name), cropYear: l.cropYear,
      currentKg: l.currentKg, valueUsd: l.currentKg * g.usdPerKg, ageMonths: round(daysBetween(l.createdOn, AS_OF) / 30.44, 1), windowOpens: green ? null : w.opens, windowCloses: green ? null : w.closes, daysLeft,
      moisturePct: moisture, moistureRange: [g.moistureMin, g.moistureMax], humidityPct: round(l.humidityPct, 1), humidityMaxPct: DRY_STORE_MAX_HUMIDITY, tempC: round(l.tempC, 1), warehouse: l.warehouse, aisle: l.aisle, bay: l.bay,
      score, parts, status, statusLabel, plannedFrom: use.from, plannedTo: use.to, proposedFrom: better.from, proposedTo: better.to, action, actionLabel, reason, market,
    };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const shelf = lots.filter((l) => l.kind === "processed" && l.currentKg > 0).flatMap((l): ShelfLot[] => {
    const g = grades.find((x) => x.id === l.gradeId)!, close = windowOfLot(l).closes;
    const use = planned.get(l.id), first = proposed.get(l.id);
    // Past the quarter the plan says nothing, so only leaf with no planned use at all counts as left over there.
    if (close > NEXT_QUARTER.to && use?.from) return [];
    const leftOnPlanKg = round(Math.max(0, l.currentKg - (use ? usedBy(use, close) : 0)), 0);
    if (leftOnPlanKg < 1) return [];
    const leftIfFirstKg = round(Math.max(0, l.currentKg - (first ? usedBy(first, close) : 0)), 0);
    const sellKg = Math.min(leftOnPlanKg, leftIfFirstKg);
    const outlets = (OUTLETS[g.id] ?? []).map((o) => { const usdPerKg = round(g.usdPerKg * o.factor); return { name: o.name, usdPerKg, valueUsd: round(usdPerKg * sellKg, 0) }; }).sort((a, b) => b.usdPerKg - a.usdPerKg);
    const best = outlets[0], rescued = leftOnPlanKg - leftIfFirstKg;
    const advice: ShelfLot["advice"] = leftIfFirstKg < 1 ? "use_first" : rescued >= 1 ? "use_first_then_sell" : "sell";
    const sellText = best ? `sell ${mt(sellKg)} now for about ${usd(best.valueUsd)} (${best.name})` : `find a buyer for ${mt(sellKg)}`;
    const adviceText = advice === "use_first" ? `Use it first in its blend and it is finished before ${dayYear(close)}.`
      : advice === "use_first_then_sell" ? `Use it first to save ${mt(rescued)}, then ${sellText}.` : `${sellText[0]!.toUpperCase()}${sellText.slice(1)}. No blend uses it up before ${dayYear(close)}.`;
    const savedUsd = round(rescued * g.usdPerKg + (best?.valueUsd ?? 0), 0);
    return [{ id: l.id, gradeName: g.name, kg: l.currentKg, windowCloses: close, daysLeft: daysBetween(AS_OF, close), bookUsdPerKg: g.usdPerKg, leftOnPlanKg, leftIfFirstKg, atRiskUsd: round(leftOnPlanKg * g.usdPerKg, 0), outlets, advice, adviceText, savedUsd }];
  }).sort((a, b) => a.windowCloses.localeCompare(b.windowCloses));
  const risky = views.filter((l) => l.status === "bad");
  return { lots: views, atRiskKg: sum(risky.map((l) => l.currentKg)), atRiskUsd: sum(risky.map((l) => l.valueUsd)), totalKg: sum(views.map((l) => l.currentKg)), grades: grades.map((g) => ({ id: g.id, name: g.name })), shelf, sources: [SRC.lots, SRC.lab, SRC.consumption, SRC.bales] };
}
