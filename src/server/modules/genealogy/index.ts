import "server-only";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { int, mt } from "@/lib/format";
import type { GenealogyView, GraphLink, GraphNode } from "@/lib/contracts";
import { SRC, ratio, sum } from "../shared";

/** Leaf used from lots with a farm-level trail, against all leaf used. */
export async function getCoverage() {
  const [r] = await rows<{ traced: number; total: number }>(sql`select coalesce(sum(kg) filter (where lot_id is not null), 0)::float8 as traced, coalesce(sum(kg), 0)::float8 as total from batch_inputs`);
  return { tracedKg: r!.traced, totalKg: r!.total, pct: ratio(r!.traced, r!.total) * 100 };
}

/** Module 3. Cluster, farmer, bale card, green lot, processed lot and blend as one graph. */
export async function getGenealogy(): Promise<GenealogyView> {
  const db = await getDb();
  const [clusters, farmers, bales, lots, lotLinks, blends, grades, coverage] = await Promise.all([
    db.select().from(t.clusters), db.select().from(t.farmers).orderBy(t.farmers.id), db.select().from(t.baleCards).orderBy(t.baleCards.id), db.select().from(t.leafLots).orderBy(t.leafLots.id),
    db.select().from(t.lotLinks), db.select().from(t.blends).orderBy(t.blends.id), db.select().from(t.grades), getCoverage()]);
  const grade = (id: string) => grades.find((g) => g.id === id)!.name;
  const clusterOf = new Map(farmers.map((f) => [f.id, f.clusterId]));
  const soldBy = new Map<string, number>(), lotCluster = new Map<string, string>();
  for (const b of bales) { soldBy.set(b.farmerId, (soldBy.get(b.farmerId) ?? 0) + b.weightKg); lotCluster.set(b.lotId, clusterOf.get(b.farmerId)!); }
  const allocated = lots.filter((l) => l.kind === "processed" && l.blendId && l.plannedSeq !== null);
  const nodes: GraphNode[] = [
    ...clusters.map((c): GraphNode => ({ id: c.id, kind: "cluster", label: c.name, kg: sum(farmers.filter((f) => f.clusterId === c.id).map((f) => soldBy.get(f.id) ?? 0)), detail: `${farmers.filter((f) => f.clusterId === c.id).length} farmers, ${c.country}`, clusterId: c.id })),
    ...farmers.map((f): GraphNode => ({ id: f.id, kind: "farmer", label: f.name, kg: soldBy.get(f.id) ?? 0, detail: `${f.hectares} ha`, clusterId: f.clusterId })),
    ...bales.map((b): GraphNode => ({ id: b.id, kind: "bale", label: b.id, kg: b.weightKg, detail: `${b.baleCount} bales, ${grade(b.gradeId)}, ${b.moisturePct}% moisture, bought ${b.boughtOn}`, clusterId: clusterOf.get(b.farmerId)!,
      bale: { bales: b.baleCount, grade: grade(b.gradeId), moisturePct: b.moisturePct, boughtOn: b.boughtOn } })),
    ...lots.map((l): GraphNode => ({ id: l.id, kind: l.kind, label: l.id, kg: l.initialKg, detail: `${l.offGrade ? "Off-grade" : grade(l.gradeId)}, crop ${l.cropYear}, ${mt(l.currentKg)} in stock`, clusterId: l.kind === "green" ? lotCluster.get(l.id) ?? null : null, offGrade: l.offGrade })),
    ...blends.map((b): GraphNode => { const mine = allocated.filter((l) => l.blendId === b.id); return { id: b.id, kind: "blend", label: b.name, kg: sum(mine.map((l) => l.currentKg)), detail: `${int(mine.length)} allocated lots`, clusterId: null }; }),
  ];
  const links: GraphLink[] = [
    ...farmers.map((f) => ({ from: f.clusterId, to: f.id, kg: soldBy.get(f.id) ?? 0 })), ...bales.flatMap((b) => [{ from: b.farmerId, to: b.id, kg: b.weightKg }, { from: b.id, to: b.lotId, kg: b.weightKg }]),
    ...lotLinks.map((l) => ({ from: l.fromLot, to: l.toLot, kg: l.kg })), ...allocated.map((l) => ({ from: l.id, to: l.blendId!, kg: l.currentKg })),
  ];
  return { nodes, links, coverage, sources: [SRC.bales, SRC.movements, SRC.recipe] };
}
