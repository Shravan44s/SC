import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { KinaxisReadOnlyClient } from "@/server/kinaxis/client";
import { assertReadMethod, assertSelectOnly, assertSeparateDatabases } from "@/server/kinaxis/guards";
import { STATEMENTS, fixtureTransport, guardedFetch, httpTransport, postgresTransport, readOnlyQuery, type ReadSession } from "@/server/kinaxis/transports";
import { KinaxisReadOnlyError, type AuditEntry } from "@/server/kinaxis/types";

const ROOT = path.resolve(__dirname, "../..");
const FETCHES = ["getDemandPlan", "getProductionPlan", "getConsumptionPlan", "getSafetyStockTargets", "getSupplyPlan", "getSyncHealth"] as const;

describe("interface", () => {
  const client = new KinaxisReadOnlyClient(() => undefined, fixtureTransport());
  it("exposes exactly the six fetch methods and the mode", () => {
    const surface = Object.getOwnPropertyNames(KinaxisReadOnlyClient.prototype).filter((n) => n !== "constructor");
    expect(surface.sort()).toEqual([...FETCHES, "mode"].sort());
    expect(Object.keys(client)).toEqual([]);
  });
  it("takes no arguments on any fetch method, so nothing can be passed through", () => {
    for (const m of FETCHES) expect(KinaxisReadOnlyClient.prototype[m].length).toBe(0);
  });
  it("cannot be given a write method later", () => {
    expect(Object.isFrozen(client)).toBe(true);
    expect(() => Object.assign(client, { update: () => undefined })).toThrow();
  });
});

describe("HTTP", () => {
  const url = new URL("https://kinaxis.example/demand-plan");
  it.each(["POST", "PUT", "PATCH", "DELETE", "post", "HEAD", "OPTIONS"])("blocks %s before anything is sent", async (method) => {
    const send = vi.fn<typeof fetch>();
    expect(() => assertReadMethod(method)).toThrow(KinaxisReadOnlyError);
    await expect(guardedFetch(url, { method }, send)).rejects.toThrow(KinaxisReadOnlyError);
    expect(send).not.toHaveBeenCalled();
  });
  it("blocks a request body", async () => {
    const send = vi.fn<typeof fetch>();
    await expect(guardedFetch(url, { body: "{}" }, send)).rejects.toThrow(KinaxisReadOnlyError);
    expect(send).not.toHaveBeenCalled();
  });
  it("refuses plain HTTP", async () => {
    const send = vi.fn<typeof fetch>();
    await expect(guardedFetch(new URL("http://kinaxis.example/x"), {}, send)).rejects.toThrow(/HTTPS/);
    expect(send).not.toHaveBeenCalled();
  });
  it("sends GET and refuses redirects for every operation", async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json([]));
    const client = new KinaxisReadOnlyClient(() => undefined, httpTransport("https://kinaxis.example/extract", "token", send));
    for (const m of FETCHES) await client[m]();
    expect(send).toHaveBeenCalledTimes(FETCHES.length);
    for (const [target, init] of send.mock.calls) {
      expect(init).toMatchObject({ method: "GET", redirect: "error" });
      expect(init?.body).toBeUndefined();
      expect(String(target)).toMatch(/^https:\/\/kinaxis\.example\/extract\//);
    }
  });
});

const WRITES = [
  "insert into kinaxis_prod.t values (1)", "update kinaxis_prod.t set a = 1", "delete from kinaxis_prod.t", "truncate kinaxis_prod.t", "drop table kinaxis_prod.t", "create table x (a int)",
  "alter table x add b int", "grant select on x to y", "merge into x using y on true when matched then delete", "copy x to stdout", "call p()", "do $$ begin end $$", "set default_transaction_read_only = off",
  "select 1; delete from x", "select 1 -- note", "select /* note */ 1", "with d as (delete from x returning *) select * from d", "with i as (insert into x values (1) returning *) select * from i",
  "select * into y from x", "select nextval('s')", "select setval('s', 1)", "begin", "", "explain analyze delete from x",
];
describe("SQL", () => {
  it.each(WRITES)("refuses: %s", (statement) => expect(() => assertSelectOnly(statement)).toThrow(KinaxisReadOnlyError));
  it("accepts every configured statement, and words that only look like writes", () => {
    for (const s of Object.values(STATEMENTS)) if (s) expect(() => assertSelectOnly(s)).not.toThrow();
    expect(() => assertSelectOnly("select 'delete' as label, \"update\" from t")).not.toThrow();
  });
  it("uses fixed statements that take no input", () => {
    for (const s of Object.values(STATEMENTS)) if (s) expect(s).not.toMatch(/\$\d|\$\{/);
  });
});

describe("Postgres account and transaction, against a real database", () => {
  let pg: PGlite;
  const asRole = (role: string, log: string[] = []) => async (): Promise<ReadSession> => {
    await pg.exec(`set role ${role}`);
    return { query: (text) => { log.push(text); return pg.query(text); }, close: async () => { await pg.exec("reset role"); } };
  };
  const count = async () => (await pg.query<{ n: number }>("select count(*)::int as n from kinaxis_prod.kinaxis_data_imports")).rows[0]!.n;
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(`create schema kinaxis_prod;
      create table kinaxis_prod.kinaxis_data_imports (started timestamp, status text);
      insert into kinaxis_prod.kinaxis_data_imports values ('2026-12-15 02:00', 'Completed');
      create function kinaxis_prod.sneaky() returns int language plpgsql as 'begin delete from kinaxis_prod.kinaxis_data_imports; return 1; end';
      create role reader; create role writer; create role role_maker createrole; create role db_maker createdb;
      grant usage on schema kinaxis_prod to reader, writer, role_maker, db_maker;
      grant select on all tables in schema kinaxis_prod to reader, writer, role_maker, db_maker;
      grant delete on kinaxis_prod.kinaxis_data_imports to writer;`);
  });
  afterAll(() => pg.close());

  it("reads with a SELECT-only account, inside a READ ONLY transaction that is rolled back", async () => {
    const log: string[] = [];
    const rows = await postgresTransport(asRole("reader", log)).read("syncHealth");
    expect(rows).toEqual([{ lastImportAt: "2026-12-15T02:00:00Z", lastImportStatus: "Completed", note: expect.any(String) }]);
    expect(log[0]).toBe("BEGIN TRANSACTION READ ONLY");
    expect(log.at(-1)).toBe("ROLLBACK");
  });
  it.each(["writer", "role_maker", "db_maker", "postgres"])("refuses the %s account before running the statement", async (role) => {
    const log: string[] = [];
    await expect(postgresTransport(asRole(role, log)).read("syncHealth")).rejects.toThrow(/SELECT-only account/);
    expect(log).not.toContain(STATEMENTS.syncHealth);
    expect(await count()).toBe(1);
  });
  it.each(["insert", "update", "delete", "truncate"])("refuses an account with only %s on one table", async (privilege) => {
    await pg.exec(`grant ${privilege} on kinaxis_prod.kinaxis_data_imports to reader`);
    try { await expect(postgresTransport(asRole("reader")).read("syncHealth")).rejects.toThrow(KinaxisReadOnlyError); }
    finally { await pg.exec(`revoke ${privilege} on kinaxis_prod.kinaxis_data_imports from reader`); }
  });
  it("refuses an account that can write a single column, or a table in another schema", async () => {
    await pg.exec("grant update (status) on kinaxis_prod.kinaxis_data_imports to reader");
    try { await expect(postgresTransport(asRole("reader")).read("syncHealth")).rejects.toThrow(KinaxisReadOnlyError); }
    finally { await pg.exec("revoke update (status) on kinaxis_prod.kinaxis_data_imports from reader"); }
    await pg.exec("create schema other; create table other.t (a int); grant usage on schema other to reader; grant insert on other.t to reader");
    try { await expect(postgresTransport(asRole("reader")).read("syncHealth")).rejects.toThrow(KinaxisReadOnlyError); }
    finally { await pg.exec("drop schema other cascade"); }
  });
  it("is stopped by the database when a SELECT hides a write in a function", async () => {
    await pg.exec("alter function kinaxis_prod.sneaky() security definer");
    await expect(readOnlyQuery(asRole("reader"), "select kinaxis_prod.sneaky()")).rejects.toThrow(/read-only transaction/);
    expect(await count()).toBe(1);
  });
  it("never opens a connection for a write statement", async () => {
    const open = vi.fn();
    await expect(readOnlyQuery(open, "delete from kinaxis_prod.kinaxis_data_imports")).rejects.toThrow(KinaxisReadOnlyError);
    expect(open).not.toHaveBeenCalled();
  });
  it("says plans are missing instead of guessing a table", async () => {
    const open = vi.fn();
    await expect(postgresTransport(open).read("demandPlan")).rejects.toThrow(/not plans/);
    expect(open).not.toHaveBeenCalled();
  });
});

describe("separate databases", () => {
  it("refuses an app database that is the Kinaxis database", () => {
    expect(() => assertSeparateDatabases("postgres://u:p@DB.example:5432/DCC", "db.example", "DCC")).toThrow(KinaxisReadOnlyError);
    expect(() => assertSeparateDatabases("postgres://u:p@db.example/app", "db.example", "DCC")).not.toThrow();
    expect(() => assertSeparateDatabases(undefined, "db.example", "DCC")).not.toThrow();
  });
});

describe("audit", () => {
  it("records a successful fetch and a failed one", async () => {
    const entries: AuditEntry[] = [];
    const ok = new KinaxisReadOnlyClient((e) => entries.push(e), fixtureTransport());
    const rows = await ok.getSafetyStockTargets();
    const failing = new KinaxisReadOnlyClient((e) => entries.push(e), { name: "http", read: async () => { throw new Error("no route"); } });
    await expect(failing.getDemandPlan()).rejects.toThrow("no route");
    expect(entries).toMatchObject([
      { operation: "safetyStockTargets", transport: "fixture", rows: rows.length, ok: true, error: null },
      { operation: "demandPlan", transport: "http", rows: 0, ok: false, error: "no route" }]);
    for (const e of entries) { expect(e.at).toBeInstanceOf(Date); expect(e.durationMs).toBeGreaterThanOrEqual(0); }
  });
  it("records rows in the wrong format as a failure", async () => {
    const entries: AuditEntry[] = [];
    const bad = new KinaxisReadOnlyClient((e) => entries.push(e), { name: "http", read: async () => [{ gradeId: 7 }] });
    await expect(bad.getSafetyStockTargets()).rejects.toThrow();
    expect(entries[0]).toMatchObject({ ok: false, rows: 0 });
  });
});

describe("source scan", () => {
  const files = ["src", "scripts"].flatMap((d) => (readdirSync(path.join(ROOT, d), { recursive: true }) as string[]).filter((f) => /\.(ts|tsx|mts|mjs|js)$/.test(f)).map((f) => path.join(d, f)));
  const using = (pattern: RegExp) => files.filter((f) => pattern.test(readFileSync(path.join(ROOT, f), "utf8"))).sort();
  it("opens Postgres connections only in the app database client and the Kinaxis transport", () => {
    expect(using(/(from|import\(|require\()\s*["'](pg|pg-pool|pg-native|postgres|mssql|tedious)["']/)).toEqual(["src/db/client.ts", "src/server/kinaxis/transports.ts"]);
  });
  it("reads Kinaxis credentials only in the Kinaxis transport", () => {
    expect(using(/KINAXIS_(PG|HTTP)_/)).toEqual(["src/server/kinaxis/transports.ts"]);
  });
  it("reaches the transports only through the client", () => {
    expect(using(/kinaxis\/transports|\.\/transports/)).toEqual(["src/server/kinaxis/client.ts"]);
  });
  it("always verifies TLS certificates", () => {
    expect(using(/rejectUnauthorized:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/)).toEqual([]);
  });
});
