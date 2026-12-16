import { z } from "zod";
import { BadRequest, withPermission } from "@/server/auth/session";
import { query } from "@/server/modules/params";
import { getTrack } from "@/server/modules/track";

export const GET = withPermission("genealogy", async (req) => {
  const view = await getTrack(query(req, z.object({ id: z.string().regex(/^[A-Za-z0-9-]{1,24}$/) })).id);
  if (!view) throw new BadRequest("Nothing with that id was found.");
  return view;
});
