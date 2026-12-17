import "server-only";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { can, type Role } from "@/lib/access";
import { stopOn } from "@/lib/features";
import { NEXT_QUARTER } from "@/lib/dates";
import { dayYear, dec2, int, kg } from "@/lib/format";

const perKg = (v: number) => `$${dec2(v)} a kg`;
import type { ActionBoardView, BoardAction } from "@/lib/contracts";
import { getAgeing } from "../ageing";
import { getDemand } from "../demand";
import { getFactory, getRca } from "../factory";
import { getMaterials } from "../materials";
import { SRC, ratio, round, sum } from "../shared";

const aisleOf = (l: { warehouse: string; aisle: number }) => { const m = /^Warehouse (\w+)$/.exec(l.warehouse); return m ? `${m[1]}-${l.aisle}` : "R"; };
/** Excess waste is measured over 30 days. Times this, it is a year. */
const YEAR_FROM_30_DAYS = 365 / 30;

/** One list of what to do across ageing, waste, materials and leaf cover, ranked by the money each protects. */
export async function getActions(role: Role): Promise<ActionBoardView> {
  const db = await getDb();
  const [ageing, demand, factory, materials, grades, recipe] = await Promise.all([getAgeing(), getDemand(), getFactory(30), getMaterials(), db.select().from(t.grades), db.select().from(t.blendRecipe)]);
  const price = new Map(grades.map((g) => [g.id, g.usdPerKg]));
  /** Leaf price of a blend, from its recipe. */
  const blendPrice = (blendId: string) => sum(recipe.filter((r) => r.blendId === blendId).map((r) => r.share * (price.get(r.gradeId) ?? 0)));
  const out: BoardAction[] = [];

  for (const l of ageing.lots) {
    if (l.kind !== "processed" || l.action === "hold" || l.action === "not_started") continue;
    const sell = l.action === "sell" && l.market;
    out.push({
      id: `ageing:${l.id}`, area: "ageing", title: `${l.actionLabel}: ${l.id}`, step: l.reason, why: `${l.gradeName}, ${kg(l.currentKg)}, ${l.statusLabel.toLowerCase()}`,
      valueUsd: round(sell ? l.market!.valueUsd : l.valueUsd, 0), basis: sell ? `What ${l.market!.name} usually pay, ${perKg(l.market!.usdPerKg)}` : "Book value of the lot, at risk if it is not acted on",
      status: l.status === "good" ? "warn" : l.status, due: l.windowCloses, place: { at: "warehouse", view: "ageing", path: [aisleOf(l), l.id] }, permission: "ageing",
    });
  }

  const over = factory.lines.filter((l) => l.wastePct > l.wasteLimitPct);
  for (const r of (await Promise.all(over.map((l) => getRca(l.id, 30)))).filter((x) => x !== null)) {
    const line = factory.lines.find((l) => l.id === r.line.id)!, leafUsd = ratio(sum(line.blends.map((b) => blendPrice(b.id))), line.blends.length);
    const top = [...r.causes].sort((a, b) => b.sharePct - a.sharePct)[0];
    out.push({
      id: `waste:${r.line.id}`, area: "waste", title: `Cut waste on ${r.line.name}`, step: r.actions[0] ?? "Find the cause of the extra waste.",
      why: `${round(r.wastePct, 2)}% waste against a ${r.limitPct}% limit${top ? `; ${top.label} explains ${Math.round(top.sharePct)}%` : ""}`,
      valueUsd: round(r.excessKg * leafUsd * YEAR_FROM_30_DAYS, 0), basis: `${kg(r.excessKg)} of leaf above the limit in 30 days at ${perKg(leafUsd)}, counted over a year`,
      status: "bad", due: null, place: { at: "factory", view: "waste", path: [r.line.id] }, permission: "factory",
    });
  }

  // A material running out stops the factory. Its value is the leaf that would stand still for those days.
  const prodDays = new Set(factory.daily.map((d) => d.day)).size;
  const leafPerDay = ratio(sum(factory.lines.map((l) => l.leafKg)), prodDays), leafPrice = ratio(sum(factory.lines.map((l) => l.leafKg * ratio(sum(l.blends.map((b) => blendPrice(b.id))), l.blends.length))), sum(factory.lines.map((l) => l.leafKg)));
  for (const m of materials.materials) {
    if (m.shortDays > 0) out.push({
      id: `material:${m.id}`, area: "materials", title: `${m.name} runs out`, step: m.action, why: `Short for ${int(m.shortDays)} production days from ${dayYear(m.runsOutOn!)}`,
      valueUsd: round(m.shortDays * leafPerDay * leafPrice, 0), basis: `${int(m.shortDays)} days of production standing still, ${kg(leafPerDay)} of leaf a day at ${perKg(leafPrice)}`,
      status: "bad", due: m.runsOutOn, place: { at: "factory", view: "materials", path: [] }, permission: "materials",
    });
    if (m.obsolete && m.obsolete.leftoverUsd > 0) out.push({
      id: `obsolete:${m.id}`, area: "materials", title: `Use up ${m.name}`, step: m.obsolete.recommendation, why: `Replaced by ${m.obsolete.replacedBy} on ${dayYear(m.obsolete.on)}`,
      valueUsd: round(m.obsolete.leftoverUsd, 0), basis: "Stock left when the design changes, written off if not used", status: "warn", due: m.obsolete.on, place: { at: "factory", view: "materials", path: [] }, permission: "materials",
    });
  }

  for (const g of demand.grades) {
    const short = Math.max(0, -g.gapKg), belowAmax = Math.max(0, g.amaxTargetKg - g.amaxLevelKg), missing = Math.max(short, belowAmax);
    if (!missing || !g.breach.length) continue;
    out.push({
      id: `cover:${g.gradeId}`, area: "cover", title: `Cover ${g.gradeName} for ${demand.quarter.label}`,
      step: short ? `Buy or reallocate ${kg(short)} of ${g.gradeName} before ${demand.quarter.label} starts.` : `Raise ${g.gradeName} stock by ${kg(belowAmax)} to the AMAX target.`,
      why: `Below ${g.breach.join(" and ")} target`, valueUsd: round(missing * (price.get(g.gradeId) ?? 0), 0), basis: `${kg(missing)} short, at the book price of ${perKg(price.get(g.gradeId) ?? 0)}`,
      status: g.status === "good" ? "warn" : g.status, due: NEXT_QUARTER.from, place: { at: "warehouse", view: "cover", path: [] }, permission: "demand",
    });
  }

  const actions = out.filter((a) => can(role, a.permission) && a.valueUsd > 0).sort((a, b) => b.valueUsd - a.valueUsd);
  return { actions, totalUsd: sum(actions.map((a) => a.valueUsd)), sources: [SRC.lots, ...(stopOn("factory") ? [SRC.mes, SRC.bom] : []), SRC.demand, SRC.amax] };
}
