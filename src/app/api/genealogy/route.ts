import { withPermission } from "@/server/auth/session";
import { getGenealogy } from "@/server/modules/genealogy";

export const GET = withPermission("genealogy", () => getGenealogy());
