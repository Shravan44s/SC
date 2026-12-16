import { z } from "zod";
import { ROLES } from "@/lib/access";
import { AS_OF } from "@/lib/dates";
import { SESSION_COOKIE, SESSION_HOURS, signSession, withPermission } from "@/server/auth/session";

const cookie = (value: string, maxAge: number) =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`;

export const GET = withPermission("overview", async (_req, { role }) => ({ role, asOf: AS_OF }));

/** Demo sign-in: a role picker, not authentication. Replace with Entra ID before loading real data. */
export async function POST(req: Request) {
  const body = z.object({ role: z.enum(ROLES) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Choose a role." }, { status: 400 });
  return Response.json({ role: body.data.role }, { headers: { "Set-Cookie": cookie(await signSession(body.data.role), SESSION_HOURS * 3600) } });
}
export async function DELETE() { return Response.json({ ok: true }, { headers: { "Set-Cookie": cookie("", 0) } }); }
