import "server-only";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { stopOn } from "@/lib/features";
import { AS_OF, addDays } from "@/lib/dates";
import { day, dayYear, int, kg as kgText, msticks, pct } from "@/lib/format";
import type { LotAgeing, Status, TrackItem, TrackKind, TrackStep, TrackView } from "@/lib/contracts";
import { THRESHING_LOSS_EXPECTED_PCT, THRESHING_LOSS_HIGH_PCT, WET_AT_BUYING } from "@/lib/thresholds";
import { getAgeing } from "../ageing";
import { getRca } from "../factory";
import { ageingProblem, buyingProblem, lineProblem, originProblem, threshingProblem } from "./diagnose";
import { SRC, ratio, round, sum } from "../shared";

type Db = Awaited<ReturnType<typeof load>>;
type Lot = typeof t.leafLots.$inferSelect;
type Bale = typeof t.baleCards.$inferSelect;
type Batch = typeof t.blendBatches.$inferSelect;

/** The factory explorer shows the last 30 days of batches, so a deep link to an older batch stops at its line. */
const FACTORY_WINDOW_DAYS = 30;
const aisleOf = (l: Pick<LotAgeing, "warehouse" | "aisle">) => { const m = /^Warehouse (\w+)$/.exec(l.warehouse); return m ? `${m[1]}-${l.aisle}` : "R"; };
const names = (xs: string[], max = 3) => (xs.length <= max ? xs.join(", ") : `${xs.slice(0, max).join(", ")} and ${xs.length - max} more`);

async function load() {
  const db = await getDb();
  const [clusters, farmers, bales, lots, links, steps, batches, inputs, actuals, lines, skus, blends, grades, shipments, sites] = await Promise.all([
    db.select().from(t.clusters), db.select().from(t.farmers).orderBy(t.farmers.id), db.select().from(t.baleCards).orderBy(t.baleCards.id), db.select().from(t.leafLots).orderBy(t.leafLots.id),
    db.select().from(t.lotLinks), db.select().from(t.processingSteps), db.select().from(t.blendBatches).orderBy(t.blendBatches.day), db.select().from(t.batchInputs),
    db.select().from(t.productionActuals), db.select().from(t.factoryLines), db.select().from(t.skus), db.select().from(t.blends), db.select().from(t.grades),
    db.select().from(t.shipments), db.select().from(t.sites)]);
  return { clusters, farmers, bales, lots, links, steps, batches, inputs, actuals, lines, skus, blends, grades, shipments, sites };
}

/** Everything that can be tracked, for the search box. Recent batches only, newest first. */
export async function getTrackItems(): Promise<TrackItem[]> {
  const [d, ageing] = await Promise.all([load(), getAgeing()]);
  const flags = new Map<string, NonNullable<TrackItem["flag"]>>();
  for (const s of d.steps) if (s.stage === "Threshing" && ratio(s.inputKg - s.outputKg, s.inputKg) * 100 > THRESHING_LOSS_EXPECTED_PCT) flags.set(s.lotId, { status: "warn", label: "Threshing loss high" });
  for (const l of ageing.lots) if (l.status === "warn" || l.status === "bad") flags.set(l.id, { status: l.status, label: l.statusLabel });
  const grade = (id: string) => d.grades.find((g) => g.id === id)?.name ?? id;
  const farmer = new Map(d.farmers.map((f) => [f.id, f]));
  const cluster = new Map(d.clusters.map((c) => [c.id, c.name]));
  const line = new Map(d.lines.map((l) => [l.id, l.name]));
  const blend = new Map(d.blends.map((b) => [b.id, b.name]));
  const since = addDays(AS_OF, -90);
  return [
    ...(stopOn("markets") ? d.skus : []).map((s): TrackItem => ({ id: s.id, kind: "sku", label: s.name, detail: `${blend.get(s.blendId) ?? s.blendId}` })),
    ...d.lots.map((l): TrackItem => ({ id: l.id, kind: l.kind, label: l.id, detail: `${l.kind === "green" ? "Green" : "Processed"}, ${l.offGrade ? "Off-grade" : grade(l.gradeId)}, crop ${l.cropYear}`, flag: flags.get(l.id) })),
    ...(stopOn("factory") ? [...d.batches] : []).reverse().filter((b) => b.day >= since).map((b): TrackItem => ({ id: b.id, kind: "batch", label: b.id, detail: `${blend.get(b.blendId) ?? b.blendId} on ${line.get(b.lineId) ?? b.lineId}, ${day(b.day)}` })),
    ...d.farmers.map((f): TrackItem => ({ id: f.id, kind: "farmer", label: f.name, detail: `${f.id}, ${cluster.get(f.clusterId) ?? f.clusterId}` })),
    ...d.bales.map((b): TrackItem => ({ id: b.id, kind: "bale", label: b.id, detail: `${farmer.get(b.farmerId)?.name ?? b.farmerId}, ${grade(b.gradeId)}, ${dayYear(b.boughtOn)}` })),
  ];
}

/** The items on one item's way: who grew it, how it was bought, which lots carried it, the batch and the brands. */
interface Chain { kind: TrackKind; label: string; focus: TrackStep["stage"]; bales: Bale[]; greens: Lot[]; processed: Lot | null; batch: Batch | null; skuIds: string[]; following: string | null }

function chainOf(d: Db, id: string): Chain | null {
  const lot = (x: string | null | undefined) => d.lots.find((l) => l.id === x) ?? null;
  const balesOfGreens = (greens: Lot[]) => d.bales.filter((b) => greens.some((g) => g.id === b.lotId));
  const fed = (green: Lot) => { const out = d.links.filter((k) => k.fromLot === green.id).sort((a, b) => b.kg - a.kg); return lot(out[0]?.toLot); };
  const feeders = (p: Lot) => d.links.filter((k) => k.toLot === p.id).map((k) => lot(k.fromLot)).filter((l): l is Lot => !!l);
  const lastBatch = (p: Lot) => { const used = new Set(d.inputs.filter((i) => i.lotId === p.id).map((i) => i.batchId)); return d.batches.filter((b) => used.has(b.id)).at(-1) ?? null; };
  const skusOf = (b: Batch | null) => (b ? [...new Set(d.actuals.filter((a) => a.batchId === b.id).map((a) => a.skuId))] : []);
  const down = (p: Lot | null) => { const batch = p ? lastBatch(p) : null; return { processed: p, batch, skuIds: skusOf(batch) }; };
  const up = (p: Lot) => { const greens = feeders(p); return { greens, bales: balesOfGreens(greens) }; };
  const traced = (b: Batch) => { const ins = d.inputs.filter((i) => i.batchId === b.id && i.lotId).sort((a, c) => c.kg - a.kg); return lot(ins[0]?.lotId); };

  const bale = d.bales.find((b) => b.id === id);
  if (bale) { const g = lot(bale.lotId); const greens = g ? [g] : []; return { kind: "bale", label: bale.id, focus: "Buying", bales: [bale], greens, ...down(g ? fed(g) : null), following: null }; }
  const farmer = d.farmers.find((f) => f.id === id);
  if (farmer) {
    const mine = d.bales.filter((b) => b.farmerId === id).sort((a, b) => a.boughtOn.localeCompare(b.boughtOn) || a.id.localeCompare(b.id));
    const latest = mine.at(-1);
    if (!latest) return { kind: "farmer", label: farmer.name, focus: "Farm", bales: [], greens: [], processed: null, batch: null, skuIds: [], following: null };
    const g = lot(latest.lotId);
    return { kind: "farmer", label: farmer.name, focus: "Farm", bales: [latest], greens: g ? [g] : [], ...down(g ? fed(g) : null), following: latest.id };
  }
  const l = lot(id);
  if (l?.kind === "green") return { kind: "green", label: l.id, focus: "Buying", bales: balesOfGreens([l]), greens: [l], ...down(fed(l)), following: null };
  if (l) return { kind: "processed", label: l.id, focus: "Threshing", ...up(l), ...down(l), following: null };
  const batch = d.batches.find((b) => b.id === id);
  if (batch) { const p = traced(batch); return { kind: "batch", label: batch.id, focus: "Line", ...(p ? up(p) : { greens: [], bales: [] }), processed: p, batch, skuIds: skusOf(batch), following: p?.id ?? null }; }
  const sku = d.skus.find((s) => s.id === id);
  if (sku) {
    const made = new Set(d.actuals.filter((a) => a.skuId === id).map((a) => a.batchId));
    const b = d.batches.filter((x) => made.has(x.id)).at(-1) ?? null, p = b ? traced(b) : null;
    return { kind: "sku", label: sku.name, focus: "Market", ...(p ? up(p) : { greens: [], bales: [] }), processed: p, batch: b, skuIds: [id], following: b?.id ?? null };
  }
  return null;
}

const notYet = (stage: TrackStep["stage"], title: string, note: string | null): TrackStep =>
  ({ stage, title, when: null, reached: false, status: "neutral", statusLabel: "Not yet", inputKg: null, outputKg: null, lossKg: null, lossPct: null, quality: null, facts: [], note, problem: null, place: null });

/** One item, from the farm that grew it to the market that sold it, with what it lost and how it is doing at each stop. */
export async function getTrack(id: string): Promise<TrackView | null> {
  const d = await load();
  const c = chainOf(d, id);
  if (!c) return null;
  const ageing = await getAgeing();
  const grade = (gid: string) => d.grades.find((g) => g.id === gid)?.name ?? gid;
  const farmerOf = new Map(d.farmers.map((f) => [f.id, f]));
  const clusterName = new Map(d.clusters.map((x) => [x.id, x.name]));
  const stepOf = (lotId: string | undefined, name: string) => d.steps.filter((s) => s.lotId === lotId && s.stage === name);
  const flow = (lotId: string | undefined, name: string) => {
    const s = stepOf(lotId, name); if (!s.length) return null;
    const inputKg = sum(s.map((x) => x.inputKg)), outputKg = sum(s.map((x) => x.outputKg)), lossKg = inputKg - outputKg;
    return { inputKg, outputKg, lossKg, lossPct: round(ratio(lossKg, inputKg) * 100, 1), quality: round(ratio(sum(s.map((x) => x.qualityScore * x.inputKg)), inputKg), 1), when: s[0]!.startedOn };
  };
  const p = c.processed ?? undefined;
  const priceOf = (gid: string) => d.grades.find((g) => g.id === gid)?.usdPerKg ?? 0;
  const steps: TrackStep[] = [];

  /* Farm */
  const farmerIds = [...new Set(c.bales.map((b) => b.farmerId))];
  if (c.kind === "farmer" && !farmerIds.length) farmerIds.push(id);
  const fs = farmerIds.map((x) => farmerOf.get(x)).filter((f) => !!f);
  const clusterIds = [...new Set(fs.map((f) => f.clusterId))];
  steps.push(fs.length ? {
    stage: "Farm", title: fs.length === 1 ? fs[0]!.name : `${int(fs.length)} farmers`, when: null, reached: true, status: "good", statusLabel: "Known origin", problem: null,
    inputKg: null, outputKg: null, lossKg: null, lossPct: null, quality: null,
    facts: [{ label: "Cluster", value: names(clusterIds.map((x) => clusterName.get(x) ?? x)) }, { label: fs.length === 1 ? "Farmer" : "Farmers", value: names(fs.map((f) => f.name)) },
      { label: "Land", value: `${round(sum(fs.map((f) => f.hectares)), 1)} ha` }],
    note: c.following && c.kind === "farmer" ? `Following their latest delivery, ${c.following}.` : null,
    place: { at: "farms", path: clusterIds.length === 1 ? [clusterIds[0]!, ...(fs.length === 1 ? [fs[0]!.id] : [])] : [] },
  } : { ...notYet("Farm", "Origin not recorded", "This leaf came from stock bought before farm-level records began."), status: "warn", statusLabel: "Not traced", problem: originProblem() });

  /* Buying */
  if (c.bales.length) {
    const kgIn = sum(c.bales.map((b) => b.weightKg)), wet = c.bales.filter((b) => b.moisturePct > WET_AT_BUYING);
    const moisture = round(ratio(sum(c.bales.map((b) => b.moisturePct * b.weightKg)), kgIn), 1);
    const dates = c.bales.map((b) => b.boughtOn).sort();
    const buying = flow(p?.id, "Buying");
    const one = c.bales.length === 1 ? c.bales[0]! : null, f = one ? farmerOf.get(one.farmerId) : null;
    steps.push({
      stage: "Buying", title: one ? `${one.id}, ${int(one.baleCount)} bales` : `${int(c.bales.length)} bale cards`, when: dates[0]!, reached: true,
      status: wet.length ? "warn" : "good", statusLabel: wet.length ? (one ? "Wet at buying" : `${int(wet.length)} wet`) : "Dry enough",
      inputKg: buying?.inputKg ?? null, outputKg: buying?.outputKg ?? null, lossKg: buying?.lossKg ?? null, lossPct: buying?.lossPct ?? null, quality: buying?.quality ?? round(ratio(sum(c.bales.map((b) => b.qualityScore * b.weightKg)), kgIn), 1),
      facts: [{ label: "Bought", value: dates[0] === dates.at(-1) ? dayYear(dates[0]!) : `${day(dates[0]!)} to ${dayYear(dates.at(-1)!)}` }, { label: "Weight", value: kgText(kgIn) },
        { label: "Moisture", value: `${pct(moisture)}, wet above ${WET_AT_BUYING}%` }, { label: "Grade", value: names([...new Set(c.bales.map((b) => grade(b.gradeId)))]) }],
      note: buying ? `Reception loss is for the whole lot ${p!.id}.` : null,
      problem: buyingProblem(c.bales, d.bales, (x) => { const g = farmerOf.get(x); return g ? { id: g.clusterId, name: clusterName.get(g.clusterId) ?? g.clusterId } : null; }),
      place: one && f ? { at: "farms", path: [f.clusterId, f.id, one.id] } : clusterIds.length === 1 ? { at: "farms", path: [clusterIds[0]!] } : null,
    });
  } else steps.push(notYet("Buying", "No bale cards", null));

  /* Threshing */
  const th = flow(p?.id, "Threshing");
  if (p && th) {
    const status: Status = th.lossPct > THRESHING_LOSS_HIGH_PCT ? "bad" : th.lossPct > THRESHING_LOSS_EXPECTED_PCT ? "warn" : "good";
    steps.push({
      stage: "Threshing", title: `${c.greens.length ? `${names(c.greens.map((g) => g.id), 2)} into ` : ""}${p.id}`, reached: true, status,
      statusLabel: status === "good" ? "Expected loss" : status === "warn" ? "Loss a little high" : "Loss high",
      ...th, facts: [{ label: "Lot", value: `${p.id}, ${p.offGrade ? "Off-grade" : grade(p.gradeId)}` }, { label: "Loss", value: `${pct(th.lossPct)}, expected up to ${THRESHING_LOSS_EXPECTED_PCT}%` }, { label: "Quality", value: `${th.quality} of 100` }],
      note: null, place: { at: "plant", path: [p.id] },
      problem: threshingProblem({
        lossPct: th.lossPct, inputKg: th.inputKg, usdPerKg: priceOf(p.gradeId), inputMoisture: c.bales.length ? round(ratio(sum(c.bales.map((b) => b.moisturePct * b.weightKg)), sum(c.bales.map((b) => b.weightKg))), 1) : null,
        otherLosses: d.lots.filter((l) => l.id !== p.id).map((l) => flow(l.id, "Threshing")?.lossPct).filter((v) => v !== undefined),
      }),
    });
  } else steps.push(notYet("Threshing", c.greens.length ? `${names(c.greens.map((g) => g.id), 2)} waits for threshing` : "Not threshed yet", c.greens[0] ? `${kgText(c.greens[0].currentKg)} of green leaf in the receiving store.` : null));

  /* Ageing */
  const a = p ? ageing.lots.find((l) => l.id === p.id) : undefined;
  const st = flow(p?.id, "Storage");
  if (p && (a || st)) {
    steps.push({
      stage: "Ageing", title: a ? `${p.id} in ${aisleOf(a) === "R" ? a.warehouse : `aisle ${aisleOf(a)}`}, bay ${a.bay}` : `${p.id}, used up`, when: st?.when ?? p.createdOn, reached: true,
      status: a?.status ?? "good", statusLabel: a?.statusLabel ?? "Used up",
      inputKg: st?.inputKg ?? null, outputKg: st?.outputKg ?? null, lossKg: st?.lossKg ?? null, lossPct: st?.lossPct ?? null, quality: st?.quality ?? null,
      facts: a ? [{ label: "In stock", value: kgText(a.currentKg) }, { label: "Window", value: a.daysLeft === null ? "Not started" : a.daysLeft >= 0 ? `${int(a.daysLeft)} days left, closes ${dayYear(a.windowCloses!)}` : `Closed ${dayYear(a.windowCloses!)}` },
        { label: "Moisture", value: a.moisturePct === null ? "No sample" : `${pct(a.moisturePct)}, target ${a.moistureRange[0]} to ${a.moistureRange[1]}%` },
        { label: "Store humidity", value: `${round(a.humidityPct, 0)}%, dry store ${a.humidityMaxPct}% max` }, { label: "Next", value: a.actionLabel }] : [],
      note: a?.reason ?? null, problem: a ? ageingProblem(a, ageing.shelf.find((x) => x.id === a.id)) : null, place: a ? { at: "warehouse", path: [aisleOf(a), a.id] } : null,
    });
  } else steps.push(notYet("Ageing", "Not in storage yet", null));

  /* Line */
  if (c.batch) {
    const b = c.batch, line = d.lines.find((l) => l.id === b.lineId), acts = d.actuals.filter((x) => x.batchId === b.id);
    const waste = sum(acts.map((x) => x.wasteKg)), leaf = sum(acts.map((x) => x.leafKg)), wastePct = round(ratio(waste, leaf) * 100, 2);
    const fromLot = p ? sum(d.inputs.filter((i) => i.batchId === b.id && i.lotId === p.id).map((i) => i.kg)) : 0;
    const uses = p ? new Set(d.inputs.filter((i) => i.lotId === p.id).map((i) => i.batchId)).size : 0;
    const over = line && wastePct > line.wasteLimitPct;
    const recent = b.day >= addDays(AS_OF, -FACTORY_WINDOW_DAYS);
    const blend = d.blends.find((x) => x.id === b.blendId);
    const rca = over && stopOn("factory") ? await getRca(b.lineId, FACTORY_WINDOW_DAYS) : null;
    steps.push({
      stage: "Line", title: `${b.id} on ${line?.name ?? b.lineId}`, when: b.day, reached: true, status: over ? "bad" : "good", statusLabel: over ? "Waste over limit" : "Waste in limit",
      inputKg: leaf || b.leafKg, outputKg: leaf ? leaf - waste : null, lossKg: leaf ? waste : null, lossPct: leaf ? wastePct : null, quality: null,
      facts: [{ label: "Blend", value: blend?.name ?? b.blendId }, ...(p ? [{ label: `From ${p.id}`, value: kgText(fromLot) }] : []),
        { label: "Waste", value: `${pct(wastePct, 2)}, limit ${line ? pct(line.wasteLimitPct) : "not set"}` }, ...(uses > 1 ? [{ label: "Batches with this lot", value: int(uses) }] : [])],
      note: uses > 1 ? `Showing the latest of ${int(uses)} batches that used ${p!.id}.` : null,
      problem: rca ? lineProblem(rca, p ? priceOf(p.gradeId) : 0) : null,
      place: { at: "factory", path: recent ? [b.lineId, `Maker ${b.lineId.replace(/\D/g, "")}`, b.id] : [b.lineId] },
    });
  } else {
    const plan = a?.plannedFrom ? `Planned for ${a.blend?.name ?? "its blend"} from ${dayYear(a.plannedFrom)}.` : a?.proposedFrom ? `Could be used from ${dayYear(a.proposedFrom)}.` : null;
    steps.push(notYet("Line", "Not used in a batch yet", plan));
  }

  /* Market */
  if (c.skuIds.length && c.batch) {
    const made = d.actuals.filter((x) => x.batchId === c.batch!.id);
    const lastMonth = d.shipments.reduce((m, s) => (s.month > m ? s.month : m), "");
    const shipped = d.shipments.filter((s) => s.month === lastMonth && c.skuIds.includes(s.skuId));
    const byMarket = [...new Set(shipped.map((s) => s.market))].map((m) => ({ m, ms: sum(shipped.filter((s) => s.market === m).map((s) => s.msticks)) })).sort((x, y) => y.ms - x.ms);
    const top = byMarket[0], site = top ? d.sites.find((s) => s.kind === "market" && s.name === top.m) : undefined;
    const skuNames = c.skuIds.map((s) => d.skus.find((x) => x.id === s)?.name ?? s);
    steps.push({
      stage: "Market", title: names(skuNames), when: lastMonth || null, reached: true, status: "good", statusLabel: "Shipped", problem: null,
      inputKg: null, outputKg: null, lossKg: null, lossPct: null, quality: null,
      facts: [{ label: "Made in this batch", value: msticks(sum(made.map((x) => x.msticks))) + " sticks" }, ...byMarket.map((x) => ({ label: x.m, value: `${msticks(x.ms)} sticks` }))],
      note: byMarket.length ? "Market split is the brand's shipments last month. Packs from one batch are not tracked to a region." : null,
      place: site ? { at: "markets", path: [site.id, c.skuIds[0]!] } : null,
    });
  } else steps.push(notYet("Market", "Not shipped yet", null));

  // The trail ends at the last stop that is switched on.
  const on = steps.filter((s) => (s.stage !== "Line" || stopOn("factory")) && (s.stage !== "Market" || stopOn("markets")));
  steps.splice(0, steps.length, ...on);
  const reached = steps.filter((s) => s.reached);
  const last = reached.at(-1)!;
  // What is left of every 100 kg bought, from the lot's own stage records up to the last stop reached.
  const upTo = last.stage === "Line" || last.stage === "Market" ? ["Buying", "Threshing", "Storage", "Blending", "Manufacturing"] : last.stage === "Ageing" ? ["Buying", "Threshing", "Storage"] : last.stage === "Threshing" ? ["Buying", "Threshing"] : [];
  const flows = upTo.map((s) => flow(p?.id, s)).filter((f) => !!f);
  const kept = flows.reduce((k, f) => k * ratio(f.outputKg, f.inputKg), 100);
  const worst: Status = steps.some((s) => s.status === "bad") ? "bad" : steps.some((s) => s.status === "warn") ? "warn" : "good";
  const focus = Math.max(0, steps.findIndex((s) => s.stage === c.focus));
  const where = last.stage === "Ageing" ? `is ageing as ${p!.id}` : last.stage === "Line" ? `was last used in ${c.batch!.id}` : last.stage === "Market" ? (c.kind === "sku" ? `was last made in ${c.batch!.id}${p ? `, from ${p.id}` : ""}` : `went into ${last.title} through ${c.batch!.id}`) : last.stage === "Threshing" ? `was threshed into ${p!.id}` : last.stage === "Buying" ? "is bought and waits for threshing" : "has no trail yet";
  const flag = steps.find((s) => s.status === "bad") ?? steps.find((s) => s.status === "warn");
  return {
    id, kind: c.kind, label: c.label, focus, steps, status: worst, keptPer100: flows.length ? round(kept, 1) : null,
    summary: `${c.label} ${where}.${flag ? ` ${flag.stage}: ${flag.statusLabel.toLowerCase()}.` : ""}`,
    sources: [SRC.bales, SRC.movements, SRC.lots, ...(stopOn("factory") || stopOn("markets") ? [SRC.mes] : []), ...(stopOn("markets") ? [SRC.shipments] : [])],
  };
}
