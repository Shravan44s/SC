import { beforeAll, describe, expect, it } from "vitest";
import { getSuppliers } from "@/server/modules/suppliers";
import { freshDb } from "./setup-db";

beforeAll(async () => { await freshDb(); });

describe("supplier scorecard", () => {
  it("scores every cluster and farmer with parts that add up", async () => {
    const d = await getSuppliers();
    expect(d.clusters.map((c) => c.id)).toEqual(["C1", "C2", "C3"]);
    expect(d.farmers.length).toBeGreaterThan(50);
    for (const s of [...d.clusters, ...d.farmers]) {
      expect(s.score).toBeCloseTo(s.parts.reduce((a, p) => a + p.points, 0), 0);
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
    expect(d.farmers.map((f) => f.score)).toEqual([...d.farmers.map((f) => f.score)].sort((a, b) => a - b));
  });
  it("puts the wet cluster, C3, last, and its farmers at the top of the talk list", async () => {
    const d = await getSuppliers();
    const c3 = d.clusters.find((c) => c.id === "C3")!;
    expect(c3.score).toBeLessThan(Math.min(...d.clusters.filter((c) => c.id !== "C3").map((c) => c.score)));
    expect(c3.wetSharePct).toBeGreaterThan(20);
    expect(d.farmers[0]!.clusterId).toBe("C3");
    expect(d.farmers[0]!.status).toBe("bad");
  });
});
