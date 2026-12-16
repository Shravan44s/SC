import { beforeAll, describe, expect, it } from "vitest";
import { getDemand } from "@/server/modules/demand";
import { freshDb } from "./setup-db";

beforeAll(async () => { await freshDb(); });

describe("leaf cover in weeks", () => {
  it("turns stock and safety targets into weeks at next quarter's weekly need", async () => {
    const d = await getDemand();
    for (const g of d.grades) {
      expect(g.weeklyNeedKg).toBeGreaterThan(0);
      expect(g.coverWeeks).toBeCloseTo(g.availableKg / g.weeklyNeedKg, 0);
      expect(g.quarterWeeks).toBeGreaterThan(12);
      expect(g.quarterWeeks).toBeLessThan(14);
    }
  });
  it("shows CT1 below its Kinaxis safety stock in weeks", async () => {
    const ct1 = (await getDemand()).grades.find((g) => g.gradeId === "CT1")!;
    expect(ct1.coverWeeks).toBeLessThan(ct1.kinaxisWeeks);
  });
});
