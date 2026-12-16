import { migrateServer } from "../src/db/client";
import { runSync } from "../src/server/sync/run";
async function main() {
  if (process.env.DATABASE_URL) await migrateServer(process.env.DATABASE_URL);
  const r = await runSync();
  console.log(r.ok ? `Database ready: ${r.rows} rows loaded.` : `Some sources failed: ${r.failed.join(", ")}`);
  process.exit(r.ok ? 0 : 1);
}
void main();
