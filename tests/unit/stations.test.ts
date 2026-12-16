import { describe, expect, it } from "vitest";
import type { JourneyStage, LineView } from "@/lib/contracts";
import { buyingStations, lineStations, plantStations } from "@/scenes/explore/stations";

const stage = (name: JourneyStage["name"], lossPct: number): JourneyStage => ({ seq: 1, name, inputKg: 100, outputKg: 100 - lossPct, lossKg: lossPct, lossPct, quality: 80, remainingPer100: 100 - lossPct, note: "", plannedLoss: true });
const sumLoss = (xs: { lossPct: number }[]) => xs.reduce((a, s) => a + s.lossPct, 0);

describe("process stations", () => {
  it("share threshing loss across machines so the total matches the measured loss", () => {
    const s = plantStations(stage("Threshing", 15.5));
    expect(sumLoss(s)).toBeCloseTo(15.5, 1);
    expect(s.find((x) => x.id === "threshers")!.lossPct).toBeGreaterThan(s.find((x) => x.id === "separators")!.lossPct);
    expect(s.find((x) => x.id === "threshers")!.status).toBe("good");
    expect(plantStations(stage("Threshing", 19)).find((x) => x.id === "threshers")!.status).toBe("bad");
  });
  it("flag the moisture check when many bale cards are wet", () => {
    expect(buyingStations(stage("Buying", 1.5), 0.3).find((x) => x.id === "moisture")!.status).toBe("bad");
    expect(buyingStations(stage("Buying", 1.5), 0.05).find((x) => x.id === "moisture")!.status).toBe("good");
    expect(sumLoss(buyingStations(stage("Buying", 1.5), 0))).toBeCloseTo(1.5, 2);
  });
  it("mark the maker when a line is over its waste limit, and pause machines that stop", () => {
    const line: LineView = { id: "L2", name: "Line 2", status: "bad", statusLabel: "Over", blends: [{ id: "BX", name: "Blend X" }], plannedMsticks: 1, actualMsticks: 1, attainmentPct: 96,
      leafKg: 1000, plannedLeafKg: 1000, wasteKg: 21, wastePct: 2.1, wasteLimitPct: 1.5, stopMinutes: 600,
      machines: [{ name: "Maker 2", kind: "maker", stopMinutes: 432, topReason: "Jam", status: "warn" }, { name: "Packer 2", kind: "packer", stopMinutes: 0, topReason: null, status: "good" }] };
    const s = lineStations(line, 30);
    expect(sumLoss(s)).toBeCloseTo(2.1, 2);
    expect(s.find((x) => x.id === "maker")!.status).toBe("bad");
    expect(s.find((x) => x.id === "maker")!.stopShare).toBeCloseTo(0.01, 3);
    expect(s.find((x) => x.id === "packer")!.stopShare).toBe(0);
  });
});
