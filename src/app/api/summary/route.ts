import { withPermission } from "@/server/auth/session";
import { summarise } from "@/server/ai/summary";
import { getOverview } from "@/server/modules/overview";

export const GET = withPermission("overview", async (_req, { role }) => summarise(await getOverview(role), role));
