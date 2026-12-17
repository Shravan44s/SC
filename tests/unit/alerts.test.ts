import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as t from "@/db/schema";
import { can } from "@/lib/access";
import { AS_OF, addDays } from "@/lib/dates";
import { WET_AT_BUYING } from "@/lib/thresholds";
import { getAgeing } from "@/server/modules/ageing";
import { getAlerts } from "@/server/modules/alerts";
import { freshDb } from "./setup-db";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { db = await freshDb(); });
const of = async (kind: string, role: Parameters<typeof getAlerts>[0] = "executive") => (await getAlerts(role)).alerts.filter((a) => a.kind === kind);

describe("alerts", () => {
  it("finds this week's two wet deliveries, newest first, each opening its own bale", async () => {
    const wet = await of("wet_delivery"), farmers = await db.select().from(t.farmers), cards = await db.select().from(t.baleCards);
    expect(wet.map((a) => a.at)).toEqual(["2026-12-15", "2026-12-14"]);
    for (const a of wet) {
      const card = cards.find((c) => `wet_delivery:${c.id}` === a.id)!, farmer = farmers.find((f) => f.id === card.farmerId)!;
      expect(card.moisturePct).toBeGreaterThan(WET_AT_BUYING);
      expect(a.at).toBe(card.boughtOn);
      expect(a.title).toContain(farmer.name);
      expect(a.title).toContain(`${card.moisturePct}%`);
      const q = new URL(a.href, "http://localhost").searchParams;
      expect([q.get("at"), q.get("item"), q.get("sub")]).toEqual(["farms", "C3", `${farmer.id}/${card.id}`]);
    }
  });
  it("leaves out wet deliveries older than 14 days, dated ahead, or not wet enough", async () => {
    const all = await db.select().from(t.baleCards), listed = new Set((await of("wet_delivery")).map((a) => a.id));
    // The 2025 crop has plenty of wet cards. None of them is news.
    expect(all.filter((c) => c.moisturePct > WET_AT_BUYING).length).toBeGreaterThan(listed.size);
    const card = all.find((c) => listed.has(`wet_delivery:${c.id}`))!, id = `wet_delivery:${card.id}`;
    const shown = async (set: Partial<typeof card>) => { await db.update(t.baleCards).set({ ...card, ...set }).where(eq(t.baleCards.id, card.id)); return (await of("wet_delivery")).some((a) => a.id === id); };
    try {
      expect(await shown({ boughtOn: addDays(AS_OF, -14) })).toBe(false);
      expect(await shown({ boughtOn: addDays(AS_OF, -13) })).toBe(true);
      expect(await shown({ boughtOn: AS_OF })).toBe(true);
      expect(await shown({ boughtOn: addDays(AS_OF, 1) })).toBe(false);
      expect(await shown({ moisturePct: WET_AT_BUYING })).toBe(false);
    } finally { await db.update(t.baleCards).set(card).where(eq(t.baleCards.id, card.id)); }
  });
  it("lists exactly the processed lots that ageing calls high risk, above wet deliveries and without a made-up date", async () => {
    const risky = (await getAgeing()).lots.filter((l) => l.kind === "processed" && l.status === "bad"), { alerts } = await getAlerts("executive");
    expect(risky.length).toBeGreaterThan(0);
    expect(alerts.slice(0, risky.length).map((a) => a.id)).toEqual(risky.map((l) => `high_risk:${l.id}`));
    for (const [i, l] of risky.entries()) {
      expect(alerts[i]).toMatchObject({ at: null, severity: "bad" });
      const q = new URL(alerts[i]!.href, "http://localhost").searchParams;
      expect([q.get("at"), q.get("view"), q.get("item"), q.get("sub")]).toEqual(["warehouse", "ageing", `${l.warehouse.replace("Warehouse ", "")}-${l.aisle}`, l.id]);
    }
  });
  it("shows each role only what it may open", async () => {
    const kinds = async (role: Parameters<typeof getAlerts>[0]) => { const { alerts } = await getAlerts(role); expect(alerts.every((a) => can(role, a.permission))).toBe(true); return [...new Set(alerts.map((a) => a.kind))]; };
    expect(await kinds("executive")).toEqual(["high_risk", "wet_delivery"]);
    expect(await kinds("leaf")).toEqual(["high_risk", "wet_delivery"]);
    expect(await kinds("planner")).toEqual(["high_risk"]);
    expect(await kinds("factory")).toEqual(["wet_delivery"]);
  });
  it("keeps the same id for the same event, and never repeats one", async () => {
    const [a, b] = [await getAlerts("executive"), await getAlerts("executive")];
    expect(a).toEqual(b);
    expect(new Set(a.alerts.map((x) => x.id)).size).toBe(a.alerts.length);
  });
});
