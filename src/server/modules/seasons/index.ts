import "server-only";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import type { SeasonFigures, SeasonRow, SeasonVerdict, SeasonView } from "@/lib/contracts";
import { dec1, int, pct } from "@/lib/format";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { SRC, groupBy, ratio, round, sum } from "../shared";

type Judged = keyof SeasonRow["verdict"];
/**
 * How far a figure must move before it is called better or worse.
 * Moisture: 1 point, half the 2-point band (11 to 13%) a grade is kept in. Wet leaf: 5 points of the weight. Grader's score: 3 points of 100.
 */
export const DEAD_BAND: Record<Judged, number> = { moisture: 1, wet: 5, score: 3 };
const VALUE: Record<Judged, (f: SeasonFigures) => number> = { moisture: (f) => f.moisturePct, wet: (f) => f.wetSharePct, score: (f) => f.qualityScore };
/** Less moisture and less wet leaf are better, a higher score is better. Reads the rounded figures, so it always agrees with what is on screen. */
export function verdictOf(m: Judged, last: number | null, now: number | null): SeasonVerdict {
  if (now === null) return "none";
  if (last === null) return "new";
  const gain = round(m === "score" ? now - last : last - now, 1);
  return gain >= DEAD_BAND[m] ? "better" : gain <= -DEAD_BAND[m] ? "worse" : "same";
}

/** This crop against the last one, by cluster and farmer. A delivery's crop year is that of the green lot it joined. */
export async function getSeasons(): Promise<SeasonView> {
  const db = await getDb();
  const [clusters, farmers, cards, lots, links, steps, plan] = await Promise.all([
    db.select().from(t.clusters).orderBy(t.clusters.id), db.select().from(t.farmers).orderBy(t.farmers.id), db.select().from(t.baleCards), db.select().from(t.leafLots),
    db.select().from(t.lotLinks), db.select().from(t.processingSteps), db.select().from(t.supplyPlan),
  ]);
  const cropOf = new Map(lots.map((l) => [l.id, l.cropYear])), clusterOf = new Map(farmers.map((f) => [f.id, f.clusterId]));
  const thisCrop = Math.max(...plan.map((p) => p.cropYear), ...cards.map((c) => cropOf.get(c.lotId)!)), lastCrop = thisCrop - 1;
  // Threshing loss of each green lot, across the processed lots its leaf went into. Absent until it is threshed.
  const threshing = new Map(steps.filter((s) => s.stage === "Threshing" && s.inputKg > 0).map((s) => [s.lotId, 1 - s.outputKg / s.inputKg]));
  const lossOf = new Map([...groupBy(links.filter((k) => threshing.has(k.toLot)), (k) => k.fromLot)].map(([id, ks]) => [id, ratio(sum(ks.map((k) => k.kg * threshing.get(k.toLot)!)), sum(ks.map((k) => k.kg)))]));

  type Card = (typeof cards)[number];
  const figures = (cs: Card[], crop: number): SeasonFigures | null => {
    const mine = cs.filter((c) => cropOf.get(c.lotId) === crop), kg = sum(mine.map((c) => c.weightKg));
    if (!mine.length) return null;
    const avg = (v: (c: Card) => number, of = mine) => round(ratio(sum(of.map((c) => c.weightKg * v(c))), sum(of.map((c) => c.weightKg))), 1);
    const wet = mine.filter((c) => c.moisturePct > WET_AT_BUYING), threshed = mine.filter((c) => lossOf.has(c.lotId));
    return { deliveries: mine.length, wetDeliveries: wet.length, farmers: new Set(mine.map((c) => c.farmerId)).size, kg: round(kg, 3), moisturePct: avg((c) => c.moisturePct), wetSharePct: round(ratio(sum(wet.map((c) => c.weightKg)), kg) * 100, 1), qualityScore: avg((c) => c.qualityScore),
      threshingLossPct: threshed.length ? avg((c) => lossOf.get(c.lotId)! * 100, threshed) : null };
  };
  const row = (id: string, name: string, clusterId: string, cs: Card[]): SeasonRow => {
    const last = figures(cs, lastCrop), now = figures(cs, thisCrop);
    const judge = (m: Judged) => verdictOf(m, last && VALUE[m](last), now && VALUE[m](now)), diff = (m: Judged) => round(VALUE[m](now!) - VALUE[m](last!), 1);
    return { id, name, clusterId, last, now, change: last && now && { moisture: diff("moisture"), wet: diff("wet"), score: diff("score"), weight: round(now.kg - last.kg, 3) }, verdict: { moisture: judge("moisture"), wet: judge("wet"), score: judge("score") } };
  };
  const byFarmer = groupBy(cards, (c) => c.farmerId), byCluster = groupBy(cards, (c) => clusterOf.get(c.farmerId)!);
  const rows = clusters.map((c) => row(c.id, c.name, c.id, byCluster.get(c.id) ?? [])), planned = plan.filter((p) => p.cropYear === thisCrop);

  // The headline is the cluster whose moisture moved most, or that nothing moved.
  const short = (r: SeasonRow) => r.name.split(",")[0]!;
  const lead = [...rows].sort((a, b) => Math.abs(b.change?.moisture ?? 0) - Math.abs(a.change?.moisture ?? 0))[0]!, now = lead.now, last = lead.last, moved = lead.verdict.moisture === "better" || lead.verdict.moisture === "worse";
  const still = rows.filter((r) => r.verdict.moisture === "same").map(short);
  return {
    lastCrop, thisCrop, planKg: planned.length ? sum(planned.map((p) => p.procurementKg)) : null, leadId: lead.id, deadBand: DEAD_BAND,
    headline: moved ? `${short(lead)}'s leaf is ${lead.verdict.moisture === "better" ? "drier" : "wetter"} than last season` : "Leaf is about as dry as last season in every cluster",
    detail: moved && now && last ? `${dec1(now.moisturePct)}% moisture on average, against ${dec1(last.moisturePct)}%. Wet leaf went from ${pct(last.wetSharePct, 0)} to ${pct(now.wetSharePct, 0)}${now.wetDeliveries ? `, and ${int(now.wetDeliveries)} of ${int(now.deliveries)} deliveries still came in wet` : ""}.${still.length ? ` ${new Intl.ListFormat("en-GB").format(still)} ${still.length === 1 ? "is" : "are"} about the same.` : ""}` : `No cluster moved by ${DEAD_BAND.moisture} point of moisture or more.`,
    total: row("all", "All clusters", "", cards), clusters: rows,
    farmers: farmers.map((f) => row(f.id, f.name, f.clusterId, byFarmer.get(f.id) ?? [])),
    sources: [SRC.bales, SRC.lots, SRC.supply],
  };
}
