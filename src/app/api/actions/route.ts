import { withPermission } from "@/server/auth/session";
import { getActions } from "@/server/modules/actions";

export const GET = withPermission("overview", (_req, { role }) => getActions(role));
