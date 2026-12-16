import "server-only";
import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { getDb, type Db } from "@/db/client";
import * as t from "@/db/schema";
import { agri360, amax, lab, mes, sap } from "@/server/adapters";
import { KinaxisReadOnlyClient } from "@/server/kinaxis/client";
import type { AuditEntry, KinaxisTransport } from "@/server/kinaxis/types";

type Load = [PgTable, Record<string, unknown>[]][];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export interface SyncResult { ok: boolean; failed: string[]; rows: number }

const CHUNK = 400;
async function replace(tx: Tx, load: Load): Promise<number> {
  for (const [table] of [...load].reverse()) await tx.delete(table);
  let n = 0;
  for (const [table, data] of load) {
    for (let i = 0; i < data.length; i += CHUNK) await tx.insert(table).values(data.slice(i, i + CHUNK));
    n += data.length;
  }
  return n;
}

async function kinaxisLoad(client: KinaxisReadOnlyClient): Promise<Load> {
  return [
    [t.demandPlan, await client.getDemandPlan()], [t.productionPlan, await client.getProductionPlan()], [t.consumptionPlan, await client.getConsumptionPlan()],
    [t.safetyStockTargets, await client.getSafetyStockTargets()], [t.supplyPlan, await client.getSupplyPlan()],
  ];
}

/**
 * Refreshes the local copy. Each source is fetched first and replaced in one transaction, so a
 * source that fails keeps its last good data and never leaves a table half filled.
 */
async function execute(transport?: KinaxisTransport): Promise<SyncResult> {
  const db = await getDb();
  const audit: AuditEntry[] = [];
  const client = new KinaxisReadOnlyClient((e) => audit.push(e), transport);
  const sources: [string, () => Promise<Load>][] = [
    [sap.source, async () => {
      const d = await sap.read();
      return [[t.grades, d.grades], [t.leafLots, d.leafLots], [t.lotLinks, d.lotLinks], [t.processingSteps, d.processingSteps], [t.blends, d.blends], [t.blendRecipe, d.blendRecipe],
        [t.skus, d.skus], [t.shipments, d.shipments], [t.materials, d.materials], [t.packBom, d.packBom], [t.purchaseOrders, d.purchaseOrders], [t.sites, d.sites], [t.summaryFlows, d.summaryFlows]];
    }],
    [agri360.source, async () => { const d = await agri360.read(); return [[t.clusters, d.clusters], [t.farmers, d.farmers], [t.baleCards, d.baleCards]]; }],
    [amax.source, async () => [[t.amaxLevels, (await amax.read()).amaxLevels]]],
    [mes.source, async () => {
      const d = await mes.read();
      return [[t.factoryLines, d.factoryLines], [t.blendBatches, d.blendBatches], [t.batchInputs, d.batchInputs], [t.productionActuals, d.productionActuals], [t.machineStops, d.machineStops]];
    }],
    [lab.source, async () => [[t.labSamples, (await lab.read()).labSamples]]],
    ["Kinaxis", () => kinaxisLoad(client)],
  ];
  const failed: string[] = [];
  let rows = 0;
  for (const [source, fetchAll] of sources) {
    try {
      const load = await fetchAll();
      await db.transaction(async (tx) => {
        const n = await replace(tx, load);
        rows += n;
        await tx.insert(t.sourceSyncLog).values({ source, at: new Date(), rows: n }).onConflictDoUpdate({ target: t.sourceSyncLog.source, set: { at: new Date(), rows: n } });
      });
    } catch (e) {
      failed.push(source);
      console.warn(`[sync] ${source} failed: ${e instanceof Error ? e.message.slice(0, 200) : "unknown error"}`);
    }
  }
  if (audit.length) await db.insert(t.kinaxisSyncLog).values(audit);
  return { ok: failed.length === 0, failed, rows };
}

const state = globalThis as { __p2pSync?: Promise<SyncResult>; __p2pTimer?: NodeJS.Timeout };
/** Concurrent callers share one run. */
export function runSync(transport?: KinaxisTransport): Promise<SyncResult> {
  return (state.__p2pSync ??= execute(transport).finally(() => { state.__p2pSync = undefined; }));
}
/** Waits for first data on a fresh database, so a screen opened during startup is not empty. */
export async function ensureData(): Promise<void> {
  if (state.__p2pSync) { await state.__p2pSync; return; }
  const { rows } = await (await getDb()).execute(sql`select 1 from source_sync_log limit 1`);
  if (!rows.length) await runSync();
}
export const SYNC_INTERVAL_MS = 60 * 60 * 1000;
export function startScheduler(): void {
  if (state.__p2pTimer) return;
  state.__p2pTimer = setInterval(() => void runSync().catch((e) => console.warn("[sync]", e instanceof Error ? e.message : e)), SYNC_INTERVAL_MS);
  state.__p2pTimer.unref();
}
