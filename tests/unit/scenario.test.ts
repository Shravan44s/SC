import { beforeAll, describe, expect, it } from "vitest";
import type { AgeingView, DemandView, ExecutionView, MaterialsView, OverviewView, RcaView } from "@/lib/contracts";
import { traceFrom } from "@/lib/trace";
import { getAgeing } from "@/server/modules/ageing";
import { getDemand } from "@/server/modules/demand";
import { getExecution } from "@/server/modules/execution";
import { getFactory, getRca } from "@/server/modules/factory";
import { getGenealogy } from "@/server/modules/genealogy";
import { getMaterials } from "@/server/modules/materials";
import { getOverview } from "@/server/modules/overview";
import { freshDb } from "./setup-db";

/** The demo scenario in section 15 of the brief, read from module output. */
let demand: DemandView, ageing: AgeingView, rca: RcaView, execution: ExecutionView, materials: MaterialsView, overview: OverviewView;
beforeAll(async () => {
  await freshDb();
  [demand, ageing, execution, materials, overview] = await Promise.all([getDemand(), getAgeing(), getExecution(30), getMaterials(), getOverview("executive")]);
  rca = (await getRca("L2", 30))!;
});

describe("demo scenario", () => {
  it("1. Blend X needs 100 MT next quarter and 110 MT is available", () => {
    const x = demand.blends.find((b) => b.blend.name === "Blend X")!;
    expect(x.leafNeededKg).toBeCloseTo(100_000, 0);
    expect(x.demandKg).toBeCloseTo(96_000, 0);
    expect(x.availableKg).toBe(110_000);
    expect(x.offGradeKg).toBe(10_000);
  });
  it("2. 18 MT is near the end of its window and goes first; 10 MT off-grade is for sale", () => {
    expect(ageing.atRiskKg).toBe(18_000);
    const risky = ageing.lots.filter((l) => l.status === "bad");
    expect(risky.map((l) => [l.id, l.action])).toEqual([["LOT-12", "use_first"]]);
    expect(risky[0]!.plannedTo! > risky[0]!.windowCloses!).toBe(true);
    expect(risky[0]!.proposedTo! <= risky[0]!.windowCloses!).toBe(true);
    const sale = ageing.lots.filter((l) => l.action === "sell");
    expect(sale.map((l) => [l.offGrade, l.currentKg])).toEqual([[true, 10_000]]);
    expect(sale[0]!.market).not.toBeNull();
  });
  it("3. Blend X traces to 4 lots, 3 clusters and 120 farmers", async () => {
    const g = await getGenealogy();
    const lit = traceFrom(g.links, "BX").nodes, count = (kind: string) => g.nodes.filter((n) => n.kind === kind && lit.has(n.id)).length;
    expect([count("processed"), count("cluster"), count("farmer")]).toEqual([4, 3, 120]);
    expect(g.nodes.filter((n) => n.kind === "processed" && lit.has(n.id)).reduce((a, n) => a + ageing.lots.find((l) => l.id === n.id)!.currentKg, 0)).toBe(100_000);
  });
  it("4. Line 2 loses 2.1% against 1.5%, and Lot 17 from Cluster 3 explains 60% of the excess", async () => {
    const line = (await getFactory(30)).lines.find((l) => l.id === "L2")!;
    expect(line.wastePct).toBeCloseTo(2.1, 3);
    expect(line.status).toBe("bad");
    expect(rca.limitPct).toBe(1.5);
    expect(rca.causes[0]).toMatchObject({ id: "lot", lotId: "LOT-17" });
    expect(rca.causes[0]!.sharePct).toBeCloseTo(60, 1);
    expect(rca.causes.reduce((a, c) => a + c.points, 0)).toBeCloseTo(rca.excessPoints, 6);
    expect(rca.lot!.moisturePct).toBeGreaterThan(rca.lot!.moistureRange[1]);
    expect(rca.lot!.clusterNames).toEqual([expect.stringContaining("Cluster 3")]);
  });
  it("5. Factory A is 8% under plan because of Line 3 downtime and a foil shortage", () => {
    expect(execution.factory.attainmentPct).toBeCloseTo(92, 3);
    expect(execution.causes[0]).toMatchObject({ lineId: "L3" });
    expect(execution.causes[0]!.points).toBeCloseTo(5, 2);
    expect(execution.causes[1]!.label).toMatch(/foil/i);
    expect(execution.causes[1]!.points).toBeCloseTo(2.8, 2);
    expect(execution.causes.reduce((a, c) => a + c.points, 0)).toBeCloseTo(8, 3);
  });
  it("6. Foil covers 10 days, and old pack material has a run-down plan", () => {
    const foil = materials.materials.find((m) => m.type === "Foil")!;
    expect(foil).toMatchObject({ coverDays: 10, status: "bad", shortDays: 5 });
    const old = materials.materials.filter((m) => m.obsolete);
    expect(old).toHaveLength(1);
    expect(old[0]!.obsolete!.leftoverUsd).toBeGreaterThan(0);
    expect(old[0]!.obsolete!.recommendation).toMatch(/down/);
  });
});

describe("KPIs", () => {
  const value = (id: string) => overview.kpis.find((k) => k.id === id)!.value;
  it("shows all eight", () => expect(overview.kpis).toHaveLength(8));
  it.each([["attainment", 92, 2], ["wasteByStage", 1.67, 1], ["leafAtRisk", 18, 5], ["materialShortage", 5, 5], ["safetyBreaches", 2, 5], ["procurement", -5.17, 1], ["traceability", 71.7, 0], ["timeToRootCause", 6, 5]])("%s", (id, expected, digits) => expect(value(id)).toBeCloseTo(expected, digits));
});
