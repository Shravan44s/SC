import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Factory off, markets on. Modules are loaded fresh, because the switch is read once. */
describe("with the factory switched off", () => {
  beforeAll(async () => {
    vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_DISABLED_STOPS", "factory");
    // Imported after the reset, so the in-memory database belongs to the fresh modules and .data/ is never opened.
    await (await import("./setup-db")).freshDb();
  });
  afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  const text = (v: unknown) => JSON.stringify(v);

  it("closes their places and permissions", async () => {
    const { STOPS, readWhere } = await import("@/lib/places"), { ROLES, OPEN_ROLES, can } = await import("@/lib/access");
    expect(STOPS).toEqual(["farms", "plant", "warehouse", "markets"]);
    expect(readWhere(new URLSearchParams("at=factory&item=L2")).at).toBe("world");
    for (const r of ROLES) for (const p of ["factory", "materials", "execution"] as const) expect(can(r, p)).toBe(false);
    expect(can("executive", "shipments")).toBe(true);
    expect(OPEN_ROLES).toEqual(["executive", "planner", "leaf"]);
  });
  it("leaves no link or figure that leads to them", async () => {
    const { getOverview } = await import("@/server/modules/overview"), { getActions } = await import("@/server/modules/actions");
    const o = await getOverview("executive"), a = await getActions("executive");
    expect(o.kpis.map((k) => k.id)).toEqual(["leafAtRisk", "safetyBreaches", "procurement", "traceability"]);
    expect(o.network.sites.some((s) => s.kind === "factory")).toBe(false);
    expect(o.network.flows.filter((f) => f.kind === "product")).toHaveLength(3);
    expect(a.actions.length).toBeGreaterThan(0);
    expect(text([o, a])).not.toMatch(/at=factory|"at":"factory"/);
  });
  it("ends the loss chain at storage and takes the trail on to the markets", async () => {
    const { getJourney } = await import("@/server/modules/journey"), { getTrack, getTrackItems } = await import("@/server/modules/track");
    expect((await getJourney())!.stages.map((s) => s.name)).toEqual(["Buying", "Threshing", "Storage"]);
    expect((await getTrack("LOT-17"))!.steps.map((s) => s.stage)).toEqual(["Farm", "Buying", "Threshing", "Ageing", "Market"]);
    expect((await getTrackItems()).some((i) => i.kind === "batch")).toBe(false);
    const { leafStream } = await import("@/lib/stream"), s = leafStream((await getJourney())!.stages)!;
    expect(s.markets.to).toBe(s.warehouse.to);
  });
  it("tells you when a question is about something switched off", async () => {
    const { answer } = await import("@/server/ai/assistant");
    expect((await answer("Are shipments keeping up with demand by market?", "executive")).href).toMatch(/at=markets/);
    expect((await answer("Why is Factory A under plan?", "executive")).answer).toMatch(/switched off for now/);
    expect((await answer("Why is Line 2 waste high?", "executive")).answer).toMatch(/switched off for now/);
  });
});

/** The app as it ships for now: factory and markets both off. */
describe("with no setting, factory and markets are switched off", () => {
  beforeAll(async () => {
    vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_DISABLED_STOPS", undefined);
    await (await import("./setup-db")).freshDb();
  });
  afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("ends every journey at the warehouse, with no link past it", async () => {
    const { STOPS, readWhere } = await import("@/lib/places"), { ROLES, can } = await import("@/lib/access");
    expect(STOPS).toEqual(["farms", "plant", "warehouse"]);
    expect(readWhere(new URLSearchParams("at=markets&item=MK-S")).at).toBe("world");
    for (const r of ROLES) expect(can(r, "shipments")).toBe(false);
    const { getOverview } = await import("@/server/modules/overview"), { getActions } = await import("@/server/modules/actions");
    const o = await getOverview("executive"), a = await getActions("executive");
    expect(o.network.sites.some((s) => s.kind === "market" || s.kind === "factory")).toBe(false);
    expect(o.network.flows.some((f) => f.kind === "product")).toBe(false);
    expect(JSON.stringify([o, a])).not.toMatch(/at=(factory|markets)|"at":"(factory|markets)"/);
    const { getTrack, getTrackItems } = await import("@/server/modules/track");
    expect((await getTrack("LOT-17"))!.steps.map((s) => s.stage)).toEqual(["Farm", "Buying", "Threshing", "Ageing"]);
    expect((await getTrackItems()).some((i) => i.kind === "sku" || i.kind === "batch")).toBe(false);
  });
  it("says so when a question is about shipments", async () => {
    const { answer } = await import("@/server/ai/assistant"), r = await answer("Are shipments keeping up with demand by market?", "executive");
    expect(r.answer).toMatch(/switched off for now/);
    expect(r.href ?? "").not.toMatch(/at=markets/);
  });
});
