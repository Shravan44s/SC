import "server-only";
import { and, desc, eq, gt, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { can, type Role } from "@/lib/access";
import type { AlertsView, LiveAlert } from "@/lib/contracts";
import { AS_OF, addDays } from "@/lib/dates";
import { dayYear, kg, mt, pct } from "@/lib/format";
import { placeHref } from "@/lib/places";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { aisleOf } from "@/scenes/explore/warehouse/aisles";
import { getAgeing } from "../ageing";
import { SRC } from "../shared";

/** A wet delivery is news for this many days, today included. After that it is history, and the supplier scorecard holds it. */
const NEWS_DAYS = 14;

/** What just went wrong: lots that are high risk now, and wet leaf that came in lately. Worst first, then newest. */
export async function getAlerts(role: Role): Promise<AlertsView> {
  const db = await getDb();
  const [ageing, wet] = await Promise.all([
    getAgeing(),
    db.select({ card: t.baleCards, farmer: t.farmers, cluster: t.clusters }).from(t.baleCards).innerJoin(t.farmers, eq(t.farmers.id, t.baleCards.farmerId)).innerJoin(t.clusters, eq(t.clusters.id, t.farmers.clusterId))
      .where(and(gt(t.baleCards.moisturePct, WET_AT_BUYING), gt(t.baleCards.boughtOn, addDays(AS_OF, -NEWS_DAYS)), lte(t.baleCards.boughtOn, AS_OF))).orderBy(desc(t.baleCards.boughtOn), t.baleCards.id),
  ]);
  const alerts: LiveAlert[] = [
    // No date: the score rests on today's use plan and store humidity, and neither keeps a history, so the day it crossed is not known.
    ...ageing.lots.filter((l) => l.kind === "processed" && l.status === "bad").map((l): LiveAlert => ({
      id: `high_risk:${l.id}`, kind: "high_risk", severity: "bad", at: null, title: `${l.id} is at high risk`,
      detail: `${l.gradeName}, ${mt(l.currentKg)}. ${l.daysLeft! >= 0 ? `Its ageing window closes on ${dayYear(l.windowCloses!)}, in ${l.daysLeft} days.` : `Its ageing window closed on ${dayYear(l.windowCloses!)}.`}`,
      action: `${l.actionLabel}. ${l.reason}`, href: placeHref({ at: "warehouse", view: "ageing", item: aisleOf(l), sub: l.id }), permission: "ageing",
    })),
    ...wet.map(({ card, farmer, cluster }): LiveAlert => ({
      id: `wet_delivery:${card.id}`, kind: "wet_delivery", severity: "warn", at: card.boughtOn, title: `Wet leaf from ${farmer.name}, ${pct(card.moisturePct)} moisture`,
      detail: `${card.id}, ${card.baleCount} ${card.baleCount === 1 ? "bale" : "bales"}, ${kg(card.weightKg)}, ${cluster.name}. Leaf above ${WET_AT_BUYING}% counts as wet.`,
      action: `Dry these bales before ${card.lotId} is threshed, and talk to the farmer about drying the next delivery longer.`, href: placeHref({ at: "farms", item: farmer.clusterId, sub: `${farmer.id}/${card.id}` }), permission: "genealogy",
    })),
  ];
  return { asOf: AS_OF, alerts: alerts.filter((a) => can(role, a.permission)), sources: [...(can(role, "ageing") ? [SRC.lots, SRC.lab, SRC.consumption] : []), ...(can(role, "genealogy") ? [SRC.bales] : [])] };
}
