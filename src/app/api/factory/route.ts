import { z } from "zod";
import { withPermission } from "@/server/auth/session";
import { getFactory } from "@/server/modules/factory";
import { days, query } from "@/server/modules/params";

export const GET = withPermission("factory", (req) => getFactory(query(req, z.object({ days })).days));
