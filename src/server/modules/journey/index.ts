import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import type { JourneyStage, JourneyView } from "@/lib/contracts";
import { stopOn } from "@/lib/features";
import { SRC, ratio, sum } from "../shared";

const STAGES: Record<JourneyStage["name"], { note: string; plannedLoss: boolean }> = {
  Buying: { note: "Dust, string and rejected leaf at reception", plannedLoss: false },
  Threshing: { note: "Stems and sand removed. Most of this loss is expected", plannedLoss: true },
  Storage: { note: "Moisture lost while ageing", plannedLoss: false },
  Blending: { note: "Dust and fines in primary processing. Expected in the recipe yield", plannedLoss: true },
  Manufacturing: { note: "Leaf lost on the making and packing lines", plannedLoss: false },
};
/** Module 4. Quality and loss at each stage, for one processed lot or all of them. */
export async function getJourney(lot?: string | null): Promise<JourneyView | null> {
  const db = await getDb();
  const [lots, grades, steps, samples] = await Promise.all([
    db.select().from(t.leafLots).where(eq(t.leafLots.kind, "processed")).orderBy(t.leafLots.id), db.select().from(t.grades),
    db.select().from(t.processingSteps).orderBy(asc(t.processingSteps.seq)), db.select().from(t.labSamples).orderBy(asc(t.labSamples.sampledOn))]);
  if (lot && !lots.some((l) => l.id === lot)) return null;
  // Blending and making happen at the factory, so the chain ends at storage while that is off.
  const mine = steps.filter((s) => (!lot || s.lotId === lot) && (stopOn("factory") || (s.stage !== "Blending" && s.stage !== "Manufacturing")));
  let remaining = 100;
  const stages = [...new Set(mine.map((s) => s.seq))].map((seq): JourneyStage => {
    const group = mine.filter((s) => s.seq === seq), name = group[0]!.stage as JourneyStage["name"];
    const inputKg = sum(group.map((s) => s.inputKg)), outputKg = sum(group.map((s) => s.outputKg)), lossKg = inputKg - outputKg;
    remaining *= ratio(outputKg, inputKg);
    return { seq, name, inputKg, outputKg, lossKg, lossPct: ratio(lossKg, inputKg) * 100, quality: Math.round(ratio(sum(group.map((s) => s.qualityScore * s.inputKg)), inputKg) * 10) / 10, remainingPer100: remaining, ...STAGES[name] };
  });
  const stock = new Map(lots.map((l) => [l.id, l.currentKg]));
  const dates = [...new Set(samples.map((s) => s.sampledOn))];
  const moisture = dates.flatMap((date) => {
    const s = samples.filter((x) => x.sampledOn === date && (!lot || x.lotId === lot)), w = sum(s.map((x) => stock.get(x.lotId) ?? 0));
    return s.length ? [{ date, pct: Math.round(ratio(sum(s.map((x) => x.moisturePct * (stock.get(x.lotId) ?? 0))), w) * 10) / 10 }] : [];
  });
  return { lot: lot ?? null, lots: lots.map((l) => ({ id: l.id, label: `${l.id}, ${grades.find((g) => g.id === l.gradeId)!.name}` })), stages, moisture, sources: [SRC.movements, SRC.lab, ...(stopOn("factory") ? [SRC.mes] : [])] };
}
