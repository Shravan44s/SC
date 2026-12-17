import "server-only";
import { rows, sql } from "@/db/client";
import { can, type Role } from "@/lib/access";
import { stopOn } from "@/lib/features";
import { AS_OF } from "@/lib/dates";
import { day, dec1, int, mt, pct, signed, usd } from "@/lib/format";
import type { Alert, Kpi, OverviewView } from "@/lib/contracts";
import { getAgeing } from "../ageing";
import { getDemand } from "../demand";
import { getExecution } from "../execution";
import { getFactory, getRca } from "../factory";
import { getCoverage } from "../genealogy";
import { getJourney } from "../journey";
import { getMaterials } from "../materials";
import { getNetwork } from "../network";
import { SRC, ratio, sum } from "../shared";

/** Lower-cases the first letter only, so names such as AMAX survive. */
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Crop bought so far against the Kinaxis supply plan, newest crop year. */
export async function getProcurement() {
  const [r] = await rows<{ year: number; bought: number; plan: number }>(sql`select p.year, p.plan, coalesce((select sum(b.weight_kg) from bale_cards b join leaf_lots l on l.id = b.lot_id where l.crop_year = p.year), 0)::float8 as bought
    from (select crop_year as year, sum(procurement_kg)::float8 as plan from supply_plan group by 1 order by 1 desc limit 1) p`);
  return { ...r!, variancePct: (ratio(r!.bought, r!.plan) - 1) * 100 };
}

export async function getOverview(role: Role): Promise<OverviewView> {
  const [factory, ageing, coverage, demand, procurement, execution, materials, journey, network] = await Promise.all([getFactory(30), getAgeing(), getCoverage(), getDemand(), getProcurement(), getExecution(30), getMaterials(), getJourney(), getNetwork()]);
  const over = factory.lines.filter((l) => l.wastePct > l.wasteLimitPct);
  const rcas = (await Promise.all(over.map((l) => getRca(l.id, 30)))).filter((r) => r !== null);
  const leaf = sum(factory.lines.map((l) => l.leafKg)), waste = ratio(sum(factory.lines.map((l) => l.wasteKg)), leaf) * 100, limit = ratio(sum(factory.lines.map((l) => l.leafKg * l.wasteLimitPct)), leaf);
  const breaches = demand.grades.filter((g) => g.breach.length), risky = ageing.lots.filter((l) => l.status === "bad");
  const slowest = rcas.map((r) => r.daysToRootCause).filter((d) => d !== null).sort((a, b) => b - a)[0] ?? null;
  const kpis: Kpi[] = [
    { id: "attainment", label: "Plan attainment", value: execution.factory.attainmentPct, unit: "%", display: pct(execution.factory.attainmentPct), detail: "Output against plan, last 30 days", status: execution.factory.status, statusLabel: execution.factory.statusLabel, href: "/?at=factory&view=plan", permission: "execution", sources: [SRC.production, SRC.mes] },
    { id: "wasteByStage", label: "Factory waste", value: waste, unit: "%", display: pct(waste, 2), detail: `Limit ${pct(limit, 2)}. Earlier stages: ${journey!.stages.filter((s) => s.name !== "Manufacturing").map((s) => `${s.name.toLowerCase()} ${pct(s.lossPct)}`).join(", ")}`, status: waste > limit ? "bad" : "good", statusLabel: waste > limit ? `${over.map((l) => l.name).join(", ")} over limit` : "Within limit", href: can(role, "factory") ? "/?at=factory&view=waste" : "/?at=plant&view=loss", permission: can(role, "factory") ? "factory" : "journey", sources: [SRC.mes, SRC.movements] },
    { id: "leafAtRisk", label: "Leaf at ageing risk", value: ageing.atRiskKg / 1000, unit: "MT", display: mt(ageing.atRiskKg), detail: `Worth ${usd(ageing.atRiskUsd)}, in ${risky.length} ${risky.length === 1 ? "lot" : "lots"}`, status: risky.length ? "bad" : "good", statusLabel: risky.length ? "Act now" : "None at risk", href: "/?at=warehouse&view=ageing", permission: "ageing", sources: [SRC.lots, SRC.lab] },
    { id: "materialShortage", label: "Material shortage", value: materials.shortageDays, unit: "days", display: `${int(materials.shortageDays)} days`, detail: "Planned production days without enough packaging", status: materials.shortageDays ? "bad" : "good", statusLabel: materials.shortageDays ? materials.materials.filter((m) => m.shortDays).map((m) => m.name).join(", ") : "Covered", href: "/?at=factory&view=materials", permission: "materials", sources: materials.sources },
    { id: "safetyBreaches", label: "Safety-stock breaches", value: breaches.length, unit: "grades", display: `${breaches.length} of ${demand.grades.length} grades`, detail: breaches.map((g) => g.gradeName).join("; ") || "All grades above target", status: breaches.length ? "warn" : "good", statusLabel: breaches.length ? "Below target" : "Above target", href: "/?at=warehouse&view=cover", permission: "demand", sources: [SRC.safety, SRC.amax, SRC.lots] },
    { id: "procurement", label: "Leaf bought against plan", value: procurement.variancePct, unit: "%", display: signed(procurement.variancePct, (v) => pct(v)), detail: `Crop ${procurement.year}: ${mt(procurement.bought)} bought, ${mt(procurement.plan)} planned`, status: Math.abs(procurement.variancePct) <= 3 ? "good" : Math.abs(procurement.variancePct) <= 10 ? "warn" : "bad", statusLabel: procurement.variancePct < -3 ? "Under plan" : procurement.variancePct > 3 ? "Over plan" : "On plan", href: "/?at=farms&view=bought", permission: "demand", sources: [SRC.supply, SRC.bales] },
    { id: "traceability", label: "Traceability", value: coverage.pct, unit: "%", display: pct(coverage.pct), detail: `${mt(coverage.totalKg - coverage.tracedKg)} used had no farm record`, status: coverage.pct >= 95 ? "good" : "warn", statusLabel: coverage.pct >= 95 ? "Complete" : "Older stock not traced", href: "/?at=farms&view=origin", permission: "genealogy", sources: [SRC.movements, SRC.bales] },
    { id: "timeToRootCause", label: "Time to root cause", value: slowest ?? 0, unit: "days", display: slowest === null ? "No open case" : `${slowest} ${slowest === 1 ? "day" : "days"}`, detail: "From waste going over the limit to a named cause", status: slowest === null ? "neutral" : slowest <= 7 ? "good" : "warn", statusLabel: slowest === null ? "Nothing to explain" : "Cause found", href: "/?at=factory&view=waste", permission: "factory", sources: [SRC.mes] },
  ];
  const alerts: Alert[] = [
    ...rcas.map((r): Alert => ({ id: `waste-${r.line.id}`, severity: "bad", title: `${r.line.name} waste is ${pct(r.wastePct)} against ${pct(r.limitPct)}`, detail: r.causes[0] ? `${r.causes[0].label} explains ${pct(r.causes[0].sharePct, 0)} of the excess.` : "No cause found yet.", action: r.actions[0] ?? "Open the root-cause report.", href: `/?at=factory&view=waste&item=${r.line.id}`, permission: "factory", module: "Manufacturing waste" })),
    ...materials.materials.filter((m) => m.status === "bad" || m.status === "warn").map((m): Alert => ({ id: `material-${m.id}`, severity: m.status as "bad" | "warn", title: m.shortDays ? `${m.name} covers ${m.coverDays} production days` : m.obsolete ? `${m.name} will be left over after ${day(m.obsolete.on)}` : `${m.name}: ${lower(m.statusLabel)}`, detail: m.shortDays ? `Stock runs out on ${day(m.runsOutOn!)}.` : m.obsolete ? `${usd(m.obsolete.leftoverUsd)} of stock is at risk from a pack change: ${lower(m.obsolete.reason)}.` : m.runsOutOn ? `Stock runs out on ${day(m.runsOutOn)}.` : "", action: m.action, href: "/?at=factory&view=materials", permission: "materials", module: "Materials and stamps" })),
    ...risky.map((l): Alert => ({ id: `ageing-${l.id}`, severity: "bad", title: `${l.id}: ${mt(l.currentKg)} near the end of its ageing window`, detail: `${l.daysLeft} days left.`, action: `${l.actionLabel}. ${l.reason}`, href: `/?at=warehouse&view=ageing&item=${l.id}`, permission: "ageing", module: "Ageing" })),
    ...(execution.factory.status === "good" ? [] : [{ id: "attainment", severity: execution.factory.status as "bad" | "warn", title: `${execution.factory.name} is ${dec1(100 - execution.factory.attainmentPct)}% under plan`, detail: execution.causes.slice(0, 2).map((c) => `${c.label}: ${dec1(c.points)} points`).join("; "), action: "Open plan and actual.", href: "/?at=factory&view=plan", permission: "execution" as const, module: "Plan and actual" }]),
    ...breaches.map((g): Alert => ({ id: `safety-${g.gradeId}`, severity: g.status === "bad" ? "bad" : "warn", title: `${g.gradeName}: ${lower(g.statusLabel)}`, detail: `${mt(g.availableKg)} in SAP, ${mt(g.amaxLevelKg)} in AMAX. Targets: Kinaxis ${mt(g.kinaxisTargetKg)}, AMAX ${mt(g.amaxTargetKg)}.`, action: g.gapKg < -1 ? `Find ${mt(-g.gapKg)} more for next quarter.` : "Check the targets and refill.", href: "/?at=warehouse&view=cover", permission: "demand", module: "Safety stock" })),
    ...ageing.lots.filter((l) => l.action === "sell").map((l): Alert => ({ id: `sell-${l.id}`, severity: "warn", title: `${l.id}: ${mt(l.currentKg)} surplus to sell`, detail: l.reason, action: l.market ? `Offer to ${l.market.name}, about ${usd(l.market.valueUsd)}.` : "Find a buyer.", href: `/?at=warehouse&view=ageing&item=${l.id}`, permission: "ageing", module: "Ageing" })),
  ];
  return { asOf: AS_OF, kpis: kpis.filter((k) => can(role, k.permission) && (k.id !== "wasteByStage" || stopOn("factory"))), alerts: alerts.filter((a) => can(role, a.permission)).sort((a, b) => Number(a.severity === "warn") - Number(b.severity === "warn")), network };
}
