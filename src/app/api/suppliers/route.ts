import { withPermission } from "@/server/auth/session";
import { getSuppliers } from "@/server/modules/suppliers";

export const GET = withPermission("journey", () => getSuppliers());
