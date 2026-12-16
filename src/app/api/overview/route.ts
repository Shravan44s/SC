import { getOverview } from "@/server/modules/overview";
import { withPermission } from "@/server/auth/session";

export const GET = withPermission("overview", async (_req, { role }) => getOverview(role));
