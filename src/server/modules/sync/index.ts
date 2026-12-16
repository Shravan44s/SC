import "server-only";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { can, type Role } from "@/lib/access";
import type { SyncView } from "@/lib/contracts";
import { SYNC_INTERVAL_MS } from "@/server/sync/run";

const LABELS: Record<string, string> = { demandPlan: "Demand plan", productionPlan: "Production plan", consumptionPlan: "Consumption plan", safetyStockTargets: "Safety-stock targets", supplyPlan: "Supply plan", syncHealth: "Last import" };
const MODES = { fixture: "Illustrative data, no live connection", postgres: "Kinaxis run-log database", http: "Kinaxis extract over HTTPS" };
/** Module 2. State of the local copy. */
export async function getSyncView(role: Role): Promise<SyncView> {
  const db = await getDb();
  const [log, sources] = await Promise.all([db.select().from(t.kinaxisSyncLog).orderBy(desc(t.kinaxisSyncLog.id)).limit(60), db.select().from(t.sourceSyncLog).orderBy(t.sourceSyncLog.source)]);
  const env = process.env.KINAXIS_MODE, mode = env === "postgres" || env === "http" ? env : "fixture";
  const entries = log.map((l) => ({ ...l, at: l.at.toISOString() }));
  const last = sources.find((s) => s.source === "Kinaxis")?.at ?? null;
  return {
    mode, modeLabel: MODES[mode], readOnly: true, canRun: can(role, "sync:run"), lastSuccessAt: last?.toISOString() ?? null,
    nextRunInMinutes: last ? Math.max(0, Math.ceil((last.getTime() + SYNC_INTERVAL_MS - Date.now()) / 60_000)) : 0,
    kinaxis: Object.keys(LABELS).flatMap((op) => { const e = entries.find((x) => x.operation === op); return e ? [{ operation: op, label: LABELS[op]!, rows: e.rows, at: e.at, durationMs: e.durationMs, ok: e.ok, error: e.error }] : []; }),
    log: entries, sources: sources.map((s) => ({ source: s.source, at: s.at.toISOString(), rows: s.rows, illustrative: s.source !== "Kinaxis" || mode === "fixture" })),
  };
}
