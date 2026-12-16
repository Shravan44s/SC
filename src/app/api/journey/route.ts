import { z } from "zod";
import { BadRequest, withPermission } from "@/server/auth/session";
import { getJourney } from "@/server/modules/journey";
import { lotId, query } from "@/server/modules/params";

export const GET = withPermission("journey", async (req) => {
  const view = await getJourney(query(req, z.object({ lot: lotId.optional() })).lot);
  if (!view) throw new BadRequest("That lot was not found.");
  return view;
});
