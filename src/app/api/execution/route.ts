import { z } from "zod";
import { withPermission } from "@/server/auth/session";
import { getExecution } from "@/server/modules/execution";
import { days, query } from "@/server/modules/params";

export const GET = withPermission("execution", (req) => getExecution(query(req, z.object({ days })).days));
