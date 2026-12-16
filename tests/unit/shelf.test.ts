import { beforeAll, describe, expect, it } from "vitest";
import { getAgeing } from "@/server/modules/ageing";
import { freshDb } from "./setup-db";

beforeAll(async () => { await freshDb(); });

describe("sell before shelf life", () => {
  it("lists lots that still hold leaf when their window closes, soonest first", async () => {
    const { shelf } = await getAgeing();
    expect(shelf.length).toBeGreaterThan(0);
    expect(shelf.map((s) => s.windowCloses)).toEqual([...shelf.map((s) => s.windowCloses)].sort());
    for (const s of shelf) {
      expect(s.leftOnPlanKg).toBeGreaterThan(0);
      expect(s.leftIfFirstKg).toBeLessThanOrEqual(s.kg);
      expect(s.atRiskUsd).toBeCloseTo(s.leftOnPlanKg * s.bookUsdPerKg, -1);
      expect(s.outlets.map((o) => o.usdPerKg)).toEqual([...s.outlets.map((o) => o.usdPerKg)].sort((a, b) => b - a));
    }
  });
  it("saves LOT-12 by using it first, and sells LOT-40 to the best outlet", async () => {
    const { shelf } = await getAgeing();
    const l12 = shelf.find((s) => s.id === "LOT-12")!, l40 = shelf.find((s) => s.id === "LOT-40")!;
    expect(l12.advice).toBe("use_first");
    expect(l12.leftIfFirstKg).toBe(0);
    expect(l40.advice).toBe("sell");
    expect(l40.savedUsd).toBe(l40.outlets[0]!.valueUsd);
  });
});
