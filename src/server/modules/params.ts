import "server-only";
import { z } from "zod";
import { BadRequest } from "@/server/auth/session";

/** Query parameters, checked against a schema. Anything unexpected is a 400. */
export function query<S extends z.ZodType>(req: Request, schema: S): z.infer<S> {
  const parsed = schema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) throw new BadRequest("Check the filters and try again.");
  return parsed.data;
}
export const days = z.enum(["30", "90", "168"]).default("30").transform(Number);
export const lineId = z.string().regex(/^[A-Za-z0-9-]{1,20}$/);
export const lotId = z.string().regex(/^LOT-\d{2,4}$/);
