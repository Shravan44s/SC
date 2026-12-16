import { withPermission } from "@/server/auth/session";
import { getNetwork } from "@/server/modules/network";

export const GET = withPermission("network", () => getNetwork());
