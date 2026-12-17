import "server-only";
import type { LotAgeing, RcaView, ShelfLot, TrackProblem } from "@/lib/contracts";
import { dayYear, int, kg, pct, usd } from "@/lib/format";
import { THRESHING_LOSS_EXPECTED_PCT, WET_AT_BUYING } from "@/lib/thresholds";
import { ratio, round, sum } from "../shared";

/*
 * What is wrong at a stop, why, and what to do about it. Every figure comes from the records; where a cause is
 * a rule of thumb rather than a measurement, the sentence says "likely".
 */

interface BaleRow { farmerId: string; weightKg: number; moisturePct: number }
const weighted = (bales: BaleRow[]) => ratio(sum(bales.map((b) => b.moisturePct * b.weightKg)), sum(bales.map((b) => b.weightKg)));

export function originProblem(): TrackProblem {
  return {
    what: "This leaf cannot be traced to a farm.",
    causes: ["It was bought before farm-level records began, so no bale card links it to a farmer."],
    fixes: ["Use it first, while blends that need full traceability take recorded lots.", "Require a bale card at reception for every delivery."],
    valueUsd: null, valueLabel: null, by: null,
  };
}

/** `clusterOf` maps a farmer to their cluster's id and name. */
export function buyingProblem(bales: BaleRow[], all: BaleRow[], clusterOf: (farmerId: string) => { id: string; name: string } | null): TrackProblem | null {
  const wet = bales.filter((b) => b.moisturePct > WET_AT_BUYING);
  if (!wet.length) return null;
  const ids = [...new Set(wet.map((b) => clusterOf(b.farmerId)?.id).filter((x) => !!x))];
  const where = [...new Set(wet.map((b) => clusterOf(b.farmerId)?.name).filter((x) => !!x))];
  const here = all.filter((b) => ids.includes(clusterOf(b.farmerId)?.id)), rest = all.filter((b) => !ids.includes(clusterOf(b.farmerId)?.id));
  return {
    what: `${int(wet.length)} of ${int(bales.length)} bale ${bales.length === 1 ? "card" : "cards"} came in above ${WET_AT_BUYING}% moisture, ${kg(sum(wet.map((b) => b.weightKg)))} of leaf.`,
    causes: [
      ...(here.length && rest.length ? [`${where.join(" and ")} averages ${pct(weighted(here))} at buying, against ${pct(weighted(rest))} elsewhere.`] : []),
      "Likely cause: leaf left the curing barn before it was dry, or took up moisture on the way to buying.",
    ],
    fixes: [`Check barn curing and bale cover at ${where.join(" and ") || "the cluster"} before the next delivery.`, "Hold wet bales apart at reception and dry them before the lot is made up."],
    valueUsd: null, valueLabel: null, by: null,
  };
}

export function threshingProblem(o: { lossPct: number; inputKg: number; otherLosses: number[]; inputMoisture: number | null; usdPerKg: number }): TrackProblem | null {
  if (o.lossPct <= THRESHING_LOSS_EXPECTED_PCT) return null;
  const excessKg = (o.inputKg * (o.lossPct - THRESHING_LOSS_EXPECTED_PCT)) / 100, mean = ratio(sum(o.otherLosses), o.otherLosses.length);
  return {
    what: `Lost ${pct(o.lossPct)} in threshing, ${round(o.lossPct - THRESHING_LOSS_EXPECTED_PCT, 1)} points over the expected ${THRESHING_LOSS_EXPECTED_PCT}%. That is ${kg(excessKg)} more than planned.`,
    causes: [
      ...(o.otherLosses.length ? [`Other lots average ${pct(mean)}.`] : []),
      ...(o.inputMoisture === null ? [] : [`Its leaf was bought at ${pct(o.inputMoisture)} moisture${o.inputMoisture > WET_AT_BUYING ? ", above the wet limit, which likely blocked the separators" : ", within the limit, so wet input does not explain it"}.`]),
    ],
    fixes: ["Check conditioning moisture and thresher speed on the shift log for this lot.", "Re-run the separator fines for good leaf before they are written off."],
    valueUsd: round(excessKg * o.usdPerKg, 0), valueLabel: "Leaf lost above the expected level", by: null,
  };
}

export function ageingProblem(a: LotAgeing, shelf: ShelfLot | undefined): TrackProblem | null {
  if (a.status !== "warn" && a.status !== "bad" && !shelf) return null;
  const humid = a.humidityPct > a.humidityMaxPct, wet = a.moisturePct !== null && a.moisturePct > a.moistureRange[1];
  return {
    what: shelf ? `${kg(shelf.leftOnPlanKg)} would still be in store when the window closes, ${int(shelf.daysLeft)} days from now.` : `${a.statusLabel}: ${kg(a.currentKg)} in store${a.daysLeft === null ? "" : `, ${int(a.daysLeft)} days left in its window`}.`,
    causes: [
      ...(wet ? [`Leaf moisture is ${pct(a.moisturePct!)}, above the ${a.moistureRange[1]}% target.`] : []),
      ...(humid ? [`The store is at ${int(a.humidityPct)}% humidity; a dry store is ${a.humidityMaxPct}% or less.`] : []),
      ...(shelf ? ["The blends on today's plan do not use it up in time."] : []),
      ...a.parts.filter((p) => p.points > 0 && !/moist|humid/i.test(p.label)).sort((x, y) => y.points - x.points).slice(0, 2).map((p) => `${p.label}: ${p.detail}`),
    ],
    fixes: [...new Set([shelf?.adviceText ?? a.reason, ...(humid ? ["Move it to a dry store."] : [])])],
    valueUsd: shelf ? round(shelf.savedUsd, 0) : round(a.market?.valueUsd ?? a.valueUsd, 0),
    valueLabel: shelf ? `Kept by acting now, of ${usd(shelf.atRiskUsd)} at risk` : a.market ? `What ${a.market.name} would pay` : "Book value at risk",
    by: a.windowCloses ? dayYear(a.windowCloses) : null,
  };
}

export function lineProblem(r: RcaView, usdPerKg: number): TrackProblem | null {
  if (!r.overLimit) return null;
  return {
    what: `${r.line.name} wastes ${pct(r.wastePct, 2)} against a ${pct(r.limitPct)} limit, ${kg(r.excessKg)} of leaf over in 30 days.`,
    causes: [...r.causes].sort((a, b) => b.sharePct - a.sharePct).map((c) => `${c.label}: ${int(c.sharePct)}% of the excess. ${c.evidence}`),
    fixes: r.actions,
    valueUsd: round(r.excessKg * usdPerKg, 0), valueLabel: "Leaf above the limit, 30 days", by: null,
  };
}
