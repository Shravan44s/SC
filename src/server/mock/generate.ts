import * as t from "@/db/schema";
import { AS_OF, addDays, monthOf, productionDays } from "@/lib/dates";

/**
 * Illustrative source data for the POC. Not BAT data.
 *
 * Everything comes from one seeded generator, so each run gives the same numbers. The demo
 * scenario is built into the causes (stops, moisture, stock), and the modules then work the
 * results out. No module reads a scenario figure from here.
 *
 * Leaf for December is treated as already issued to the factory, so lot stock is what is
 * free for the next quarter.
 */
type Row<T extends { $inferInsert: unknown }> = T["$inferInsert"];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const lotId = (n: number) => `LOT-${String(n).padStart(2, "0")}`;

const HISTORY_START = "2026-07-01";
const HISTORY_END = addDays(AS_OF, -1);
const WINDOW_START = addDays(AS_OF, -30);
const PLAN_END = "2027-03-31";
const RECEPTION = 0.985, THRESHING = 0.845, STORAGE = 0.988;

const GRADES: Row<typeof t.grades>[] = [
  { id: "LF1", name: "Leaf, orange", windowMinMonths: 12, windowMaxMonths: 20, moistureMin: 11, moistureMax: 13, usdPerKg: 6.4 },
  { id: "CT1", name: "Cutter, lemon", windowMinMonths: 10, windowMaxMonths: 22, moistureMin: 11, moistureMax: 13, usdPerKg: 5.6 },
  { id: "LG2", name: "Lugs, light", windowMinMonths: 10, windowMaxMonths: 20, moistureMin: 11, moistureMax: 13, usdPerKg: 4.3 },
  { id: "TP2", name: "Tips, dark", windowMinMonths: 12, windowMaxMonths: 22, moistureMin: 11, moistureMax: 13, usdPerKg: 5.1 },
  { id: "OFF", name: "Off-grade", windowMinMonths: 8, windowMaxMonths: 24, moistureMin: 11, moistureMax: 13, usdPerKg: 2.2 },
];
const BLENDS: Row<typeof t.blends>[] = [
  { id: "BX", name: "Blend X", processYield: 0.96 },
  { id: "BY", name: "Blend Y", processYield: 0.95 },
  { id: "BZ", name: "Blend Z", processYield: 0.96 },
];
const RECIPE: Record<string, Record<string, number>> = {
  BX: { LF1: 0.48, CT1: 0.27, LG2: 0.25 },
  BY: { CT1: 0.4, LG2: 0.3, TP2: 0.3 },
  BZ: { LF1: 0.5, TP2: 0.5 },
};
const SKUS: Row<typeof t.skus>[] = [
  { id: "X1", name: "Aurora Full", blendId: "BX", gramsPerStick: 0.64 },
  { id: "X2", name: "Aurora Blue", blendId: "BX", gramsPerStick: 0.64 },
  { id: "Y1", name: "Cardeal Classic", blendId: "BY", gramsPerStick: 0.62 },
  { id: "Y2", name: "Cardeal Slim", blendId: "BY", gramsPerStick: 0.62 },
  { id: "Z1", name: "Serra Gold", blendId: "BZ", gramsPerStick: 0.6 },
];
const LINES: Row<typeof t.factoryLines>[] = [
  { id: "L1", name: "Line 1", factory: "Factory A", wasteLimitPct: 1.6, restartAllowancePct: 0.2 },
  { id: "L2", name: "Line 2", factory: "Factory A", wasteLimitPct: 1.5, restartAllowancePct: 0.2 },
  { id: "L3", name: "Line 3", factory: "Factory A", wasteLimitPct: 1.5, restartAllowancePct: 0.2 },
];
const MARKETS: [string, number][] = [["Brazil South", 0.38], ["Brazil Southeast", 0.42], ["Brazil Northeast", 0.2]];
const skuOf = (id: string) => SKUS.find((s) => s.id === id)!;
const yieldOf = (blendId: string) => BLENDS.find((b) => b.id === blendId)!.processYield;
const leafPerMstick = (sku: string) => (1000 * skuOf(sku).gramsPerStick) / yieldOf(skuOf(sku).blendId);

/** Leaf each blend needs in the next quarter, in kg. Plan volumes are set so demand gives these totals. */
const NEXT_QUARTER_LEAF: Record<string, number> = { BX: 100_000, BY: 30_000, BZ: 18_000 };

type ProcessedLot = {
  n: number; grade: string; blend: string; current: number; made: string; from: number[]; seq: number | null;
  moisture: number; humid?: boolean; off?: boolean;
};
const PROCESSED: ProcessedLot[] = [
  // The current plan draws Lot 17 before Lot 12, which pushes Lot 12 past its window.
  { n: 12, grade: "LF1", blend: "BX", current: 18_000, made: "2025-06-10", from: [1, 2, 3, 4, 5], seq: 2, moisture: 11.6, humid: true },
  { n: 17, grade: "LF1", blend: "BX", current: 30_000, made: "2025-08-25", from: [13, 14, 15, 16, 18], seq: 1, moisture: 14.6, humid: true },
  { n: 21, grade: "CT1", blend: "BX", current: 27_000, made: "2025-08-05", from: [7, 8, 9, 10], seq: 1, moisture: 12.1 },
  { n: 24, grade: "LG2", blend: "BX", current: 25_000, made: "2025-08-20", from: [5, 6, 10, 11], seq: 1, moisture: 12.3 },
  { n: 29, grade: "OFF", blend: "BX", current: 10_000, made: "2025-07-15", from: [11, 19], seq: null, moisture: 12.8, off: true },
  { n: 31, grade: "CT1", blend: "BY", current: 8_000, made: "2025-09-10", from: [20, 22], seq: 1, moisture: 12.0 },
  { n: 33, grade: "LG2", blend: "BY", current: 9_000, made: "2025-09-01", from: [23, 25], seq: 1, moisture: 12.2 },
  { n: 34, grade: "TP2", blend: "BY", current: 6_000, made: "2025-07-28", from: [25, 26], seq: 1, moisture: 11.9 },
  { n: 36, grade: "LF1", blend: "BZ", current: 3_000, made: "2025-09-20", from: [26], seq: 2, moisture: 12.4 },
  { n: 37, grade: "TP2", blend: "BZ", current: 9_000, made: "2025-07-01", from: [27, 28], seq: 1, moisture: 12.0 },
  { n: 39, grade: "LF1", blend: "BZ", current: 6_000, made: "2025-09-05", from: [20, 28], seq: 1, moisture: 11.8 },
  { n: 40, grade: "TP2", blend: "BZ", current: 5_000, made: "2025-06-01", from: [27], seq: null, moisture: 12.1 },
];
const CLUSTER_OF: Record<number, string> = {};
for (const n of [1, 2, 3, 4, 5, 6, 20, 25, 28, 30]) CLUSTER_OF[n] = "C1";
for (const n of [7, 8, 9, 10, 11, 22, 26, 32]) CLUSTER_OF[n] = "C2";
for (const n of [13, 14, 15, 16, 18, 19, 23, 27, 35, 38]) CLUSTER_OF[n] = "C3";
/** Crop 2026 leaf, bought and waiting for threshing. */
const PENDING: Record<number, { grade: string; kg: number }> = {
  30: { grade: "LF1", kg: 18_000 }, 32: { grade: "CT1", kg: 15_000 }, 35: { grade: "LG2", kg: 12_000 }, 38: { grade: "TP2", kg: 10_000 },
};

const FIRST = ["Adair", "Alba", "Ari", "Beni", "Celi", "Darci", "Eloi", "Geni", "Iraci", "Jaci", "Juraci", "Lair", "Lenir", "Nadir", "Noeli", "Ivani", "Osni", "Valdeci", "Vani", "Zeli"];
const LAST = ["Almeida", "Becker", "Costa", "Dornelles", "Ebert", "Fagundes", "Goulart", "Hartmann", "Kessler", "Lopes", "Machado", "Nunes", "Oliveira", "Pires", "Rocha", "Schmidt", "Teixeira", "Vargas", "Weber", "Ziegler"];

export function generateDataset() {
  const rand = rng(20261216);
  const jitter = (amp: number) => (rand() - 0.5) * 2 * amp;

  /* ── Production plan ───────────────────────────────────── */
  const productionPlan: Row<typeof t.productionPlan>[] = [];
  const historyRate: Record<string, number> = { X1: 1.36, X2: 1.32, Z1: 1.32, Y1: 0.72, Y2: 0.72 };
  productionDays(HISTORY_START, PLAN_END).forEach((day, i) => {
    for (const [lineId, skuId] of [["L1", i % 2 ? "Y2" : "Y1"], ["L2", "X1"], ["L3", i % 3 === 2 ? "Z1" : "X2"]] as const)
      productionPlan.push({ day, lineId, skuId, msticks: historyRate[skuId]! });
  });
  const inNextQuarter = (d: string) => d >= "2027-01-01";
  for (const blend of BLENDS) {
    const rows = productionPlan.filter((p) => inNextQuarter(p.day) && skuOf(p.skuId).blendId === blend.id);
    const scale = NEXT_QUARTER_LEAF[blend.id]! / sum(rows.map((p) => p.msticks * leafPerMstick(p.skuId)));
    rows.forEach((p) => (p.msticks *= scale));
  }
  const consumptionPlan: Row<typeof t.consumptionPlan>[] = productionPlan.map((p) => ({
    day: p.day, lineId: p.lineId, blendId: skuOf(p.skuId).blendId, leafKg: p.msticks * leafPerMstick(p.skuId),
    wastePct: LINES.find((l) => l.id === p.lineId)!.wasteLimitPct,
  }));

  /* ── Demand plan and shipments ─────────────────────────── */
  const demandPlan: Row<typeof t.demandPlan>[] = [];
  const shipments: Row<typeof t.shipments>[] = [];
  const monthly = new Map<string, number>();
  for (const p of productionPlan) {
    const k = `${monthOf(p.day)}|${p.skuId}`;
    monthly.set(k, (monthly.get(k) ?? 0) + p.msticks);
  }
  for (const [k, planned] of monthly) {
    const [month, skuId] = k.split("|") as [string, string];
    const volume = inNextQuarter(month) ? planned : planned * (1 + jitter(0.03));
    for (const [market, share] of MARKETS) {
      const msticks = volume * share;
      demandPlan.push({ month, market, skuId, blendId: skuOf(skuId).blendId, msticks, blendKg: msticks * 1000 * skuOf(skuId).gramsPerStick });
      if (month <= "2026-11-01") {
        const short = month === "2026-11-01" ? (market === "Brazil Northeast" ? 0.1 : 0.045) : 0.01;
        shipments.push({ month, market, skuId, msticks: msticks * (1 - short + jitter(0.012)) });
      }
    }
  }

  /* ── Stops, batches and production actuals ─────────────── */
  const days = productionDays(HISTORY_START, HISTORY_END);
  const windowDays = days.filter((d) => d >= WINDOW_START);
  const planOn = (day: string, lineId: string) => productionPlan.find((p) => p.day === day && p.lineId === lineId)!;
  const windowPlan = sum(productionPlan.filter((p) => p.day >= WINDOW_START && p.day <= HISTORY_END).map((p) => p.msticks));

  type Stop = Row<typeof t.machineStops>;
  const stops: Stop[] = [];
  const lost = (s: Stop) => (s.minutes * planOn(s.day, s.lineId).msticks) / 3 / 480;
  const scaleStops = (list: Stop[], target: number) => {
    const k = target / sum(list.map(lost));
    list.forEach((s) => (s.minutes *= k));
    stops.push(...list);
  };
  // Last 30 days: a maker drive failure on Line 3 and foil running out on Line 2.
  const failure: Stop[] = [];
  windowDays.slice(6, 12).forEach((day, i) => [1, 2, 3].forEach((shift) => {
    if ((i + shift) % 4 !== 0) failure.push({ day, lineId: "L3", shift, machine: "Maker 3", reason: "Drive belt failure", category: "breakdown", minutes: 200 + rand() * 90 });
  }));
  scaleStops(failure, windowPlan * 0.05);
  const foil: Stop[] = windowDays.slice(13, 17).flatMap((day) => [1, 3].map((shift) => ({
    day, lineId: "L2", shift, machine: "Packer 2", reason: "Foil not available", category: "material_shortage", minutes: 220 + rand() * 60 })));
  scaleStops(foil, windowPlan * 0.028);
  // Earlier months: small losses only.
  for (const day of days.filter((d) => d < WINDOW_START)) for (const line of LINES) {
    if (rand() < 0.2) stops.push({ day, lineId: line.id, shift: 1 + Math.floor(rand() * 3), machine: `${rand() < 0.5 ? "Maker" : "Packer"} ${line.id[1]}`, reason: rand() < 0.5 ? "Rod break" : "Sensor fault", category: "breakdown", minutes: 25 + rand() * 50 });
  }

  const blendBatches: Row<typeof t.blendBatches>[] = [];
  const batchInputs: Row<typeof t.batchInputs>[] = [];
  const actuals: Row<typeof t.productionActuals>[] = [];
  const consumed: Record<number, number> = {};
  const LOT_17_START = addDays(WINDOW_START, -7);
  const lotFor = (blend: string, grade: string, line: string, day: string, i: number): number | null => {
    if (day < "2026-08-01") return null;
    if (blend === "BX") {
      if (grade === "LF1") return line === "L2" && day >= LOT_17_START && i % 2 === 0 ? 17 : 12;
      return grade === "CT1" ? 21 : 24;
    }
    if (day < "2026-09-15") return null;
    if (blend === "BY") return grade === "CT1" ? 31 : grade === "LG2" ? 33 : 34;
    return grade === "TP2" ? 37 : 39;
  };

  type Draft = { day: string; line: string; hasLot17: boolean; rows: Row<typeof t.productionActuals>[]; rate: number };
  const drafts: Draft[] = [];
  days.forEach((day, i) => {
    for (const line of LINES) {
      const p = planOn(day, line.id);
      const blend = skuOf(p.skuId).blendId;
      const id = `B-${day.slice(2).replaceAll("-", "")}-${line.id}`;
      const speedLoss = day >= WINDOW_START ? 0.002 : 0.004;
      const rows = [1, 2, 3].map((shift) => {
        const lostHere = sum(stops.filter((s) => s.day === day && s.lineId === line.id && s.shift === shift).map(lost));
        const msticks = p.msticks / 3 - lostHere - (p.msticks / 3) * speedLoss;
        return { day, lineId: line.id, shift, skuId: p.skuId, batchId: id, msticks, leafKg: msticks * leafPerMstick(p.skuId), wasteKg: 0, restartWasteKg: 0 };
      });
      const leafKg = sum(rows.map((r) => r.leafKg));
      blendBatches.push({ id, blendId: blend, lineId: line.id, day, leafKg });
      let hasLot17 = false;
      for (const [gradeId, share] of Object.entries(RECIPE[blend]!)) {
        const n = lotFor(blend, gradeId, line.id, day, i);
        if (n === 17) hasLot17 = true;
        if (n) consumed[n] = (consumed[n] ?? 0) + leafKg * share;
        batchInputs.push({ batchId: id, lotId: n ? lotId(n) : null, gradeId, kg: leafKg * share });
      }
      const base = line.id === "L1" ? 1.2 : 1.16;
      drafts.push({ day, line: line.id, hasLot17, rows, rate: base + (hasLot17 ? 0.7 : 0) + jitter(0.07) });
    }
  });
  // Waste. Restart waste follows stops; the rest follows the batch. In the last 30 days Line 2
  // reaches 2.1% of leaf: 1.5% planned, plus 0.36 from batches with Lot 17, 0.15 restarts, 0.09 other.
  const leafOf = (ds: Draft[]) => sum(ds.flatMap((d) => d.rows.map((r) => r.leafKg)));
  const setMean = (ds: Draft[], target: number) => {
    const mean = sum(ds.map((d) => d.rate * leafOf([d]))) / leafOf(ds);
    ds.forEach((d) => (d.rate += target - mean));
  };
  const l2 = drafts.filter((d) => d.line === "L2" && d.day >= WINDOW_START);
  const shareWith17 = leafOf(l2.filter((d) => d.hasLot17)) / leafOf(l2);
  setMean(l2.filter((d) => !d.hasLot17), 2.1 - 0.36 - 0.35);
  setMean(l2.filter((d) => d.hasLot17), 2.1 - 0.36 - 0.35 + 0.36 / shareWith17);
  const restart = (ds: Draft[], pct: number) => {
    const rows = ds.flatMap((d) => d.rows);
    const weight = rows.map((r) => r.leafKg * (stops.some((s) => s.day === r.day && s.lineId === r.lineId && s.shift === r.shift) ? 4 : 1));
    const total = (leafOf(ds) * pct) / 100, w = sum(weight);
    rows.forEach((r, k) => (r.restartWasteKg = (total * weight[k]!) / w));
  };
  restart(l2, 0.35);
  for (const line of LINES) restart(drafts.filter((d) => d.line === line.id && !(d.line === "L2" && d.day >= WINDOW_START)), 0.2);
  for (const d of drafts) for (const r of d.rows) r.wasteKg = (r.leafKg * d.rate) / 100 + r.restartWasteKg;
  actuals.push(...drafts.flatMap((d) => d.rows));

  /* ── Lots, links and bale cards ────────────────────────── */
  const lots: Row<typeof t.leafLots>[] = [];
  const lotLinks: Row<typeof t.lotLinks>[] = [];
  const steps: Row<typeof t.processingSteps>[] = [];
  const labSamples: Row<typeof t.labSamples>[] = [];
  const greenKg: Record<number, number> = {};
  const greenGrade: Record<number, string> = {};
  const greenMadeFor: Record<number, string> = {};
  const wasteByBatch = new Map<string, { waste: number; leaf: number }>();
  for (const a of actuals) {
    const w = wasteByBatch.get(a.batchId) ?? { waste: 0, leaf: 0 };
    w.waste += a.wasteKg; w.leaf += a.leafKg;
    wasteByBatch.set(a.batchId, w);
  }
  PROCESSED.forEach((p, idx) => {
    const used = consumed[p.n] ?? 0;
    const packed = (p.current + used) / STORAGE;
    // Threshing yield varies a little by lot (about 82 to 87%), so the loss bars differ. Off-grade and wet leaf lose more.
    const threshing = THRESHING + (((p.n * 7) % 11) - 5) * 0.004 - (p.off ? 0.02 : 0) - (p.humid ? 0.01 : 0);
    const received = packed / threshing;
    const weights = p.from.map(() => 0.85 + rand() * 0.3);
    p.from.forEach((g, k) => {
      const kg = (received * weights[k]!) / sum(weights);
      lotLinks.push({ fromLot: lotId(g), toLot: lotId(p.n), kg });
      greenKg[g] = (greenKg[g] ?? 0) + kg / RECEPTION;
      greenGrade[g] ??= p.grade;
      if (!greenMadeFor[g] || p.made < greenMadeFor[g]) greenMadeFor[g] = p.made;
    });
    lots.push({
      id: lotId(p.n), kind: "processed", gradeId: p.grade, cropYear: 2025, blendId: p.blend, createdOn: p.made, initialKg: packed, currentKg: p.current,
      offGrade: !!p.off, warehouse: p.humid ? "Warehouse B" : "Warehouse A", aisle: p.humid ? 1 + (idx % 2) : 1 + (idx % 4), bay: 1 + ((idx * 3) % 8),
      humidityPct: p.humid ? 68 : 60 + jitter(1.5), tempC: p.humid ? 26.5 : 23 + jitter(0.8), plannedSeq: p.seq,
    });
    const q = p.off ? 58 : p.n === 17 ? 71 : 84 + jitter(3);
    const yieldPct = yieldOf(p.blend);
    const wasteKg = sum(batchInputs.filter((b) => b.lotId === lotId(p.n)).map((b) => { const w = wasteByBatch.get(b.batchId)!; return (b.kg * w.waste) / w.leaf; }));
    const bought = received / RECEPTION;
    const stage = (seq: number, name: string, startedOn: string, inputKg: number, outputKg: number, qualityScore: number) =>
      steps.push({ lotId: lotId(p.n), stage: name, seq, startedOn, inputKg, outputKg, qualityScore: r1(qualityScore) });
    stage(1, "Buying", addDays(p.made, -45), bought, received, q + 3);
    stage(2, "Threshing", p.made, received, packed, q + 1);
    stage(3, "Storage", addDays(p.made, 5), packed, packed * STORAGE, q);
    if (used > 0) {
      stage(4, "Blending", "2026-08-01", used, used * yieldPct, q - 1);
      stage(5, "Manufacturing", "2026-08-02", used * yieldPct, used * yieldPct - wasteKg, q - 2);
    }
    for (const [k, d] of ["2026-06-15", "2026-09-15", "2026-12-08"].entries())
      labSamples.push({ lotId: lotId(p.n), sampledOn: d, moisturePct: r1(p.moisture - (2 - k) * 0.2), nicotinePct: r1((p.grade === "TP2" ? 3.1 : p.grade === "LG2" ? 1.7 : 2.4) + jitter(0.15)), sugarPct: r1((p.grade === "TP2" ? 11 : 17) + jitter(1)) });
  });
  for (const [n, p] of Object.entries(PENDING)) { greenKg[+n] = p.kg; greenGrade[+n] = p.grade; }

  const greens = Object.keys(greenKg).map(Number).sort((a, b) => a - b);
  const totalGreen = sum(Object.values(greenKg));
  // Cluster 3 needs at least 40 cards across Lot 17's five feeder lots, so every farmer has one.
  const counts = greens.map((n) => Math.max([13, 14, 15, 16, 18].includes(n) ? 9 : 4, Math.round((400 * greenKg[n]!) / totalGreen)));
  while (sum(counts) !== 400) { const k = counts.indexOf(Math.max(...counts)); counts[k]! += sum(counts) > 400 ? -1 : 1; }

  const farmers: Row<typeof t.farmers>[] = Array.from({ length: 120 }, (_, i) => ({
    id: `F-${String(i + 1).padStart(3, "0")}`, name: `${FIRST[i % 20]} ${LAST[(i * 7 + Math.floor(i / 20)) % 20]}`, clusterId: `C${Math.floor(i / 40) + 1}`, hectares: r1(1.2 + rand() * 3.4),
  }));
  const baleCards: Row<typeof t.baleCards>[] = [];
  const cursor: Record<string, number> = { C1: 0, C2: 0, C3: 0 };
  greens.forEach((n, gi) => {
    const pending = PENDING[n];
    const cluster = CLUSTER_OF[n]!;
    const members = farmers.filter((f) => f.clusterId === cluster);
    const weights = Array.from({ length: counts[gi]! }, () => 0.6 + rand() * 0.8);
    const wet = [13, 14, 15, 16, 18].includes(n);
    const made = pending ? "2026-07-20" : addDays(greenMadeFor[n]!, -30);
    weights.forEach((w) => {
      const weightKg = (greenKg[n]! * w) / sum(weights);
      baleCards.push({
        id: `BC-${String(baleCards.length + 1).padStart(4, "0")}`, farmerId: members[cursor[cluster]!++ % members.length]!.id, lotId: lotId(n), gradeId: greenGrade[n]!,
        boughtOn: addDays(made, -Math.floor(rand() * 60)), baleCount: Math.max(1, Math.round(weightKg / 48)), weightKg,
        moisturePct: r1(wet ? 16.4 + jitter(1.2) : 13.6 + jitter(1.1)), qualityScore: r1(wet ? 76 + jitter(6) : 87 + jitter(5)),
      });
    });
    lots.push({
      id: lotId(n), kind: "green", gradeId: greenGrade[n]!, cropYear: pending ? 2026 : 2025, blendId: null, createdOn: made, initialKg: greenKg[n]!, currentKg: pending ? pending.kg : 0,
      offGrade: false, warehouse: "Receiving store", aisle: 1 + (gi % 3), bay: 1 + (gi % 8), humidityPct: 61, tempC: 24, plannedSeq: null,
    });
  });

  // Crop 2026 leaf still comes in. The last two deliveries, this week from Cluster 3, arrived wet.
  baleCards.filter((b) => b.lotId === lotId(38)).slice(-2).forEach((b, k) => Object.assign(b, { boughtOn: addDays(AS_OF, k - 2), moisturePct: k ? 16.2 : 15.8, qualityScore: k ? 74.5 : 77 }));

  /* ── Packaging and stamps ──────────────────────────────── */
  const PACK_CHANGE = "2027-02-01";
  const BOM: Record<string, number> = { FOIL: 1.6, FILM: 0.35, FILTER: 3.4, PAPER: 1.22, STAMP: 1.005 };
  const packBom: Row<typeof t.packBom>[] = SKUS.flatMap((s) => [
    ...Object.entries(BOM).map(([materialId, q]) => ({ skuId: s.id, materialId, qtyPerThousandPacks: q, validFrom: HISTORY_START, validTo: null })),
    ...(s.id === "X1"
      ? [{ skuId: "X1", materialId: "BRD-X1-A", qtyPerThousandPacks: 1.015, validFrom: HISTORY_START, validTo: addDays(PACK_CHANGE, -1) },
         { skuId: "X1", materialId: "BRD-X1-B", qtyPerThousandPacks: 1.015, validFrom: PACK_CHANGE, validTo: null }]
      : [{ skuId: s.id, materialId: `BRD-${s.id}`, qtyPerThousandPacks: 1.015, validFrom: HISTORY_START, validTo: null }]),
  ]);
  const needOn = (materialId: string, day: string) => sum(productionPlan.filter((p) => p.day === day).map((p) => {
    const b = packBom.find((x) => x.skuId === p.skuId && x.materialId === materialId && x.validFrom <= day && (!x.validTo || x.validTo >= day));
    return b ? p.msticks * 50 * b.qtyPerThousandPacks : 0; // 1 million sticks = 50 thousand packs
  }));
  const ahead = productionDays(AS_OF, PLAN_END);
  const stockFor = (id: string, d: number) => sum(ahead.slice(0, Math.floor(d)).map((x) => needOn(id, x))) + (d % 1) * needOn(id, ahead[Math.floor(d)]!);
  const oldBoardNeed = sum(ahead.map((d) => needOn("BRD-X1-A", d)));
  const material = (id: string, name: string, type: string, unit: string, usdPerUnit: number, stock: number, leadTimeDays: number, change?: { obsoleteOn: string; replacedBy: string; changeReason: string }) =>
    ({ id, name, type, unit, usdPerUnit, stock: r3(stock), leadTimeDays, obsoleteOn: change?.obsoleteOn ?? null, replacedBy: change?.replacedBy ?? null, changeReason: change?.changeReason ?? null });
  const materials: Row<typeof t.materials>[] = [
    material("FOIL", "Inner foil", "Foil", "kg", 7.8, stockFor("FOIL", 10.3), 21),
    material("FILM", "Outer film", "Film", "kg", 4.1, stockFor("FILM", 34.5), 18),
    material("FILTER", "Filter rods", "Filters", "thousand rods", 3.2, stockFor("FILTER", 27.5), 12),
    material("PAPER", "Cigarette paper", "Paper", "km", 1.9, stockFor("PAPER", 41.5), 25),
    material("STAMP", "Excise tax stamp, Brazil", "Stamps", "thousand stamps", 2.4, stockFor("STAMP", 19.5), 30),
    material("BRD-X1-A", "Aurora Full blank, current design", "Board", "thousand blanks", 21, oldBoardNeed * 1.34, 28, { obsoleteOn: PACK_CHANGE, replacedBy: "BRD-X1-B", changeReason: "New health warning" }),
    material("BRD-X1-B", "Aurora Full blank, new design", "Board", "thousand blanks", 21.6, 0, 28),
    material("BRD-X2", "Aurora Blue blank", "Board", "thousand blanks", 21, stockFor("BRD-X2", 36.5), 28),
    material("BRD-Y1", "Cardeal Classic blank", "Board", "thousand blanks", 20.4, stockFor("BRD-Y1", 44.5), 28),
    material("BRD-Y2", "Cardeal Slim blank", "Board", "thousand blanks", 20.4, stockFor("BRD-Y2", 43.5), 28),
    material("BRD-Z1", "Serra Gold blank", "Board", "thousand blanks", 19.8, stockFor("BRD-Z1", 38.5), 28),
  ];
  const po = (id: string, materialId: string, d: number, dueOn: string, supplier: string) => ({ id, materialId, qty: r3(stockFor(materialId, 1) * d), dueOn, supplier });
  const newBoardDaily = needOn("BRD-X1-B", "2027-02-01");
  const purchaseOrders: Row<typeof t.purchaseOrders>[] = [
    po("PO-88121", "FOIL", 45, "2027-01-08", "Foil supplier 1"),
    po("PO-88140", "FILTER", 30, "2027-01-11", "Filter supplier 1"),
    po("PO-88152", "STAMP", 40, "2027-01-13", "Tax authority print house"),
    { id: "PO-88160", materialId: "BRD-X1-B", qty: r3(newBoardDaily * 45), dueOn: "2027-01-25", supplier: "Board supplier 2" },
    po("PO-88171", "FILM", 35, "2027-01-29", "Film supplier 1"),
  ];

  /* ── AMAX, network context, remaining Kinaxis tables ───── */
  const amaxLevels: Row<typeof t.amaxLevels>[] = [
    ["LF1", 50_000, 57_000], ["CT1", 40_000, 35_000], ["LG2", 36_000, 33_200], ["TP2", 16_000, 20_000],
  ].flatMap(([g, target, level]) => [["Santa Cruz", 0.7], ["Factory A", 0.3]].map(([location, s]) => ({
    gradeId: g as string, location: location as string, targetKg: (target as number) * (s as number), levelKg: (level as number) * (s as number) })));
  const safetyStockTargets: Row<typeof t.safetyStockTargets>[] = [
    { gradeId: "LF1", targetKg: 50_000 }, { gradeId: "CT1", targetKg: 38_000 }, { gradeId: "LG2", targetKg: 30_000 }, { gradeId: "TP2", targetKg: 16_000 },
  ];
  const supplyPlan: Row<typeof t.supplyPlan>[] = [["LF1", 19_500], ["CT1", 15_600], ["LG2", 12_300], ["TP2", 10_600]].map(([gradeId, kg]) => ({ cropYear: 2026, gradeId: gradeId as string, procurementKg: kg as number }));

  const clusters: Row<typeof t.clusters>[] = [
    { id: "C1", name: "Cluster 1, Santa Cruz", country: "Brazil", lat: -29.72, lng: -52.43 },
    { id: "C2", name: "Cluster 2, Venâncio Aires", country: "Brazil", lat: -29.61, lng: -52.19 },
    { id: "C3", name: "Cluster 3, Candelária", country: "Brazil", lat: -29.67, lng: -52.79 },
  ];
  const site = (id: string, name: string, kind: string, country: string, lat: number, lng: number) => ({ id, name, kind, country, lat, lng, summaryOnly: country !== "Brazil" });
  const sites: Row<typeof t.sites>[] = [
    ...clusters.map((c) => site(c.id, c.name, "cluster", c.country, c.lat, c.lng)),
    site("PL-BR", "Threshing plant, Santa Cruz", "plant", "Brazil", -29.8, -52.5), site("WH-BR", "Leaf warehouses, Santa Cruz", "warehouse", "Brazil", -29.95, -52.35),
    site("FA-BR", "Factory A, Minas Gerais", "factory", "Brazil", -18.92, -48.28),
    site("MK-S", "Brazil South", "market", "Brazil", -25.43, -49.27), site("MK-SE", "Brazil Southeast", "market", "Brazil", -23.55, -46.63), site("MK-NE", "Brazil Northeast", "market", "Brazil", -8.05, -34.9),
  ];
  // Every site has a full view now; the table stays so the schema and sync keep their shape.
  const summaryFlows: Row<typeof t.summaryFlows>[] = [];

  return {
    agri360: { clusters, farmers, baleCards },
    sap: { grades: GRADES, leafLots: lots, lotLinks, processingSteps: steps, blends: BLENDS, skus: SKUS, shipments, materials, packBom, purchaseOrders, sites, summaryFlows,
      blendRecipe: Object.entries(RECIPE).flatMap(([blendId, g]) => Object.entries(g).map(([gradeId, share]) => ({ blendId, gradeId, share }))) },
    amax: { amaxLevels },
    mes: { factoryLines: LINES, blendBatches, batchInputs, productionActuals: actuals, machineStops: stops },
    lab: { labSamples },
    kinaxis: { demandPlan, productionPlan, consumptionPlan, safetyStockTargets, supplyPlan },
  };
}
export type Dataset = ReturnType<typeof generateDataset>;
let cached: Dataset | null = null;
export const dataset = (): Dataset => (cached ??= generateDataset());
