import { withPermission } from "@/server/auth/session";
import { getAgeing } from "@/server/modules/ageing";

export const GET = withPermission("ageing", () => getAgeing());
