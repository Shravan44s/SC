import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { sql, type SQL } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

/** The app's own database. Embedded PGlite by default, a Postgres server when DATABASE_URL is set. */
export type Db = PgliteDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");
/** One process per folder: PGlite is single-user. Tests and second servers set APP_DATA_DIR. */
export const DATA_DIR = path.resolve(process.cwd(), process.env.APP_DATA_DIR || ".data");

/** In-memory or on-disk PGlite with migrations applied. */
export async function openPglite(dir?: string): Promise<Db> {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"), import("drizzle-orm/pglite"), import("drizzle-orm/pglite/migrator")]);
  if (dir) mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}

async function openServer(url: string): Promise<Db> {
  const [{ default: pg }, { drizzle }] = await Promise.all([import("pg"), import("drizzle-orm/node-postgres")]);
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 60_000 });
  // Without a listener, a dropped idle connection would crash the server process.
  pool.on("error", (e) => console.warn(`[db] idle connection dropped: ${e.message}`));
  // Both drivers share the query API used here; only the connection differs.
  return drizzle(pool, { schema }) as unknown as Db;
}

/** Applies migrations to a Postgres server. Run on purpose through `npm run db:setup`, never at startup. */
export async function migrateServer(url: string): Promise<void> {
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  await migrate((await openServer(url)) as never, { migrationsFolder: MIGRATIONS });
}

// Next bundles instrumentation and routes separately; globalThis keeps them on one PGlite instance.
const store = globalThis as { __p2pDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  return (store.__p2pDb ??= (process.env.DATABASE_URL ? openServer(process.env.DATABASE_URL) : openPglite(path.join(DATA_DIR, "pglite")))
    .catch((e) => { store.__p2pDb = undefined; throw e; }));
}
/** For tests: use this database instead. */
export const setDb = (db: Db) => { store.__p2pDb = Promise.resolve(db); };

export async function rows<T>(query: SQL): Promise<T[]> {
  return (await (await getDb()).execute(query)).rows as T[];
}
export { sql };
