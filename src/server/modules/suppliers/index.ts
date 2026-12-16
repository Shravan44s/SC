import "server-only";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import type { Status, SupplierScore, SupplierView } from "@/lib/contracts";
import { dec1, pct } from "@/lib/format";
import { THRESHING_LOSS_EXPECTED_PCT, WET_AT_BUYING } from "@/lib/thresholds";
import { SRC, groupBy, ratio, round, sum } from "../shared";

type Card = typeof t.baleCards.$inferSelect;
const WEAK: Record<string, string> = { "Dry at buying": "wet leaf", "On grade": "off-grade leaf", "Threshing loss": "threshing loss", "Grader's score": "the grader's score" };
/** Each bale card's kilos, followed into the processed lots and blend batches its leaf went into. */
interface Flow { card: Card; offKg: number; lossKg: number; lossInKg: number; wasteKg: number; wasteInKg: number }

/** Supplier scorecard: moisture and off-grade leaf at buying, threshing loss, and factory waste on batches that used the leaf. */
export async function getSuppliers(): Promise<SupplierView> {
  const db = await getDb();
  const [clusters, farmers, cards, lots, links, steps, inputs, actuals] = await Promise.all([
    db.select().from(t.clusters).orderBy(t.clusters.id), db.select().from(t.farmers).orderBy(t.farmers.id), db.select().from(t.baleCards), db.select().from(t.leafLots),
    db.select().from(t.lotLinks), db.select().from(t.processingSteps), db.select().from(t.batchInputs), db.select().from(t.productionActuals),
  ]);
  const lotById = new Map(lots.map((l) => [l.id, l]));
  const outOf = groupBy(links, (k) => k.fromLot);
  const threshing = new Map(steps.filter((s) => s.stage === "Threshing").map((s) => [s.lotId, s]));
  // Waste share of every batch, then of every processed lot across the batches that used it.
  const batchWaste = new Map([...groupBy(actuals, (a) => a.batchId)].map(([id, xs]) => [id, { waste: sum(xs.map((x) => x.wasteKg)), leaf: sum(xs.map((x) => x.leafKg)) }]));
  const lotWaste = new Map([...groupBy(inputs.filter((i) => i.lotId), (i) => i.lotId!)].map(([id, xs]) => {
    const used = xs.map((x) => ({ kg: x.kg, w: batchWaste.get(x.batchId) })).filter((x) => x.w && x.w.leaf > 0);
    return [id, used.length ? ratio(sum(used.map((x) => x.kg * (x.w!.waste / x.w!.leaf))), sum(used.map((x) => x.kg))) : null] as const;
  }));
  const flows: Flow[] = cards.map((card) => {
    const outs = outOf.get(card.lotId) ?? [], total = sum(outs.map((o) => o.kg));
    let offKg = 0, lossKg = 0, lossInKg = 0, wasteKg = 0, wasteInKg = 0;
    for (const o of outs) {
      const share = card.weightKg * ratio(o.kg, total), lot = lotById.get(o.toLot), th = threshing.get(o.toLot), w = lotWaste.get(o.toLot);
      if (lot?.offGrade) offKg += share;
      if (th && th.inputKg > 0) { lossKg += share * (1 - th.outputKg / th.inputKg); lossInKg += share; }
      if (w !== null && w !== undefined) { wasteKg += share * w; wasteInKg += share; }
    }
    return { card, offKg, lossKg, lossInKg, wasteKg, wasteInKg };
  });
  const lossAll = round(ratio(sum(flows.map((f) => f.lossKg)), sum(flows.map((f) => f.lossInKg))) * 100, 1);
  const wasteAll = round(ratio(sum(flows.map((f) => f.wasteKg)), sum(flows.map((f) => f.wasteInKg))) * 100, 2);

  const score = (id: string, name: string, clusterId: string, kind: SupplierScore["kind"], fs: Flow[]): SupplierScore => {
    const kg = sum(fs.map((f) => f.card.weightKg));
    const moisturePct = round(ratio(sum(fs.map((f) => f.card.weightKg * f.card.moisturePct)), kg), 1);
    const wetSharePct = round(ratio(sum(fs.filter((f) => f.card.moisturePct > WET_AT_BUYING).map((f) => f.card.weightKg)), kg) * 100, 1);
    const offGradeSharePct = round(ratio(sum(fs.map((f) => f.offKg)), kg) * 100, 1);
    const qualityScore = round(ratio(sum(fs.map((f) => f.card.weightKg * f.card.qualityScore)), kg), 1);
    const lossIn = sum(fs.map((f) => f.lossInKg)), wasteIn = sum(fs.map((f) => f.wasteInKg));
    const threshingLossPct = lossIn ? round((sum(fs.map((f) => f.lossKg)) / lossIn) * 100, 1) : null;
    const factoryWastePct = wasteIn ? round((sum(fs.map((f) => f.wasteKg)) / wasteIn) * 100, 2) : null;
    // Points fall as each measure gets worse; the scale ends are where a buyer would act.
    const scale = (v: number, good: number, bad: number) => Math.min(1, Math.max(0, (bad - v) / (bad - good)));
    const parts = [
      { label: "Dry at buying", points: round(35 * scale(wetSharePct, 0, 50), 0), max: 35, detail: `${pct(wetSharePct, 0)} of the leaf arrived above ${WET_AT_BUYING}% moisture. Average ${dec1(moisturePct)}%.` },
      { label: "On grade", points: round(30 * scale(offGradeSharePct, 0, 40), 0), max: 30, detail: `${pct(offGradeSharePct, 0)} ended up in off-grade lots.` },
      { label: "Threshing loss", points: threshingLossPct === null ? 10 : round(20 * scale(threshingLossPct, THRESHING_LOSS_EXPECTED_PCT - 2, THRESHING_LOSS_EXPECTED_PCT + 6), 0), max: 20, detail: threshingLossPct === null ? "Not threshed yet." : `${pct(threshingLossPct)} lost, against up to ${THRESHING_LOSS_EXPECTED_PCT}% expected.` },
      { label: "Grader's score", points: round(15 * scale(qualityScore, 90, 60), 0), max: 15, detail: `${dec1(qualityScore)} of 100 at buying.` },
    ];
    const total = sum(parts.map((p) => p.points));
    const [status, statusLabel]: [Status, string] = total >= 75 ? ["good", "Reliable"] : total >= 55 ? ["warn", "Watch"] : ["bad", "Needs a talk"];
    const worst = [...parts].sort((a, b) => a.points / a.max - b.points / b.max)[0]!;
    const note = status === "good" ? "Dry, on-grade leaf. Worth a bigger share of next season's buying." : `The main issue is ${WEAK[worst.label]}. ${worst.detail}`;
    return { id, name, clusterId, kind, deliveries: fs.length, kg: round(kg, 0), moisturePct, wetSharePct, offGradeSharePct, qualityScore, threshingLossPct, factoryWastePct, score: round(total, 0), status, statusLabel, parts, note };
  };
  const farmerOf = new Map(farmers.map((f) => [f.id, f]));
  const byFarmer = groupBy(flows, (f) => f.card.farmerId), byCluster = groupBy(flows, (f) => farmerOf.get(f.card.farmerId)!.clusterId);
  return {
    clusters: clusters.filter((c) => byCluster.has(c.id)).map((c) => score(c.id, c.name, c.id, "cluster", byCluster.get(c.id)!)),
    farmers: farmers.filter((f) => byFarmer.has(f.id)).map((f) => score(f.id, f.name, f.clusterId, "farmer", byFarmer.get(f.id)!)).sort((a, b) => a.score - b.score || a.id.localeCompare(b.id)),
    factoryWastePct: wasteAll, threshingLossPct: lossAll, sources: [SRC.bales, SRC.lots, SRC.mes],
  };
}
