import { openPglite, setDb } from "@/db/client";
import { runSync } from "@/server/sync/run";

/** Fresh in-memory database with one sync run. Never touches .data/. */
export async function freshDb() {
  const db = await openPglite();
  setDb(db);
  const result = await runSync();
  if (!result.ok) throw new Error(`Sync failed: ${result.failed.join(", ")}`);
  return db;
}
