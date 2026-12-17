import "server-only";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { dec1, int, month, mt, pct } from "@/lib/format";
import type { FlowStatus, NetworkFlow, NetworkSite, NetworkView, Status } from "@/lib/contracts";
import { stopOn } from "@/lib/features";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { getExecution } from "../execution";
import { SRC, ratio } from "../shared";

const flowStatus = (r: number): FlowStatus => (r >= 0.98 ? "on_plan" : r >= 0.92 ? "at_risk" : "delayed");
const RANK: Record<FlowStatus, number> = { on_plan: 0, at_risk: 1, delayed: 2 };
const STATUS: Record<FlowStatus, Status> = { on_plan: "good", at_risk: "warn", delayed: "bad" };
/** A cluster is at risk when more than this share of its leaf arrives too wet. */
const WET_SHARE = 0.25;

/** The supply network: sites, and leaf and product movements between them. */
export async function getNetwork(): Promise<NetworkView> {
  const db = await getDb();
  const [sites, clusters, [lots], [used], execution] = await Promise.all([
    db.select().from(t.sites),
    rows<{ id: string; kg: number; moisture: number; wet: number; farmers: number; cards: number }>(sql`select f.cluster_id as id, sum(b.weight_kg)::float8 as kg, (sum(b.weight_kg * b.moisture_pct) / sum(b.weight_kg))::float8 as moisture, (coalesce(sum(b.weight_kg) filter (where b.moisture_pct > ${WET_AT_BUYING}), 0) / sum(b.weight_kg))::float8 as wet, count(distinct f.id)::int as farmers, count(*)::int as cards from bale_cards b join farmers f on f.id = b.farmer_id group by 1`),
    rows<{ packed: number; stock: number; green: number; n: number }>(sql`select sum(initial_kg) filter (where kind = 'processed')::float8 as packed, sum(current_kg) filter (where kind = 'processed')::float8 as stock, sum(current_kg) filter (where kind = 'green')::float8 as green, count(*) filter (where kind = 'processed')::int as n from leaf_lots`),
    rows<{ actual: number; plan: number }>(sql`select (select sum(leaf_kg) from production_actuals where day >= d.start)::float8 as actual, (select sum(leaf_kg) from consumption_plan where day >= d.start and day <= d.stop)::float8 as plan
      from (select max(day) - 29 as start, max(day) as stop from production_actuals) d`),
    getExecution(30)]);
  const site = (kind: string) => sites.find((s) => s.kind === kind && !s.summaryOnly)!;
  const plant = site("plant"), store = site("warehouse"), factory = site("factory");
  type Draft = Omit<NetworkFlow, "weight">;
  const flow = (from: string, to: string, kind: "leaf" | "product", volume: number, status: FlowStatus, reason: string): Draft => ({ id: `${from}-${to}`, from, to, kind, volume, unit: kind === "leaf" ? "MT" : "M sticks", status, reason, summaryOnly: false });
  const leafRatio = ratio(used!.actual, used!.plan);
  const drafts: Draft[] = [
    ...clusters.map((c) => flow(c.id, plant.id, "leaf", c.kg / 1000, c.wet > WET_SHARE ? "at_risk" : "on_plan", c.wet > WET_SHARE ? `${pct(c.wet * 100, 0)} of its leaf arrived above ${WET_AT_BUYING}% moisture` : `Moisture at buying averaged ${dec1(c.moisture)}%`)),
    flow(plant.id, store.id, "leaf", lots!.packed / 1000, "on_plan", `${lots!.n} lots packed`),
    flow(store.id, factory.id, "leaf", used!.actual / 1000, flowStatus(leafRatio), `${pct(leafRatio * 100, 0)} of planned leaf was used in 30 days`),
    // With the factory switched off, its lanes start at the warehouse, the last stop shown before the markets.
    ...execution.markets.flatMap((m) => { const s = sites.find((x) => x.name === m.name); return s ? [flow(stopOn("factory") ? factory.id : store.id, s.id, "product", m.actual, flowStatus(m.attainmentPct / 100), `Shipped ${pct(m.attainmentPct)} of ${month(execution.marketMonth)} demand`)] : []; }),
  ];
  const max = (d: Draft) => Math.max(...drafts.filter((x) => x.kind === d.kind && x.unit === d.unit).map((x) => x.volume));
  const flows = drafts.map((d) => ({ ...d, weight: d.volume / max(d) }));
  const worst = (id: string): Status => { const touching = flows.filter((f) => f.from === id || f.to === id); return STATUS[touching.map((f) => f.status).sort((a, b) => RANK[b] - RANK[a])[0] ?? "on_plan"]; };
  const view = sites.map((s): NetworkSite => {
    const c = clusters.find((x) => x.id === s.id), inbound = flows.filter((f) => f.to === s.id), m = execution.markets.find((x) => x.name === s.name);
    const stats = c ? [{ label: "Farmers", value: int(c.farmers) }, { label: "Leaf bought", value: mt(c.kg) }, { label: "Moisture at buying", value: pct(c.moisture) }]
      : s.kind === "plant" ? [{ label: "Green leaf waiting", value: mt(lots!.green) }, { label: "Lots packed", value: int(lots!.n) }]
      : s.kind === "warehouse" ? [{ label: "Packed leaf in stock", value: mt(lots!.stock) }]
      : s.kind === "factory" ? [{ label: "Output against plan", value: pct(execution.factory.attainmentPct) }, { label: "Leaf used in 30 days", value: mt(used!.actual) }]
      : m ? [{ label: `Shipped in ${month(execution.marketMonth)}`, value: `${dec1(m.actual)} M sticks` }, { label: "Share of demand", value: pct(m.attainmentPct) }] : [];
    const own = s.kind === "factory" && !s.summaryOnly ? execution.factory.status : s.kind === "market" || s.kind === "cluster" ? worst(s.id) : STATUS[inbound.map((f) => f.status).sort((a, b) => RANK[b] - RANK[a])[0] ?? "on_plan"];
    const href = s.summaryOnly ? null : { cluster: "/?at=farms", plant: "/?at=plant", warehouse: "/?at=warehouse", factory: "/?at=factory", market: "/?at=markets" }[s.kind] ?? null;
    return { id: s.id, name: s.name, kind: s.kind as NetworkSite["kind"], country: s.country, lat: s.lat, lng: s.lng, summaryOnly: s.summaryOnly, status: own, stats, href };
  });
  const shown = view.filter((s) => (s.kind !== "factory" || stopOn("factory")) && (s.kind !== "market" || stopOn("markets"))), ids = new Set(shown.map((s) => s.id));
  return { sites: shown, flows: flows.filter((f) => ids.has(f.from) && ids.has(f.to)), sources: [SRC.bales, SRC.movements, ...(stopOn("factory") ? [SRC.mes] : []), ...(stopOn("markets") ? [SRC.shipments, SRC.demand] : [])] };
}
