import { withPermission } from "@/server/auth/session";
import { getSeasons } from "@/server/modules/seasons";

export const GET = withPermission("genealogy", () => getSeasons());
