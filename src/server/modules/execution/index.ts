import "server-only";
import { and, gte, lte } from "drizzle-orm";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { addDays, toMs } from "@/lib/dates";
import { dec1, dayYear } from "@/lib/format";
import type { ExecutionView, PlanRow } from "@/lib/contracts";
import { narrate } from "@/server/ai/narrative";
import { SRC, attainmentStatus, groupBy, ratio, round, sum, windowOf } from "../shared";

const row = (id: string, name: string, plan: number, actual: number): PlanRow => { const attainmentPct = ratio(actual, plan) * 100; return { id, name, plan, actual, gap: actual - plan, attainmentPct, ...attainmentStatus(attainmentPct) }; };
const monday = (d: string) => addDays(d, -((new Date(toMs(d)).getUTCDay() + 6) % 7));
/** Causes below this many points are grouped together. */
const SMALL = 0.3;

/** Module 7. Kinaxis plan against actual output and shipments, with the gap split by cause. */
export async function getExecution(days: number): Promise<ExecutionView> {
  const { from, to } = windowOf(days), db = await getDb();
  const [lines, skus, plan, actual, stops, markets, marketSkus] = await Promise.all([
    db.select().from(t.factoryLines).orderBy(t.factoryLines.id), db.select().from(t.skus).orderBy(t.skus.id), db.select().from(t.productionPlan).where(and(gte(t.productionPlan.day, from), lte(t.productionPlan.day, to))),
    db.select().from(t.productionActuals).where(and(gte(t.productionActuals.day, from), lte(t.productionActuals.day, to))),
    rows<{ lineId: string; reason: string; category: string; minutes: number; stops: number; msticks: number }>(sql`select s.line_id as "lineId", s.reason, s.category, sum(s.minutes)::float8 as minutes, count(*)::int as stops, sum(s.minutes * p.msticks / 1440)::float8 as msticks
      from machine_stops s join (select day, line_id, sum(msticks) as msticks from production_plan group by 1, 2) p on p.day = s.day and p.line_id = s.line_id where s.day between ${from} and ${to} group by 1, 2, 3 order by msticks desc`),
    rows<{ market: string; month: string; plan: number; actual: number }>(sql`select d.market, d.month::text as month, sum(d.msticks)::float8 as plan, sum(s.msticks)::float8 as actual
      from demand_plan d join shipments s on s.month = d.month and s.market = d.market and s.sku_id = d.sku_id where d.month = (select max(month) from shipments) group by 1, 2 order by 1`),
    // Same month and join as `markets`, split by SKU, so a region's rows add up to its total.
    rows<{ market: string; skuId: string; name: string; blendId: string; blendName: string; plan: number; actual: number }>(sql`select d.market, d.sku_id as "skuId", k.name, b.id as "blendId", b.name as "blendName", sum(d.msticks)::float8 as plan, sum(s.msticks)::float8 as actual
      from demand_plan d join shipments s on s.month = d.month and s.market = d.market and s.sku_id = d.sku_id join skus k on k.id = d.sku_id join blends b on b.id = k.blend_id
      where d.month = (select max(month) from shipments) group by 1, 2, 3, 4, 5 order by 1, 2`)]);
  const planned = sum(plan.map((p) => p.msticks)), made = sum(actual.map((a) => a.msticks)), gap = planned - made;
  const points = (m: number) => ratio(m, planned) * 100;
  const factory = row("FACTORY", lines[0]?.factory ?? "Factory", planned, made);
  const big = stops.filter((s) => points(s.msticks) >= SMALL), small = stops.filter((s) => points(s.msticks) < SMALL);
  const lineName = (id: string) => lines.find((l) => l.id === id)!.name;
  const causes: ExecutionView["causes"] = big.map((s) => ({ id: `${s.lineId}-${s.reason}`.toLowerCase().replace(/\W+/g, "-"), label: `${s.reason}, ${lineName(s.lineId)}`, lineId: s.lineId, msticks: s.msticks, points: points(s.msticks), detail: `${s.stops} stops, ${dec1(s.minutes / 60)} hours` }));
  if (small.length) causes.push({ id: "short-stops", label: "Short stops, all lines", lineId: null, msticks: sum(small.map((s) => s.msticks)), points: points(sum(small.map((s) => s.msticks))), detail: `${sum(small.map((s) => s.stops))} stops, ${dec1(sum(small.map((s) => s.minutes)) / 60)} hours` });
  const rest = gap - sum(stops.map((s) => s.msticks));
  if (Math.abs(points(rest)) >= 0.05) causes.push({ id: "speed", label: rest > 0 ? "Running below planned speed" : "Running above planned speed", lineId: null, msticks: rest, points: points(rest), detail: "What is left after recorded stops" });
  const weekOf = (xs: { day: string; msticks: number }[]) => new Map([...groupBy(xs, (x) => monday(x.day))].map(([k, v]) => [k, sum(v.map((x) => x.msticks))]));
  const wp = weekOf(plan), wa = weekOf(actual);
  const under = factory.attainmentPct < 98;
  const template = `${factory.name} made ${dec1(made)} million sticks from ${dayYear(from)} to ${dayYear(to)} against a plan of ${dec1(planned)} million, ${dec1(Math.abs(points(gap)))}% ${gap >= 0 ? "under" : "over"} plan.` +
    (under && causes.length ? ` The largest causes are ${causes.filter((c) => c.points >= SMALL).slice(0, 2).map((c) => `${c.label} (${dec1(c.points)} points)`).join(" and ")}.` : " Output is close to plan.");
  const facts = { factory: factory.name, from, to, plannedMillionSticks: round(planned, 1), actualMillionSticks: round(made, 1), attainmentPct: round(factory.attainmentPct, 1), gapPoints: round(points(gap), 1), causes: causes.map((c) => ({ label: c.label, points: round(c.points, 1), millionSticks: round(c.msticks, 1), detail: c.detail })), lines: lines.map((l) => ({ name: l.name, attainmentPct: round(ratio(sum(actual.filter((a) => a.lineId === l.id).map((a) => a.msticks)), sum(plan.filter((p) => p.lineId === l.id).map((p) => p.msticks))) * 100, 1) })) };
  return {
    from, to, factory,
    lines: lines.map((l) => row(l.id, l.name, sum(plan.filter((p) => p.lineId === l.id).map((p) => p.msticks)), sum(actual.filter((a) => a.lineId === l.id).map((a) => a.msticks)))),
    skus: skus.map((s) => row(s.id, s.name, sum(plan.filter((p) => p.skuId === s.id).map((p) => p.msticks)), sum(actual.filter((a) => a.skuId === s.id).map((a) => a.msticks)))),
    markets: markets.map((m) => row(m.market, m.market, m.plan, m.actual)),
    marketSkus: marketSkus.map((m) => { const r = row(m.skuId, m.name, m.plan, m.actual); return { market: m.market, skuId: m.skuId, name: r.name, blend: { id: m.blendId, name: m.blendName }, plan: r.plan, actual: r.actual, attainmentPct: r.attainmentPct, status: r.status, statusLabel: r.statusLabel }; }), marketMonth: markets[0]?.month ?? from,
    causes, weekly: [...wp].sort(([a], [b]) => a.localeCompare(b)).map(([week, p]) => ({ week, plan: p, actual: wa.get(week) ?? 0 })), narrative: await narrate("execution", facts, template), sources: [SRC.production, SRC.demand, SRC.mes, SRC.shipments],
  };
}
