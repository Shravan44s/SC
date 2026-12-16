import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.number().finite().nonnegative();

/** Row shapes the platform accepts. Every transport's output is validated against these. */
export const rowSchemas = {
  demandPlan: z.object({ month: day, market: z.string(), skuId: z.string(), blendId: z.string(), msticks: amount, blendKg: amount }),
  productionPlan: z.object({ day, lineId: z.string(), skuId: z.string(), msticks: amount }),
  consumptionPlan: z.object({ day, lineId: z.string(), blendId: z.string(), leafKg: amount, wastePct: amount }),
  safetyStockTargets: z.object({ gradeId: z.string(), targetKg: amount }),
  supplyPlan: z.object({ cropYear: z.number().int(), gradeId: z.string(), procurementKg: amount }),
  syncHealth: z.object({ lastImportAt: z.string().nullable(), lastImportStatus: z.string().nullable(), note: z.string() }),
} as const;

export type Operation = keyof typeof rowSchemas;
export type RowOf<O extends Operation> = z.infer<(typeof rowSchemas)[O]>;

/** A transport can only be asked for a named operation. It has no way to accept SQL, a URL or a verb. */
export interface KinaxisTransport {
  readonly name: "fixture" | "postgres" | "http";
  read(operation: Operation): Promise<unknown[]>;
}
export interface AuditEntry { at: Date; operation: Operation; transport: string; rows: number; durationMs: number; ok: boolean; error: string | null }

export class KinaxisReadOnlyError extends Error { override name = "KinaxisReadOnlyError"; }
export class KinaxisUnavailableError extends Error { override name = "KinaxisUnavailableError"; }
