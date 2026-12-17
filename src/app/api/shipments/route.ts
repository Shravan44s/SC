import { z } from "zod";
import type { ShipmentsView } from "@/lib/contracts";
import { withPermission } from "@/server/auth/session";
import { getExecution } from "@/server/modules/execution";
import { days, query } from "@/server/modules/params";

/** The market half of plan against actual, on its own so it stays open while the factory is switched off. */
export const GET = withPermission("shipments", async (req): Promise<ShipmentsView> => {
  const { marketMonth, markets, marketSkus, skus, sources } = await getExecution(query(req, z.object({ days })).days);
  return { marketMonth, markets, marketSkus, skus, sources };
});
