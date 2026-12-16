import { z } from "zod";
import { BadRequest, withPermission } from "@/server/auth/session";
import { getRca } from "@/server/modules/factory";
import { days, lineId, query } from "@/server/modules/params";

export const GET = withPermission("factory", async (req) => {
  const q = query(req, z.object({ line: lineId, days }));
  const view = await getRca(q.line, q.days);
  if (!view) throw new BadRequest("That line was not found.");
  return view;
});
