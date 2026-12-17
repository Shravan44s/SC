import type { JourneyStage } from "./contracts";
import type { Stop } from "./places";

/** Leaf left of every 100 kg on entering and leaving each stop. Blending and manufacturing both happen at the factory. */
export function leafStream(stages: JourneyStage[] | null): Record<Stop, { from: number; to: number; /** Percent lost here. Null where no leaf is processed. */ loss: number | null }> | null {
  if (!stages?.length) return null;
  const left = (name: JourneyStage["name"]) => stages.find((s) => s.name === name)?.remainingPer100 ?? 100;
  const b = left("Buying"), t = left("Threshing"), s = left("Storage"), m = stages.find((x) => x.name === "Manufacturing")?.remainingPer100 ?? s;
  const step = (from: number, to: number) => ({ from, to, loss: (1 - to / from) * 100 });
  return { farms: step(100, b), plant: step(b, t), warehouse: step(t, s), factory: step(s, m), markets: { from: m, to: m, loss: null } };
}
