import type { JourneyStage, LineView, Status } from "@/lib/contracts";
import { THRESHING_LOSS_EXPECTED_PCT, THRESHING_LOSS_HIGH_PCT } from "@/lib/thresholds";
import type { Station } from "./flow";

/**
 * How a stop's measured loss is shared out across its machines. The records give the loss for the whole stage only, so
 * these shares are illustrative engineering estimates; the total always matches the measured stage loss.
 */
export const SPLIT_NOTE = "Machine split is an estimate; the line total is measured.";
const THRESH_SPLIT = { conditioning: 0.05, threshers: 0.55, separators: 0.3, dryer: 0.1 } as const;
const BUYING_SPLIT = { unload: 0.4, grading: 0.6 } as const;
const LINE_SPLIT = { maker: 0.7, packer: 0.3 } as const;
const round2 = (v: number) => Math.round(v * 100) / 100;

const threshStatus = (lossPct: number): Status => (lossPct > THRESHING_LOSS_HIGH_PCT ? "bad" : lossPct > THRESHING_LOSS_EXPECTED_PCT ? "warn" : "good");

/** Threshing plant: conditioning, threshers, separators, dryer, press. The biggest loss sits at the threshers. */
export function plantStations(threshing: JourneyStage): Station[] {
  const l = threshing.lossPct, s = threshStatus(l);
  return [
    { id: "conditioning", name: "Conditioning", shape: "drum", lossPct: round2(l * THRESH_SPLIT.conditioning), lossLabel: "dust", status: "good" },
    { id: "threshers", name: "Threshers", shape: "drum", lossPct: round2(l * THRESH_SPLIT.threshers), lossLabel: "stems", status: s },
    { id: "separators", name: "Separators", shape: "tower", lossPct: round2(l * THRESH_SPLIT.separators), lossLabel: "stems and sand", status: s === "bad" ? "warn" : "good" },
    { id: "dryer", name: "Redryer", shape: "hood", lossPct: round2(l * THRESH_SPLIT.dryer), lossLabel: "fines", status: "good" },
    { id: "press", name: "Press and pack", shape: "press", lossPct: 0, lossLabel: "Packed into cases", status: "good" },
  ];
}

/** Buying station: unload, weigh, grade, moisture check, green lot. `wetShare` is the share of bale cards above the wet limit. */
export function buyingStations(buying: JourneyStage | null, wetShare: number | null): Station[] {
  const l = buying?.lossPct ?? 0, wet = wetShare ?? 0;
  return [
    { id: "unload", name: "Unload", shape: "scale", lossPct: round2(l * BUYING_SPLIT.unload), lossLabel: "dust and string", status: "good" },
    { id: "weigh", name: "Weighbridge", shape: "scale", lossPct: 0, lossLabel: "Every bale weighed", status: "good" },
    { id: "grade", name: "Grading", shape: "table", lossPct: round2(l * BUYING_SPLIT.grading), lossLabel: "rejected", status: "good" },
    { id: "moisture", name: "Moisture check", shape: "probe", lossPct: 0, lossLabel: wetShare === null ? "No readings" : `${Math.round(wet * 100)}% of cards wet`, status: wet > 0.25 ? "bad" : wet > 0.1 ? "warn" : "good" },
    { id: "green", name: "Green lot", shape: "store", lossPct: 0, lossLabel: "To threshing", status: "good" },
  ];
}

/** Factory line: blend silo, maker, packer, case packer, pallets. Waste over the line limit marks the maker and packer. */
export function lineStations(line: LineView, days: number): Station[] {
  const over = line.wastePct > line.wasteLimitPct;
  const machine = (kind: "maker" | "packer") => line.machines.find((m) => m.kind === kind);
  const stop = (kind: "maker" | "packer") => Math.min(0.5, (machine(kind)?.stopMinutes ?? 0) / Math.max(1, days * 1440));
  const st = (kind: "maker" | "packer"): Status => { const m = machine(kind)?.status ?? "good"; return over && kind === "maker" ? "bad" : m; };
  return [
    { id: "silo", name: "Blend silo", shape: "tower", lossPct: 0, lossLabel: line.blends.map((b) => b.name).join(", ") || "Blend", status: "good" },
    { id: "maker", name: machine("maker")?.name ?? "Maker", shape: "hood", lossPct: round2(line.wastePct * LINE_SPLIT.maker), lossLabel: "leaf waste", status: st("maker"), stopShare: stop("maker") },
    { id: "packer", name: machine("packer")?.name ?? "Packer", shape: "hood", lossPct: round2(line.wastePct * LINE_SPLIT.packer), lossLabel: "leaf waste", status: st("packer"), stopShare: stop("packer") },
    { id: "cases", name: "Case packer", shape: "press", lossPct: 0, lossLabel: "Packs into cases", status: "good" },
    { id: "pallets", name: "Pallets out", shape: "scale", lossPct: 0, lossLabel: `${Math.round(line.attainmentPct)}% of plan made`, status: line.status },
  ];
}
