import { KinaxisReadOnlyError } from "./types";

/** Throws unless the request is a GET. There are no exceptions; see docs/02-architecture.md before adding one. */
export function assertReadMethod(method: string | undefined): void {
  if ((method ?? "GET").toUpperCase() !== "GET") throw new KinaxisReadOnlyError(`Blocked: Kinaxis access is read only, ${String(method).toUpperCase()} is not allowed.`);
}

const WRITE_WORDS = /\b(insert|update|delete|merge|upsert|truncate|create|alter|drop|grant|revoke|copy|call|do|execute|prepare|set|reset|lock|vacuum|refresh|reindex|cluster|comment|notify|listen|into|nextval|setval|begin|commit|rollback)\b/i;

/** Throws unless the statement is one plain SELECT. The database also enforces this with a READ ONLY transaction. */
export function assertSelectOnly(statement: string): void {
  const bare = statement.replace(/'(?:[^']|'')*'/g, "''").replace(/"[^"]*"/g, '""').trim();
  if (!/^(select|with)\b/i.test(bare)) throw new KinaxisReadOnlyError("Blocked: only SELECT statements may run against Kinaxis.");
  if (bare.includes(";") || bare.includes("--") || bare.includes("/*") || bare.includes("$$")) throw new KinaxisReadOnlyError("Blocked: the statement must be a single SELECT without comments.");
  const word = WRITE_WORDS.exec(bare);
  if (word) throw new KinaxisReadOnlyError(`Blocked: "${word[0]}" is not allowed in a Kinaxis query.`);
}

/** Refuses to run if the app database and the Kinaxis database are the same one. */
export function assertSeparateDatabases(appUrl: string | undefined, host: string, database: string): void {
  if (!appUrl) return;
  const url = new URL(appUrl);
  if (url.hostname.toLowerCase() === host.toLowerCase() && decodeURIComponent(url.pathname.slice(1)) === database)
    throw new KinaxisReadOnlyError("Blocked: DATABASE_URL points at the Kinaxis database. The app writes to its own database and must use a separate one.");
}
