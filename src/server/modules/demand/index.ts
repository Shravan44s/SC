import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, rows, sql } from "@/db/client";
import * as t from "@/db/schema";
import { AS_OF, NEXT_QUARTER, addDays, daysBetween } from "@/lib/dates";
import type { BlendDemand, DemandView, GradeCover } from "@/lib/contracts";
import { SRC, round, sum } from "../shared";

/** Weeks in the planning quarter, from its own dates. */
const QUARTER_WEEKS = round((daysBetween(NEXT_QUARTER.from, NEXT_QUARTER.to) + 1) / 7, 1);

/** Module 1. Leaf needed = blend demand x recipe share / processing yield. */
export async function getDemand(): Promise<DemandView> {
  const db = await getDb();
  const [blends, recipe, grades, lots, targets, amax, demand, monthly] = await Promise.all([
    db.select().from(t.blends).orderBy(t.blends.id), db.select().from(t.blendRecipe), db.select().from(t.grades).orderBy(t.grades.id),
    db.select().from(t.leafLots).where(eq(t.leafLots.kind, "processed")), db.select().from(t.safetyStockTargets), db.select().from(t.amaxLevels),
    db.select({ blendId: t.demandPlan.blendId, kg: sql<number>`sum(${t.demandPlan.blendKg})`.mapWith(Number) }).from(t.demandPlan)
      .where(and(gte(t.demandPlan.month, NEXT_QUARTER.from), lte(t.demandPlan.month, NEXT_QUARTER.to))).groupBy(t.demandPlan.blendId),
    rows<{ month: string; blendId: string; leafKg: number }>(sql`select d.month::text as month, d.blend_id as "blendId", sum(d.blend_kg / b.process_yield)::float8 as "leafKg"
      from demand_plan d join blends b on b.id = d.blend_id group by 1, 2 order by 1, 2`),
  ]);
  const stock = (f: (l: (typeof lots)[number]) => boolean) => sum(lots.filter(f).map((l) => l.currentKg));
  const blendViews: BlendDemand[] = blends.map((b) => {
    const demandKg = demand.find((d) => d.blendId === b.id)?.kg ?? 0;
    const leafNeededKg = demandKg / b.processYield;
    const offGradeKg = stock((l) => l.blendId === b.id && l.offGrade);
    const availableKg = stock((l) => l.blendId === b.id);
    return {
      blend: { id: b.id, name: b.name }, demandKg, yieldPct: b.processYield * 100, leafNeededKg, availableKg, offGradeKg, gapKg: availableKg - leafNeededKg,
      byGrade: recipe.filter((r) => r.blendId === b.id).sort((x, y) => y.share - x.share).map((r) => {
        const needKg = leafNeededKg * r.share, have = stock((l) => l.blendId === b.id && l.gradeId === r.gradeId && !l.offGrade);
        return { gradeId: r.gradeId, gradeName: grades.find((g) => g.id === r.gradeId)!.name, sharePct: r.share * 100, needKg, availableKg: have, gapKg: round(have - needKg, 3) };
      }),
    };
  });
  const cover: GradeCover[] = grades.filter((g) => recipe.some((r) => r.gradeId === g.id)).map((g) => {
    const needKg = sum(blendViews.flatMap((b) => b.byGrade.filter((x) => x.gradeId === g.id).map((x) => x.needKg)));
    const availableKg = stock((l) => l.gradeId === g.id && !l.offGrade);
    const kinaxisTargetKg = targets.find((x) => x.gradeId === g.id)?.targetKg ?? 0;
    const level = amax.filter((x) => x.gradeId === g.id);
    const amaxTargetKg = sum(level.map((x) => x.targetKg)), amaxLevelKg = sum(level.map((x) => x.levelKg));
    const breach: GradeCover["breach"] = [];
    if (availableKg < kinaxisTargetKg - 1) breach.push("Kinaxis");
    if (amaxLevelKg < amaxTargetKg - 1) breach.push("AMAX");
    const gapKg = round(availableKg - needKg, 3), short = gapKg < -1;
    const [status, statusLabel] = breach.length === 2 ? (["bad", "Below both targets"] as const) : breach.length ? (["warn", `Below ${breach[0]} target`] as const)
      : short ? (["warn", `Short for ${NEXT_QUARTER.label}`] as const) : (["good", "Covered"] as const);
    const weeklyNeedKg = needKg / QUARTER_WEEKS, weeks = (kg: number) => (weeklyNeedKg > 0 ? round(kg / weeklyNeedKg, 1) : 0);
    const toSafety = weeklyNeedKg > 0 ? ((availableKg - kinaxisTargetKg) / weeklyNeedKg) * 7 : Infinity;
    return { gradeId: g.id, gradeName: g.name, needKg, availableKg, gapKg, kinaxisTargetKg, amaxTargetKg, amaxLevelKg, status, statusLabel, breach, targetsDiffer: Math.abs(kinaxisTargetKg - amaxTargetKg) > 1,
      weeklyNeedKg: round(weeklyNeedKg, 0), coverWeeks: weeks(availableKg), kinaxisWeeks: weeks(kinaxisTargetKg), amaxWeeks: weeks(amaxTargetKg), quarterWeeks: QUARTER_WEEKS,
      safetyHitOn: toSafety < 366 ? addDays(AS_OF, Math.max(0, Math.floor(toSafety))) : null };
  });
  return { quarter: { ...NEXT_QUARTER }, blends: blendViews, grades: cover, monthly, sources: [SRC.demand, SRC.safety, SRC.recipe, SRC.lots, SRC.amax] };
}
