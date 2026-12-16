import "server-only";
import { dataset } from "@/server/mock/generate";
import { assertReadMethod, assertSelectOnly, assertSeparateDatabases } from "./guards";
import { KinaxisReadOnlyError, KinaxisUnavailableError, type KinaxisTransport, type Operation } from "./types";

/* ── fixture: illustrative data, the POC default ───────────── */
export function fixtureTransport(): KinaxisTransport {
  return {
    name: "fixture",
    async read(op) {
      if (op === "syncHealth") return [{ lastImportAt: null, lastImportStatus: null, note: "Illustrative data. No live Kinaxis connection." }];
      return dataset().kinaxis[op];
    },
  };
}

/* ── http: read-only JSON extract ──────────────────────────── */
/** Paths of the extract. Confirm them, and the field names, when access is available. */
const HTTP_PATHS: Record<Operation, string> = {
  demandPlan: "demand-plan", productionPlan: "production-plan", consumptionPlan: "consumption-plan",
  safetyStockTargets: "safety-stock-targets", supplyPlan: "supply-plan", syncHealth: "sync-health",
};
export async function guardedFetch(url: URL, init: RequestInit = {}, send: typeof fetch = fetch): Promise<Response> {
  assertReadMethod(init.method);
  if (init.body) throw new KinaxisReadOnlyError("Blocked: a Kinaxis request may not carry a body.");
  if (url.protocol !== "https:") throw new KinaxisReadOnlyError("Blocked: Kinaxis must be reached over HTTPS.");
  return send(url, { ...init, method: "GET", redirect: "error", signal: AbortSignal.timeout(60_000) });
}
export function httpTransport(baseUrl: string, token: string, send?: typeof fetch): KinaxisTransport {
  const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  return {
    name: "http",
    async read(op) {
      const res = await guardedFetch(new URL(HTTP_PATHS[op], base), { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } }, send);
      if (!res.ok) throw new KinaxisUnavailableError(`Kinaxis returned HTTP ${res.status}.`);
      const body: unknown = await res.json();
      if (!Array.isArray(body)) throw new KinaxisUnavailableError("Kinaxis returned an unexpected format.");
      return body;
    },
  };
}

/* ── postgres: kinaxis_prod monitoring schema ──────────────── */
/**
 * Fixed statements. Null means the source has no such data: DCC_Dev was checked on 2026-12-16
 * and holds run logs only, so plan operations fail with a clear message instead of guessing.
 */
export const STATEMENTS: Record<Operation, string | null> = {
  demandPlan: null, productionPlan: null, consumptionPlan: null, safetyStockTargets: null, supplyPlan: null,
  syncHealth: `select to_char(started at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "lastImportAt", status as "lastImportStatus", 'Latest import in kinaxis_prod' as "note"
    from kinaxis_prod.kinaxis_data_imports order by started desc limit 1`,
};
/** Counts anything the account could write in any schema, including grants on single columns. */
const ACCOUNT_CHECK = `select r.rolsuper or r.rolcreaterole or r.rolcreatedb as elevated,
    (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg\\_toast%' and c.relkind in ('r','p','v','m','f')
        and (has_table_privilege(c.oid,'INSERT, UPDATE, DELETE, TRUNCATE') or has_any_column_privilege(c.oid,'INSERT, UPDATE'))) as writable
  from pg_roles r where r.rolname = current_user`;

export interface ReadSession { query(text: string): Promise<{ rows: unknown[] }>; close(): Promise<void> }

/** Runs one statement in a READ ONLY transaction, after refusing any account that could write. */
export async function readOnlyQuery(open: () => Promise<ReadSession>, statement: string): Promise<unknown[]> {
  assertSelectOnly(statement);
  const session = await open();
  try {
    await session.query("BEGIN TRANSACTION READ ONLY");
    const [account] = (await session.query(ACCOUNT_CHECK)).rows as { elevated: boolean; writable: number }[];
    if (!account || account.elevated || account.writable > 0)
      throw new KinaxisReadOnlyError("Refused: the Kinaxis account can write or manage the database. Use a SELECT-only account.");
    const result = await session.query(statement);
    return result.rows;
  } finally {
    await session.query("ROLLBACK").catch(() => undefined);
    await session.close().catch(() => undefined);
  }
}
export function postgresTransport(open: () => Promise<ReadSession>): KinaxisTransport {
  return {
    name: "postgres",
    async read(op) {
      const statement = STATEMENTS[op];
      if (!statement) throw new KinaxisUnavailableError("This database holds Kinaxis run logs, not plans. Configure a plan source.");
      return readOnlyQuery(open, statement);
    },
  };
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new KinaxisUnavailableError(`Set ${name} in .env.local to use this Kinaxis mode.`);
  return v;
}
async function openPg(): Promise<ReadSession> {
  const host = required("KINAXIS_PG_HOST"), database = required("KINAXIS_PG_DATABASE");
  assertSeparateDatabases(process.env.DATABASE_URL, host, database);
  const { default: pg } = await import("pg");
  const client = new pg.Client({
    host, database, port: Number(process.env.KINAXIS_PG_PORT ?? 5432), user: required("KINAXIS_PG_USER"), password: required("KINAXIS_PG_PASSWORD"),
    ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10_000, query_timeout: 60_000,
    options: "-c default_transaction_read_only=on -c statement_timeout=55000",
  });
  await client.connect();
  return { query: (text) => client.query(text), close: () => client.end() };
}
export function transportFromEnv(): KinaxisTransport {
  const mode = process.env.KINAXIS_MODE || "fixture";
  if (mode === "fixture") return fixtureTransport();
  if (mode === "http") return httpTransport(required("KINAXIS_HTTP_BASE_URL"), required("KINAXIS_HTTP_TOKEN"));
  if (mode === "postgres") return postgresTransport(openPg);
  throw new KinaxisUnavailableError(`Unknown KINAXIS_MODE "${mode}".`);
}
