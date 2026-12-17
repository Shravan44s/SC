import { withPermission } from "@/server/auth/session";
import { getReport } from "@/server/modules/report";

export const GET = withPermission("overview", (_req, { role }) => getReport(role));
