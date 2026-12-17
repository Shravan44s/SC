import { beforeAll, describe, expect, it } from "vitest";
import { rows, sql } from "@/db/client";
import type { SeasonFigures, SeasonView } from "@/lib/contracts";
import { getProcurement } from "@/server/modules/overview";
import { DEAD_BAND, getSeasons, verdictOf } from "@/server/modules/seasons";
import { freshDb } from "./setup-db";

let d: SeasonView;
beforeAll(async () => { await freshDb(); d = await getSeasons(); });
const kg = (fs: (SeasonFigures | null)[]) => fs.reduce((v, f) => v + (f?.kg ?? 0), 0);

describe("season comparison", () => {
  it("adds up to the bale cards, and to the procurement figure for this crop", async () => {
    const byCrop = await rows<{ year: number; kg: number; n: number }>(sql`select l.crop_year as year, sum(b.weight_kg)::float8 as kg, count(*)::int as n from bale_cards b join leaf_lots l on l.id = b.lot_id group by 1 order by 1`);
    expect([d.lastCrop, d.thisCrop]).toEqual(byCrop.map((c) => c.year));
    for (const [c, side] of [[byCrop[0]!, "last"], [byCrop[1]!, "now"]] as const) {
      expect(d.total[side]!.kg).toBeCloseTo(c.kg, 1);
      expect(d.total[side]!.deliveries).toBe(c.n);
      expect(kg(d.clusters.map((r) => r[side]))).toBeCloseTo(c.kg, 1);
      expect(kg(d.farmers.map((r) => r[side]))).toBeCloseTo(c.kg, 1);
    }
    const p = await getProcurement();
    expect(d.thisCrop).toBe(p.year);
    expect(d.total.now!.kg).toBeCloseTo(p.bought, 1);
    expect(d.planKg).toBeCloseTo(p.plan, 1);
  });
  it("gives each cluster the weighted average of its farmers", () => {
    for (const c of d.clusters) for (const side of ["last", "now"] as const) {
      const fs = d.farmers.filter((f) => f.clusterId === c.id).map((f) => f[side]).filter((f) => f !== null), own = c[side]!;
      expect(own.farmers).toBe(fs.length);
      expect(own.deliveries).toBe(fs.reduce((v, f) => v + f.deliveries, 0));
      expect(own.kg).toBeCloseTo(kg(fs), 1);
      for (const k of ["moisturePct", "wetSharePct", "qualityScore"] as const) // each side is rounded to 0.1
        expect(Math.abs(own[k] - fs.reduce((v, f) => v + f.kg * f[k], 0) / kg(fs)), `${c.id} ${side} ${k}`).toBeLessThanOrEqual(0.101);
    }
  });
  it("marks farmers without a delivery this crop instead of counting them as zero", () => {
    const waiting = d.farmers.filter((f) => f.now === null);
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.length + d.total.now!.farmers).toBe(d.farmers.length);
    for (const f of waiting) { expect(f.change).toBeNull(); expect(Object.values(f.verdict)).toEqual(["none", "none", "none"]); }
  });
  it("shows Cluster 3 drier than last crop, with two wet deliveries still", () => {
    const c3 = d.clusters.find((c) => c.id === "C3")!;
    expect(c3.now!.wetSharePct).toBeLessThan(c3.last!.wetSharePct);
    expect(c3.now!.wetSharePct).toBeGreaterThan(0);
    expect(c3.now!.wetDeliveries).toBe(2);
    expect(c3.verdict.wet).toBe("better");
    expect(d.leadId).toBe("C3");
    expect(d.headline).toBe("Cluster 3's leaf is drier than last season");
  });
  it("has threshing loss only for the crop that was threshed", () => {
    for (const r of [d.total, ...d.clusters]) { expect(r.last!.threshingLossPct).toBeGreaterThan(5); expect(r.now!.threshingLossPct).toBeNull(); }
  });
  it("calls a change only from the dead band on, in the right direction", () => {
    expect(verdictOf("moisture", 15, 15 - DEAD_BAND.moisture)).toBe("better");
    expect(verdictOf("moisture", 15, 14.1)).toBe("same");
    expect(verdictOf("moisture", 13, 13 + DEAD_BAND.moisture)).toBe("worse");
    expect(verdictOf("wet", 20, 20 - DEAD_BAND.wet)).toBe("better");
    expect(verdictOf("wet", 20, 24.9)).toBe("same");
    expect(verdictOf("score", 80, 80 + DEAD_BAND.score)).toBe("better");
    expect(verdictOf("score", 80, 77.1)).toBe("same");
    expect(verdictOf("score", 80, 77)).toBe("worse");
    expect(verdictOf("moisture", 15, null)).toBe("none");
    expect(verdictOf("moisture", null, 13)).toBe("new");
  });
});
