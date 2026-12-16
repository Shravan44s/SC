import "server-only";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SignJWT, jwtVerify } from "jose";
import { DATA_DIR } from "@/db/client";
import { ROLES, can, type Permission, type Role } from "@/lib/access";
import { ensureData } from "@/server/sync/run";

export const SESSION_COOKIE = "p2p_session";
export const SESSION_HOURS = 12;

let key: Uint8Array | null = null;
function secret(): Uint8Array {
  if (key) return key;
  let value = process.env.SESSION_SECRET;
  if (!value) {
    const file = path.join(DATA_DIR, "session-secret");
    try { value = readFileSync(file, "utf8"); } catch {
      value = randomBytes(32).toString("hex");
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(file, value, { mode: 0o600 });
    }
  }
  return (key = new TextEncoder().encode(value));
}
export const signSession = (role: Role) =>
  new SignJWT({ role }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${SESSION_HOURS}h`).sign(secret());
export async function readSession(token: string | undefined): Promise<Role | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return ROLES.find((r) => r === payload.role) ?? null;
  } catch { return null; }
}
const cookieFrom = (req: Request) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);

type Handler = (req: Request, ctx: { role: Role }) => Promise<unknown>;
export type GuardedRoute = ((req: Request) => Promise<Response>) & { permission: Permission };

/** Every API route goes through this. No valid session: 401. Role lacks the permission: 403. */
export function withPermission(permission: Permission, handler: Handler): GuardedRoute {
  const route = async (req: Request) => {
    const role = await readSession(cookieFrom(req));
    if (!role) return Response.json({ error: "Sign in to continue." }, { status: 401 });
    if (!can(role, permission)) return Response.json({ error: "Your role does not include this view." }, { status: 403 });
    try {
      await ensureData();
      return Response.json(await handler(req, { role }), { headers: { "Cache-Control": "private, no-store" } });
    } catch (e) {
      if (e instanceof BadRequest) return Response.json({ error: e.message }, { status: 400 });
      console.error(`[api] ${new URL(req.url).pathname}:`, e);
      return Response.json({ error: "This data could not be loaded." }, { status: 502 });
    }
  };
  return Object.assign(route, { permission });
}
export class BadRequest extends Error {}
