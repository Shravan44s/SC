import "server-only";
import { and, asc, gte, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { AS_OF, addDays, daysBetween } from "@/lib/dates";
import { dayYear, dec1, dec2, int } from "@/lib/format";
import type { FactoryView, LineView, RcaCause, RcaView, Status } from "@/lib/contracts";
import { narrate } from "@/server/ai/narrative";
import { SRC, groupBy, ratio, round, sum, windowOf } from "../shared";

interface Batch { id: string; day: string; lineId: string; blendId: string; leafKg: number; wasteKg: number; restartKg: number; lots: { lotId: string | null; kg: number }[] }
const wastePct = (b: Batch[]) => ratio(sum(b.map((x) => x.wasteKg)), sum(b.map((x) => x.leafKg))) * 100;
/** Waste that did not come from restarting after a stop. */
const runningPct = (b: Batch[]) => ratio(sum(b.map((x) => x.wasteKg - x.restartKg)), sum(b.map((x) => x.leafKg))) * 100;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2) : 0; };

async function load(from: string, to: string) {
  const db = await getDb();
  const [lines, blends, batchRows, inputs, actuals] = await Promise.all([
    db.select().from(t.factoryLines).orderBy(t.factoryLines.id), db.select().from(t.blends),
    db.select().from(t.blendBatches).where(and(gte(t.blendBatches.day, from), lte(t.blendBatches.day, to))).orderBy(asc(t.blendBatches.day), asc(t.blendBatches.lineId)),
    db.select().from(t.batchInputs), db.select().from(t.productionActuals).where(and(gte(t.productionActuals.day, from), lte(t.productionActuals.day, to)))]);
  const inBatch = groupBy(inputs, (i) => i.batchId), made = groupBy(actuals, (a) => a.batchId);
  const batches = batchRows.map((b): Batch => {
    const a = made.get(b.id) ?? [];
    return { id: b.id, day: b.day, lineId: b.lineId, blendId: b.blendId, leafKg: sum(a.map((x) => x.leafKg)), wasteKg: sum(a.map((x) => x.wasteKg)), restartKg: sum(a.map((x) => x.restartWasteKg)), lots: (inBatch.get(b.id) ?? []).map((i) => ({ lotId: i.lotId, kg: i.kg })) };
  });
  return { lines, blends, batches, actuals };
}

/** Module 6. Planned and actual output, leaf and waste by line, shift and batch. */
export async function getFactory(days: number): Promise<FactoryView> {
  const { from, to } = windowOf(days), db = await getDb();
  const [{ lines, blends, batches, actuals }, plan, leafPlan, stops] = await Promise.all([load(from, to),
    db.select().from(t.productionPlan).where(and(gte(t.productionPlan.day, from), lte(t.productionPlan.day, to))), db.select().from(t.consumptionPlan).where(and(gte(t.consumptionPlan.day, from), lte(t.consumptionPlan.day, to))),
    db.select().from(t.machineStops).where(and(gte(t.machineStops.day, from), lte(t.machineStops.day, to)))]);
  const name = (id: string) => blends.find((b) => b.id === id)!.name;
  const runDays = new Set(plan.map((p) => p.day)).size;
  const lineViews = lines.map((l): LineView => {
    const p = plan.filter((x) => x.lineId === l.id), a = actuals.filter((x) => x.lineId === l.id), s = stops.filter((x) => x.lineId === l.id), mine = batches.filter((b) => b.lineId === l.id);
    const plannedMsticks = sum(p.map((x) => x.msticks)), actualMsticks = sum(a.map((x) => x.msticks)), w = wastePct(mine), attainmentPct = ratio(actualMsticks, plannedMsticks) * 100;
    const [status, statusLabel]: [Status, string] = w > l.wasteLimitPct ? ["bad", "Over waste limit"] : attainmentPct < 95 ? ["warn", "Under plan"] : ["good", "Running to plan"];
    const number = l.id.replace(/\D/g, "");
    return {
      id: l.id, name: l.name, status, statusLabel, blends: [...new Set(mine.map((b) => b.blendId))].sort().map((id) => ({ id, name: name(id) })), plannedMsticks, actualMsticks, attainmentPct,
      leafKg: sum(a.map((x) => x.leafKg)), plannedLeafKg: sum(leafPlan.filter((x) => x.lineId === l.id).map((x) => x.leafKg)), wasteKg: sum(a.map((x) => x.wasteKg)), wastePct: w, wasteLimitPct: l.wasteLimitPct, stopMinutes: sum(s.map((x) => x.minutes)),
      machines: (["maker", "packer"] as const).map((kind) => {
        const label = `${kind === "maker" ? "Maker" : "Packer"} ${number}`, ms = s.filter((x) => x.machine === label), stopMinutes = sum(ms.map((x) => x.minutes)), share = ratio(stopMinutes, runDays * 1440);
        const top = [...groupBy(ms, (x) => x.reason)].map(([r, g]) => [r, sum(g.map((x) => x.minutes))] as const).sort((x, y) => y[1] - x[1])[0];
        return { name: label, kind, stopMinutes, topReason: top?.[0] ?? null, status: share > 0.05 ? "bad" : share > 0.01 ? "warn" : "good" };
      }),
    };
  });
  // A batch is unusual when it is over the limit and far above the line's normal spread.
  const usual = new Map(lines.map((l) => { const r = batches.filter((b) => b.lineId === l.id).map((b) => wastePct([b])), m = median(r); return [l.id, m + 3 * 1.4826 * median(r.map((x) => Math.abs(x - m)))]; }));
  const limit = (id: string) => lines.find((l) => l.id === id)!.wasteLimitPct;
  return {
    factory: lines[0]?.factory ?? "Factory", from, to, days, lines: lineViews,
    daily: batches.map((b) => ({ day: b.day, lineId: b.lineId, wastePct: wastePct([b]), limitPct: limit(b.lineId), msticks: sum(actuals.filter((a) => a.batchId === b.id).map((a) => a.msticks)), plannedMsticks: sum(plan.filter((p) => p.day === b.day && p.lineId === b.lineId).map((p) => p.msticks)) })),
    shifts: [...groupBy(actuals, (a) => `${a.lineId}|${a.shift}`).values()].map((g) => ({ lineId: g[0]!.lineId, shift: g[0]!.shift, leafKg: sum(g.map((x) => x.leafKg)), wastePct: ratio(sum(g.map((x) => x.wasteKg)), sum(g.map((x) => x.leafKg))) * 100 })).sort((a, b) => a.lineId.localeCompare(b.lineId) || a.shift - b.shift),
    batches: batches.map((b) => { const w = wastePct([b]); return { id: b.id, day: b.day, lineId: b.lineId, blend: name(b.blendId), lots: b.lots.flatMap((l) => (l.lotId ? [l.lotId] : [])), leafKg: b.leafKg, wasteKg: b.wasteKg, wastePct: w, anomaly: w > limit(b.lineId) && w > usual.get(b.lineId)! }; }).reverse(),
    sources: [SRC.production, SRC.consumption, SRC.mes],
  };
}

const MIN_BATCHES = 3;
/** Compares batches with and without each lot. Only lots used in some but not all batches can be separated. */
function lotEffects(batches: Batch[]) {
  const ids = new Set(batches.flatMap((b) => b.lots.flatMap((l) => (l.lotId ? [l.lotId] : []))));
  return [...ids].flatMap((id) => {
    const withLot = batches.filter((b) => b.lots.some((l) => l.lotId === id)), without = batches.filter((b) => !withLot.includes(b) && withLot.some((w) => w.blendId === b.blendId));
    if (withLot.length < MIN_BATCHES || without.length < MIN_BATCHES) return [];
    const a = runningPct(withLot), b = runningPct(without);
    return [{ id, withPct: a, withoutPct: b, diff: a - b, points: (a - b) * ratio(sum(withLot.map((x) => x.leafKg)), sum(batches.map((x) => x.leafKg))), withCount: withLot.length, withoutCount: without.length }];
  }).filter((e) => e.diff > 0.1).sort((a, b) => b.diff - a.diff);
}

/** When the five-day average last went over the limit and stayed there, and when the lot could first be singled out. */
function timeline(all: Batch[], limitPct: number, lot: string | null) {
  const days = [...groupBy(all, (b) => b.day).keys()].sort();
  const rolling = (i: number) => wastePct(all.filter((b) => b.day >= days[Math.max(0, i - 4)]! && b.day <= days[i]!));
  let i = days.length - 1;
  if (i < 0 || rolling(i) <= limitPct) return { detectedOn: null, explainedOn: null };
  while (i > 0 && rolling(i - 1) > limitPct) i--;
  const detectedOn = days[i]!;
  const explainedOn = lot === null ? null : days.slice(i).find((d) => lotEffects(all.filter((b) => b.day <= d && b.day >= addDays(d, -30))).some((e) => e.id === lot)) ?? null;
  return { detectedOn, explainedOn };
}

/** Root cause of waste over the limit, split into points that add up to the excess. */
export async function getRca(lineId: string, days: number): Promise<RcaView | null> {
  const { from, to } = windowOf(days), db = await getDb();
  const { lines, batches: history } = await load("2000-01-01", addDays(AS_OF, -1));
  const line = lines.find((l) => l.id === lineId);
  if (!line) return null;
  const all = history.filter((b) => b.lineId === lineId), batches = all.filter((b) => b.day >= from && b.day <= to);
  const leaf = sum(batches.map((b) => b.leafKg)), waste = wastePct(batches), excess = waste - line.wasteLimitPct, over = excess > 0;
  const top = over ? lotEffects(batches)[0] : undefined;
  const causes: RcaCause[] = [];
  let lot: RcaView["lot"] = null;
  if (top) {
    const [info, grades, clusters, farmers, samples, links, cards] = await Promise.all([db.select().from(t.leafLots), db.select().from(t.grades), db.select().from(t.clusters), db.select().from(t.farmers), db.select().from(t.labSamples).orderBy(asc(t.labSamples.sampledOn)), db.select().from(t.lotLinks), db.select().from(t.baleCards)]);
    const grade = grades.find((g) => g.id === info.find((l) => l.id === top.id)!.gradeId)!;
    const moisturePct = samples.filter((s) => s.lotId === top.id).at(-1)?.moisturePct ?? 0;
    const people = new Map<string, { kg: number; wet: number }>();
    for (const link of links.filter((l) => l.toLot === top.id)) {
      const share = link.kg / sum(links.filter((l) => l.fromLot === link.fromLot).map((l) => l.kg));
      for (const c of cards.filter((c) => c.lotId === link.fromLot)) { const p = people.get(c.farmerId) ?? { kg: 0, wet: 0 }; p.kg += c.weightKg * share; p.wet += c.weightKg * share * c.moisturePct; people.set(c.farmerId, p); }
    }
    const list = [...people].map(([id, p]) => { const f = farmers.find((x) => x.id === id)!; return { id, name: f.name, clusterId: f.clusterId, kg: p.kg, moisturePct: round(p.wet / p.kg, 1) }; }).sort((a, b) => b.moisturePct - a.moisturePct);
    lot = { id: top.id, gradeName: grade.name, moisturePct, moistureRange: [grade.moistureMin, grade.moistureMax], clusterNames: clusters.filter((c) => list.some((f) => f.clusterId === c.id)).map((c) => c.name), farmers: list, farmerCount: list.length, ratePctWith: top.withPct, ratePctWithout: top.withoutPct, batchesWith: top.withCount, batchesWithout: top.withoutCount };
    const wet = moisturePct > grade.moistureMax;
    causes.push({ id: "lot", label: wet ? `High-moisture leaf, ${top.id}` : `Leaf from ${top.id}`, points: Math.min(top.points, excess), sharePct: 0, lotId: top.id,
      evidence: `${top.withCount} batches with ${top.id} lost ${dec2(top.withPct)}% while running; ${top.withoutCount} without it lost ${dec2(top.withoutPct)}%. Its moisture is ${dec1(moisturePct)}% against a range of ${grade.moistureMin} to ${grade.moistureMax}%.` });
  }
  if (over) {
    const restartPct = ratio(sum(batches.map((b) => b.restartKg)), leaf) * 100;
    const left = () => Math.max(0, excess - sum(causes.map((c) => c.points)));
    const restarts = Math.min(left(), Math.max(0, restartPct - line.restartAllowancePct));
    if (restarts > 0.005) causes.push({ id: "restarts", label: "Restarts after stops", points: restarts, sharePct: 0, lotId: null, evidence: `Restarts used ${dec2(restartPct)}% of leaf against an allowance of ${dec2(line.restartAllowancePct)}%.` });
    if (left() > 0.005) causes.push({ id: "other", label: "Not explained", points: left(), sharePct: 0, lotId: null, evidence: "What is left after the causes above. The data does not point to one source." });
    causes.forEach((c) => (c.sharePct = ratio(c.points, excess) * 100));
  }
  const when = timeline(all, line.wasteLimitPct, lot?.id ?? null);
  const actions = [
    ...(lot ? [`Hold the rest of ${lot.id} and dry it to ${lot.moistureRange[1]}% moisture or less before it goes back to ${line.name}.`, `Run ${line.name} on another lot of the same grade until then.`, `Check moisture at buying in ${lot.clusterNames.join(" and ")}.`] : []),
    ...(causes.some((c) => c.id === "restarts") ? [`Cut stops on ${line.name}; each restart loses leaf.`] : []),
  ];
  const template = over
    ? `${line.name} lost ${dec1(waste)}% of its leaf from ${dayYear(from)} to ${dayYear(to)}, against a limit of ${dec1(line.wasteLimitPct)}%. ${causes.map((c) => `${c.label}: ${int(c.sharePct)}% of the excess`).join("; ")}.${lot ? ` ${lot.id} came from ${int(lot.farmerCount)} farmers in ${lot.clusterNames.join(" and ")}.` : ""}`
    : `${line.name} lost ${dec1(waste)}% of its leaf, within its limit of ${dec1(line.wasteLimitPct)}%. There is no excess to explain.`;
  const facts = { line: line.name, from, to, wastePct: round(waste), limitPct: line.wasteLimitPct, excessPoints: round(excess), excessKg: round((excess / 100) * leaf, 0), causes: causes.map((c) => ({ label: c.label, sharePct: round(c.sharePct, 0), points: round(c.points), evidence: c.evidence })), lot: lot && { id: lot.id, moisturePct: lot.moisturePct, range: lot.moistureRange, clusters: lot.clusterNames, farmers: lot.farmerCount }, actions };
  return {
    line: { id: line.id, name: line.name }, from, to, overLimit: over, wastePct: waste, limitPct: line.wasteLimitPct, excessPoints: Math.max(0, excess), excessKg: (Math.max(0, excess) / 100) * leaf, causes, lot, ...when,
    daysToRootCause: when.detectedOn && when.explainedOn ? daysBetween(when.detectedOn, when.explainedOn) : null, actions: over ? actions : [], narrative: await narrate("rca", facts, template), sources: [SRC.mes, SRC.consumption, SRC.lab, SRC.movements, SRC.bales],
  };
}
