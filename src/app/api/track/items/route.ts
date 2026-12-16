import { withPermission } from "@/server/auth/session";
import { getTrackItems } from "@/server/modules/track";

export const GET = withPermission("genealogy", () => getTrackItems());
