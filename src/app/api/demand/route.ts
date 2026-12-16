import { withPermission } from "@/server/auth/session";
import { getDemand } from "@/server/modules/demand";

export const GET = withPermission("demand", () => getDemand());
