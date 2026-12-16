import { beforeAll, describe, expect, it } from "vitest";
import { rows, sql } from "@/db/client";
import { ROLES, can } from "@/lib/access";
import { getExecution } from "@/server/modules/execution";
import { getFactory, getRca } from "@/server/modules/factory";
import { getGenealogy } from "@/server/modules/genealogy";
import { getJourney } from "@/server/modules/journey";
import { getMaterials } from "@/server/modules/materials";
import { getNetwork } from "@/server/modules/network";
import { getOverview } from "@/server/modules/overview";
import { getSyncView } from "@/server/modules/sync";
import { KinaxisUnavailableError } from "@/server/kinaxis/types";
import { runSync } from "@/server/sync/run";
import { freshDb } from "./setup-db";

beforeAll(async () => { await freshDb(); });

describe("modules", () => {
  it("filters overview KPIs and alerts by role", async () => {
    for (const role of ROLES) {
      const v = await getOverview(role);
      expect(v.kpis.length).toBeGreaterThan(0);
      expect([...v.kpis, ...v.alerts].every((x) => can(role, x.permission))).toBe(true);
    }
    expect((await getOverview("leaf")).kpis.map((k) => k.id)).not.toContain("attainment");
  });
  it("explains the full gap and the full excess in every window", async () => {
    for (const days of [30, 90, 168]) {
      const e = await getExecution(days), gapPoints = 100 - e.factory.attainmentPct;
      expect(Math.abs(e.causes.reduce((a, c) => a + c.points, 0) - gapPoints)).toBeLessThan(0.06);
      for (const line of ["L1", "L2", "L3"]) {
        const r = (await getRca(line, days))!;
        expect(r.causes.reduce((a, c) => a + c.points, 0)).toBeCloseTo(r.excessPoints, 2);
        if (r.lot) expect(r.lot.id).toBe("LOT-17");
      }
    }
  });
  it("finds no cause on lines inside their limit", async () => {
    const r = (await getRca("L1", 30))!;
    expect(r).toMatchObject({ overLimit: false, causes: [], lot: null, detectedOn: null });
    expect(await getRca("L9", 30)).toBeNull();
  });
  it("links every edge in the graph to real nodes and conserves weight at buying", async () => {
    const g = await getGenealogy(), ids = new Set(g.nodes.map((n) => n.id));
    expect(g.links.every((l) => ids.has(l.from) && ids.has(l.to))).toBe(true);
    expect(g.nodes.filter((n) => n.kind === "bale")).toHaveLength(400);
    expect(g.nodes.filter((n) => n.kind === "green" || n.kind === "processed")).toHaveLength(40);
    const kg = (kind: string) => g.nodes.filter((n) => n.kind === kind).reduce((a, n) => a + n.kg, 0);
    expect(kg("cluster")).toBeCloseTo(kg("bale"), 3);
  });
  it("reports stages for one lot and for all lots, and rejects unknown lots", async () => {
    const all = (await getJourney())!, one = (await getJourney("LOT-17"))!;
    expect(all.stages.map((s) => s.name)).toEqual(["Buying", "Threshing", "Storage", "Blending", "Manufacturing"]);
    expect(one.stages.at(-1)!.lossPct).toBeGreaterThan(all.stages.at(-1)!.lossPct);
    expect((await getJourney("LOT-36"))!.stages).toHaveLength(3);
    expect(await getJourney("LOT-99")).toBeNull();
  });
  it("flags batches far above the line's normal spread, each with a known trigger", async () => {
    const f = await getFactory(90), odd = f.batches.filter((b) => b.anomaly);
    expect(odd.length).toBeGreaterThan(0);
    expect(odd.length).toBeLessThan(f.batches.length * 0.15);
    const stops = await rows<{ key: string }>(sql`select distinct day::text || line_id as key from machine_stops`);
    expect(odd.every((b) => b.lots.includes("LOT-17") || stops.some((s) => s.key === b.day + b.lineId))).toBe(true);
  });
  it("keeps short days before the next delivery and never projects negative stock", async () => {
    const m = await getMaterials();
    expect(m.shortageDays).toBe(5);
    expect(m.materials.flatMap((x) => x.projection).every((p) => p.stock >= 0)).toBe(true);
    expect(m.materials.find((x) => x.id === "BRD-X1-B")).toMatchObject({ status: "good", shortDays: 0 });
  });
  it("draws flows between known sites", async () => {
    const n = await getNetwork(), ids = new Set(n.sites.map((s) => s.id));
    expect(n.flows.every((f) => ids.has(f.from) && ids.has(f.to) && f.weight > 0 && f.weight <= 1)).toBe(true);
    expect(n.flows.find((f) => f.from === "C3")!.status).toBe("at_risk");
    expect(n.flows.find((f) => f.to === "MK-NE")!.status).toBe("delayed");
  });
  it("covers Brazil only, with a full view behind every site", async () => {
    const n = await getNetwork();
    expect(new Set(n.sites.map((s) => s.country))).toEqual(new Set(["Brazil"]));
    expect(n.sites.every((s) => !s.summaryOnly && s.href)).toBe(true);
    expect(n.flows.every((f) => !f.summaryOnly)).toBe(true);
  });
});

describe("sync", () => {
  it("shows each Kinaxis fetch", async () => {
    const v = await getSyncView("executive");
    expect(v).toMatchObject({ mode: "fixture", readOnly: true, canRun: true });
    expect(v.kinaxis).toHaveLength(5);
    expect((await getSyncView("leaf")).canRun).toBe(false);
  });
  it("keeps the last good Kinaxis data when a fetch fails, and logs it", async () => {
    const result = await runSync({ name: "http", read: async () => { throw new KinaxisUnavailableError("Kinaxis returned HTTP 503."); } });
    expect(result).toMatchObject({ ok: false, failed: ["Kinaxis"] });
    expect((await getOverview("executive")).kpis.find((k) => k.id === "attainment")!.value).toBeCloseTo(92, 2);
    expect((await getSyncView("executive")).log[0]).toMatchObject({ ok: false, error: "Kinaxis returned HTTP 503." });
  });
});
