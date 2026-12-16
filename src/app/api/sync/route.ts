import { withPermission } from "@/server/auth/session";
import { getSyncView } from "@/server/modules/sync";
import { runSync } from "@/server/sync/run";

export const GET = withPermission("sync", (_req, { role }) => getSyncView(role));
/** Refreshes the local copy from the sources. It writes only to the app's own database. */
export const POST = withPermission("sync:run", async (_req, { role }) => { await runSync(); return getSyncView(role); });
