import { beforeAll, describe, expect, it } from "vitest";
import { getTrack, getTrackItems } from "@/server/modules/track";
import { freshDb } from "./setup-db";

beforeAll(async () => { await freshDb(); });

describe("track", () => {
  it("lists every kind of item for the search box", async () => {
    const items = await getTrackItems();
    for (const kind of ["farmer", "bale", "green", "processed", "batch", "sku"]) expect(items.some((i) => i.kind === kind), kind).toBe(true);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
  it("follows a bale from the farm to the market, in order", async () => {
    const bale = (await getTrackItems()).find((i) => i.kind === "bale")!;
    const v = (await getTrack(bale.id))!;
    expect(v.steps.map((s) => s.stage)).toEqual(["Farm", "Buying", "Threshing", "Ageing", "Line", "Market"]);
    expect(v.steps[v.focus]!.stage).toBe("Buying");
    expect(v.steps[0]!.reached && v.steps[1]!.reached).toBe(true);
    expect(v.steps[1]!.place?.path).toHaveLength(3);
  });
  it("keeps LOT-17 wet and ageing, and gives its 3D place as aisle then lot", async () => {
    const v = (await getTrack("LOT-17"))!;
    const ageing = v.steps.find((s) => s.stage === "Ageing")!;
    expect(ageing.reached).toBe(true);
    expect(ageing.place).toEqual({ at: "warehouse", path: [expect.stringMatching(/^B-\d$/), "LOT-17"] });
    expect(v.keptPer100).toBeGreaterThan(70);
    expect(v.keptPer100).toBeLessThan(100);
  });
  it("traces a batch back to a farm and forward to a brand", async () => {
    const batch = (await getTrackItems()).find((i) => i.kind === "batch")!;
    const v = (await getTrack(batch.id))!;
    expect(v.steps[v.focus]!.stage).toBe("Line");
    expect(v.steps.find((s) => s.stage === "Market")!.reached).toBe(true);
  });
  it("shows stops not reached yet for leaf still waiting to be threshed", async () => {
    const v = (await getTrack("LOT-30"))!;
    expect(v.kind).toBe("green");
    expect(v.steps.find((s) => s.stage === "Threshing")!.reached).toBe(false);
    expect(v.steps.find((s) => s.stage === "Market")!.statusLabel).toBe("Not yet");
  });
  it("returns null for an unknown id", async () => { expect(await getTrack("NOPE-1")).toBeNull(); });
});

describe("action board", () => {
  it("ranks actions by value and keeps each role to what it may see", async () => {
    const { getActions } = await import("@/server/modules/actions");
    const { can, ROLES } = await import("@/lib/access");
    const exec = await getActions("executive");
    expect(exec.actions.length).toBeGreaterThan(3);
    expect(exec.actions.map((a) => a.valueUsd)).toEqual([...exec.actions.map((a) => a.valueUsd)].sort((a, b) => b - a));
    expect(new Set(exec.actions.map((a) => a.area))).toEqual(new Set(["ageing", "waste", "materials", "cover"]));
    expect(exec.actions.some((a) => a.id === "waste:L2")).toBe(true);
    for (const role of ROLES) expect((await getActions(role)).actions.every((a) => can(role, a.permission))).toBe(true);
  });
});
