import "server-only";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { ROLE_INFO, can, type Role } from "@/lib/access";
import type { ReportDelivery, ReportFigure, ReportView, Source } from "@/lib/contracts";
import { AS_OF, addDays } from "@/lib/dates";
import { day, dayYear, int, kg, mt, usd } from "@/lib/format";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { getActions } from "../actions";
import { getAgeing } from "../ageing";
import { getJourney } from "../journey";
import { SRC, groupBy, sum } from "../shared";

/** One page holds this much. Anything past it is summed up in a line. */
const MAX_ACTIONS = 5, MAX_DELIVERIES = 6;
const many = (n: number, one: string, more = `${one}s`) => `${int(n)} ${n === 1 ? one : more}`;
/** The seven days that end on the as-of date, and the seven before them. */
export const REPORT_WEEK = { from: addDays(AS_OF, -6), to: AS_OF } as const;
const WEEK_BEFORE = { from: addDays(AS_OF, -13), to: addDays(AS_OF, -7) } as const;

async function getDeliveries(week: { from: string; to: string }): Promise<ReportDelivery[]> {
  const found = await (await getDb()).select({ id: t.baleCards.id, day: t.baleCards.boughtOn, farmer: t.farmers.name, cluster: t.clusters.name, kg: t.baleCards.weightKg, moisturePct: t.baleCards.moisturePct })
    .from(t.baleCards).innerJoin(t.farmers, eq(t.farmers.id, t.baleCards.farmerId)).innerJoin(t.clusters, eq(t.clusters.id, t.farmers.clusterId))
    .where(and(gte(t.baleCards.boughtOn, week.from), lte(t.baleCards.boughtOn, week.to))).orderBy(asc(t.baleCards.boughtOn), asc(t.baleCards.id));
  return found.map((d) => ({ ...d, wet: d.moisturePct > WET_AT_BUYING }));
}

/** What the rows leave out. Roles that do not see farmers get the week by cluster instead of rows. */
function weekNote(all: ReportDelivery[], shown: ReportDelivery[], named: boolean): string | null {
  if (!all.length) return "No leaf was delivered this week.";
  if (!named) return `${[...groupBy(all, (d) => d.cluster)].map(([c, ds]) => `${c}: ${many(ds.length, "delivery", "deliveries")}, ${kg(sum(ds.map((d) => d.kg)))}`).join(". ")}.`;
  const rest = all.filter((d) => !shown.includes(d)), wet = rest.filter((d) => d.wet).length;
  return rest.length ? `And ${many(rest.length, "more delivery", "more deliveries")}, ${kg(sum(rest.map((d) => d.kg)))}, ${wet ? `${int(wet)} of them wet` : "all dry"}.` : null;
}

/** The week on one page. Blocks the role cannot see are left out, and its sources with them. */
export async function getReport(role: Role): Promise<ReportView> {
  const ageingOn = can(role, "ageing"), named = can(role, "genealogy"), buying = named || can(role, "demand");
  const [board, ageing, journey, week, before] = await Promise.all([getActions(role), ageingOn ? getAgeing() : null, can(role, "journey") ? getJourney() : null, buying ? getDeliveries(REPORT_WEEK) : null, buying ? getDeliveries(WEEK_BEFORE) : []]);
  const figures: ReportFigure[] = [], says: string[] = [];

  if (week) {
    const kilos = sum(week.map((d) => d.kg)), wasKilos = sum(before.map((d) => d.kg)), diff = Math.round(kilos) - Math.round(wasKilos), wet = week.filter((d) => d.wet).length;
    figures.push({
      id: "bought", label: "Bought this week", value: kilos, display: kg(kilos), detail: `In ${many(week.length, "delivery", "deliveries")}`, bad: false,
      change: !before.length ? (week.length ? "None the week before" : null) : diff ? `${kg(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the week before` : "Same as the week before",
    });
    if (named) figures.push({ id: "wet", label: "Wet deliveries", value: wet, display: int(wet), detail: `Above ${WET_AT_BUYING}% moisture`, bad: wet > 0, change: before.length ? `${int(before.filter((d) => d.wet).length)} the week before` : null });
    const wetText = !named ? "" : !wet ? ", and all of it was dry" : wet < week.length ? `, and ${int(wet)} arrived wet` : week.length === 1 ? ", and it arrived wet" : week.length === 2 ? ", and both arrived wet" : ", and all of them arrived wet";
    says.push(week.length ? `${many(week.length, "delivery", "deliveries")} came in this week, ${kg(kilos)} in all${wetText}.` : "No leaf was delivered this week.");
  }
  let nextLot: string | null = null;
  if (ageing) {
    const stocked = ageing.lots.filter((l) => l.currentKg > 0), risky = stocked.filter((l) => l.status === "bad");
    figures.push({ id: "store", label: "Leaf in store", value: ageing.totalKg, display: mt(ageing.totalKg), detail: `In ${many(stocked.length, "lot")}`, change: null, bad: false });
    figures.push({ id: "risk", label: "Leaf at ageing risk", value: ageing.atRiskKg, display: mt(ageing.atRiskKg), detail: risky.length ? `Worth ${usd(ageing.atRiskUsd)}, in ${many(risky.length, "lot")}` : "No lot is at high risk", change: null, bad: risky.length > 0 });
    says.push(risky.length ? `${mt(ageing.atRiskKg)} of leaf in store, worth ${usd(ageing.atRiskUsd)}, may age too long. Act on ${risky[0]!.id} first.` : "No leaf in store is at high ageing risk.");
    const next = stocked.filter((l) => l.kind === "processed" && l.windowCloses !== null && l.daysLeft !== null).sort((a, b) => a.windowCloses!.localeCompare(b.windowCloses!) || a.id.localeCompare(b.id))[0];
    if (next) nextLot = `${next.id} (${next.gradeName}, ${mt(next.currentKg)}) ${next.daysLeft! < 0 ? `passed its best use date on ${dayYear(next.windowCloses!)}` : `must be used soonest: by ${dayYear(next.windowCloses!)}, in ${many(next.daysLeft!, "day")}`}.`;
  } else if (board.actions[0]) says.push(`The most valuable thing to do now: ${board.actions[0].title}, worth ${usd(board.actions[0].valueUsd)}.`);

  // Wet leaf is the news, so it keeps its place when a busy week has to be cut. Rows then read in date order again.
  const kept = new Set([...(week ?? [])].sort((a, b) => Number(b.wet) - Number(a.wet) || b.day.localeCompare(a.day)).slice(0, MAX_DELIVERIES));
  const shown = named && week ? week.filter((d) => kept.has(d)) : [];
  const last = journey?.stages.at(-1);
  const sources = [...(week ? [SRC.bales] : []), ...board.sources, ...(ageing?.sources ?? []), ...(journey?.sources ?? [])];
  return {
    asOf: AS_OF, ...REPORT_WEEK, range: `${day(REPORT_WEEK.from)} to ${dayYear(REPORT_WEEK.to)}`, role, roleLabel: ROLE_INFO[role].label, fileName: `leaf-to-line-weekly-${AS_OF}.pdf`,
    headline: says.join(" "), figures, actions: board.actions.slice(0, MAX_ACTIONS).map(({ id, title, step, valueUsd, due }) => ({ id, title, step, valueUsd, due })),
    week: week && { deliveries: shown, note: weekNote(week, shown, named) }, nextLot,
    loss: journey && last ? { stages: journey.stages.map(({ name, lossPct, plannedLoss }) => ({ name, lossPct, plannedLoss })), note: `All lots so far. Of every 100 kg bought, ${int(last.remainingPer100)} kg is left after ${last.name.toLowerCase()}.` } : null,
    sources: [...new Map(sources.map((s): [string, Source] => [`${s.system}|${s.detail}`, s])).values()],
  };
}
