import "server-only";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { AS_OF, addDays, daysBetween } from "@/lib/dates";
import { day as dayText, int, usd } from "@/lib/format";
import type { MaterialRow, MaterialsView, Status } from "@/lib/contracts";
import { SRC, ratio, round, sum } from "../shared";

/** A delivery this few production days before stock runs out is called tight. */
const TIGHT_DAYS = 3;
const ORDER_SOON_DAYS = 14;
/** 1 million sticks = 50 thousand packs of 20. */
const THOUSAND_PACKS_PER_MSTICK = 50;

/** Module 8. Kinaxis production plan x pack BOM, against stock and open orders. */
export async function getMaterials(): Promise<MaterialsView> {
  const db = await getDb();
  const [materials, orders, need, calendar] = await Promise.all([
    db.select().from(t.materials), db.select().from(t.purchaseOrders).orderBy(t.purchaseOrders.dueOn),
    rows<{ id: string; day: string; qty: number }>(sql`select b.material_id as id, p.day::text as day, sum(p.msticks * ${THOUSAND_PACKS_PER_MSTICK}::float8 * b.qty_per_thousand_packs)::float8 as qty
      from production_plan p join pack_bom b on b.sku_id = p.sku_id and b.valid_from <= p.day and (b.valid_to is null or b.valid_to >= p.day) where p.day >= ${AS_OF} group by 1, 2`),
    rows<{ day: string }>(sql`select distinct day::text as day from production_plan where day >= ${AS_OF} order by 1`)]);
  const days = calendar.map((c) => c.day), horizonTo = days.at(-1) ?? AS_OF;
  const needs = new Map(need.map((n) => [`${n.id}|${n.day}`, n.qty]));
  const short = new Set<string>();
  const view = materials.map((m): MaterialRow => {
    const needOn = (d: string) => needs.get(`${m.id}|${d}`) ?? 0;
    const open = orders.filter((o) => o.materialId === m.id), po = open[0];
    // Stock alone: how many planned production days it fully covers.
    let left = m.stock, coverDays = 0, runsOutOn: string | null = null;
    for (const d of days) { left -= needOn(d); if (left < -1e-6) { runsOutOn = d; break; } coverDays++; }
    // Short days run from that point until the next delivery, or until a new order could arrive.
    const relief = po?.dueOn ?? addDays(AS_OF, m.leadTimeDays);
    const shortList = runsOutOn && relief > runsOutOn ? days.filter((d) => d >= runsOutOn! && d < relief && needOn(d) > 0) : [];
    shortList.forEach((d) => short.add(d));
    let balance = m.stock;
    const projection = days.map((d, i) => { const prev = i ? days[i - 1]! : addDays(AS_OF, -1); balance += sum(open.filter((o) => o.dueOn > prev && o.dueOn <= d).map((o) => o.qty)); balance = Math.max(0, balance - needOn(d)); return { day: d, stock: round(balance, 1) }; });
    const month = days.filter((d) => d < addDays(AS_OF, 30)), need30 = sum(month.map(needOn));
    let obsolete: MaterialRow["obsolete"] = null;
    if (m.obsoleteOn) {
      const before = days.filter((d) => d < m.obsoleteOn!), needUntil = sum(before.map(needOn)), leftover = Math.max(0, m.stock - needUntil), daily = ratio(needUntil, before.filter((d) => needOn(d) > 0).length);
      const extraDaysToUse = daily ? Math.ceil(leftover / daily) : 0, until = days.filter((d) => d >= m.obsoleteOn!)[Math.max(0, extraDaysToUse - 1)];
      if (leftover > 0) obsolete = { on: m.obsoleteOn, replacedBy: materials.find((x) => x.id === m.replacedBy)?.name ?? m.replacedBy ?? "", reason: m.changeReason ?? "", needUntil, leftover, leftoverUsd: leftover * m.usdPerUnit, extraDaysToUse,
        recommendation: `Run the current design down: keep it for ${extraDaysToUse} more production days${until ? `, to ${dayText(until)}` : ""}, if the rules allow, or bring that volume forward before ${dayText(m.obsoleteOn)}. Otherwise about ${usd(leftover * m.usdPerUnit)} is written off.` };
    }
    const slack = runsOutOn && po && po.dueOn <= runsOutOn ? days.filter((d) => d >= po.dueOn && d < runsOutOn!).length : null;
    const orderBy = runsOutOn && !po ? addDays(runsOutOn, -m.leadTimeDays) : null;
    let status: Status = "good", statusLabel = "Covered", action = runsOutOn ? (po ? `${po.id} arrives on ${dayText(po.dueOn)}, before stock runs out.` : `Order by ${dayText(orderBy!)}.`) : "No action needed.";
    if (shortList.length) { status = "bad"; statusLabel = `Short ${shortList.length} days`; action = po ? `Bring ${po.id} forward from ${dayText(po.dueOn)} to ${dayText(runsOutOn!)} or earlier, or find ${int(sum(shortList.map(needOn)))} ${m.unit} elsewhere.` : "Place an urgent order now."; }
    else if (obsolete) { status = "warn"; statusLabel = "Write-off risk"; action = obsolete.recommendation; }
    else if (slack !== null && slack <= TIGHT_DAYS && m.stock > 0) { status = "warn"; statusLabel = "Delivery is tight"; action = `${po!.id} arrives ${slack} production ${slack === 1 ? "day" : "days"} before stock runs out. Confirm the date with ${po!.supplier}.`; }
    else if (orderBy && daysBetween(AS_OF, orderBy) <= ORDER_SOON_DAYS) { status = "warn"; statusLabel = "Order soon"; }
    return { id: m.id, name: m.name, type: m.type, unit: m.unit, stock: m.stock, onOrder: sum(open.map((o) => o.qty)), need30, dailyUse: ratio(need30, month.length), coverDays, beyondHorizon: runsOutOn === null, runsOutOn,
      nextPo: po ? { id: po.id, qty: po.qty, dueOn: po.dueOn, supplier: po.supplier } : null, shortDays: shortList.length, status, statusLabel, action, obsolete, projection };
  });
  const rank: Record<Status, number> = { bad: 0, warn: 1, good: 2, neutral: 3 };
  view.sort((a, b) => rank[a.status] - rank[b.status] || a.coverDays - b.coverDays);
  return { horizonTo, materials: view, stamps: view.find((m) => m.type === "Stamps")!, shortageDays: short.size, obsoleteUsd: sum(view.map((m) => m.obsolete?.leftoverUsd ?? 0)), sources: [SRC.production, SRC.bom] };
}
