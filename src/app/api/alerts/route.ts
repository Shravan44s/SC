import { withPermission } from "@/server/auth/session";
import { getAlerts } from "@/server/modules/alerts";

export const GET = withPermission("overview", (_req, { role }) => getAlerts(role));
