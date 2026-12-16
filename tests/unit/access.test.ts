import { readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { openPglite, setDb } from "@/db/client";
import { ROLES, can } from "@/lib/access";
import { SESSION_COOKIE, readSession, signSession, type GuardedRoute } from "@/server/auth/session";

process.env.SESSION_SECRET = "unit-test-secret-not-used-anywhere-else";
const API = path.resolve(__dirname, "../../src/app/api");
const files = (readdirSync(API, { recursive: true }) as string[]).filter((f) => /(^|\/)route\.tsx?$/.test(f)).sort();
const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
/** The only handlers anyone may call: sign in and sign out. */
const PUBLIC = new Set(["session/route.ts POST", "session/route.ts DELETE"]);

const handlers: { name: string; method: string; run: GuardedRoute }[] = [];
for (const file of files) {
  const exported = (await import(path.join(API, file))) as Record<string, unknown>;
  for (const method of METHODS) if (exported[method]) handlers.push({ name: `${file} ${method}`, method, run: exported[method] as GuardedRoute });
}
const guarded = handlers.filter((h) => !PUBLIC.has(h.name));
const request = (h: { name: string; method: string }, cookie?: string) =>
  new Request(`http://localhost/api/${h.name.split("/route")[0]}`, { method: h.method, headers: cookie ? { cookie } : {}, ...(h.method === "POST" ? { body: "{}" } : {}) });

beforeAll(async () => setDb(await openPglite()));

describe("API routes", () => {
  it("are found, and only sign-in and sign-out are public", () => {
    expect(guarded.length).toBeGreaterThan(5);
    expect(handlers.filter((h) => !h.run.permission).map((h) => h.name).sort()).toEqual([...PUBLIC].sort());
  });
  it.each(guarded)("$name returns 401 without a valid session", async (h) => {
    expect((await h.run(request(h))).status).toBe(401);
    expect((await h.run(request(h, `${SESSION_COOKIE}=not-a-token`))).status).toBe(401);
  });
  it.each(guarded)("$name returns 403 for every role without its permission", async (h) => {
    for (const role of ROLES.filter((r) => !can(r, h.run.permission)))
      expect((await h.run(request(h, `${SESSION_COOKIE}=${await signSession(role)}`))).status, role).toBe(403);
  });
});

describe("session", () => {
  it("rejects a token that was edited, unsigned, or signed for an unknown role", async () => {
    const token = await signSession("leaf"), [head, , sig] = token.split(".") as [string, string, string];
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    expect(await readSession(token)).toBe("leaf");
    expect(await readSession(`${head}.${b64({ role: "executive", exp })}.${sig}`)).toBeNull();
    expect(await readSession(`${b64({ alg: "none" })}.${b64({ role: "executive", exp })}.`)).toBeNull();
    expect(await readSession(await signSession("admin" as never))).toBeNull();
  });
});
