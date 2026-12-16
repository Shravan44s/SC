import { withPermission } from "@/server/auth/session";
import { getMaterials } from "@/server/modules/materials";

export const GET = withPermission("materials", () => getMaterials());
