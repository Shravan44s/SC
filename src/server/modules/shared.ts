import "server-only";
import { AS_OF, addDays } from "@/lib/dates";
import type { Source, Status } from "@/lib/contracts";

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const ratio = (a: number, b: number) => (b ? a / b : 0);
export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = key(x), a = m.get(k); if (a) a.push(x); else m.set(k, [x]); }
  return m;
}
/** The last `days` calendar days before the as-of date. */
export const windowOf = (days: number) => ({ from: addDays(AS_OF, -days), to: addDays(AS_OF, -1) });
export const SRC = {
  demand: { system: "Kinaxis", detail: "demand plan" }, production: { system: "Kinaxis", detail: "production plan" }, consumption: { system: "Kinaxis", detail: "consumption plan" },
  safety: { system: "Kinaxis", detail: "safety-stock targets" }, supply: { system: "Kinaxis", detail: "supply plan" }, amax: { system: "AMAX", detail: "leaf levels and targets" },
  lots: { system: "SAP", detail: "lots and stock" }, movements: { system: "SAP", detail: "goods movements" }, recipe: { system: "SAP", detail: "blend recipes" }, bom: { system: "SAP", detail: "pack BOM, stock and orders" },
  shipments: { system: "SAP", detail: "shipments" }, bales: { system: "Agri360", detail: "farmers and bale cards" }, mes: { system: "MES", detail: "production, waste and stops" }, lab: { system: "Lab", detail: "moisture samples" },
} satisfies Record<string, Source>;
export function attainmentStatus(pct: number): { status: Status; statusLabel: string } {
  return pct >= 98 ? { status: "good", statusLabel: "On plan" } : pct >= 95 ? { status: "warn", statusLabel: "Slightly under" } : { status: "bad", statusLabel: "Under plan" };
}
