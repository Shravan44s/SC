import type { LotAgeing, Status } from "@/lib/contracts";

/** Warehouse letter and aisle, e.g. "A-2". Lots in the receiving store sit on the floor, not in racks, so they share "R". Never contains "/". */
export const aisleOf = (l: Pick<LotAgeing, "warehouse" | "aisle">) => { const m = /^Warehouse (\w+)$/.exec(l.warehouse); return m ? `${m[1]}-${l.aisle}` : "R"; };

export interface Aisle { id: string; warehouse: string; label: string; lots: LotAgeing[]; kg: number; atRiskKg: number; status: Status }
const RANK: Record<Status, number> = { bad: 3, warn: 2, good: 1, neutral: 0 };
export const worst = (lots: LotAgeing[]): Status => lots.reduce<Status>((a, l) => (RANK[l.status] > RANK[a] ? l.status : a), "neutral");

/** Every aisle that holds stock, racked stores first, lots by bay. At risk means high risk, as in the API's own atRiskKg. */
export function aislesOf(lots: LotAgeing[]): Aisle[] {
  const by = new Map<string, LotAgeing[]>();
  for (const l of lots) if (l.currentKg > 0) by.set(aisleOf(l), [...(by.get(aisleOf(l)) ?? []), l]);
  return [...by].map(([id, ls]) => {
    const sorted = [...ls].sort((a, b) => a.bay - b.bay || a.id.localeCompare(b.id));
    return { id, warehouse: ls[0]!.warehouse, label: id === "R" ? ls[0]!.warehouse : `Aisle ${id}`, lots: sorted, kg: ls.reduce((a, l) => a + l.currentKg, 0), atRiskKg: ls.filter((l) => l.status === "bad").reduce((a, l) => a + l.currentKg, 0), status: worst(ls) };
  }).sort((a, b) => Number(a.id === "R") - Number(b.id === "R") || a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** Reads the drill path. Older links put a lot id first (?item=LOT-12); `legacy` says so, and the path it should have been. */
export function readPath(lots: LotAgeing[], path: string[]) {
  const old = lots.find((l) => l.id === path[0]);
  const fixed = old ? [aisleOf(old), old.id, ...path.slice(1)] : path;
  return { aisleId: fixed[0] ?? null, lotId: fixed[1] ?? null, caseId: fixed[2] ?? null, legacy: old ? fixed : null };
}
