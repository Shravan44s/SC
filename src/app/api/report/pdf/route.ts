import { withPermission, type GuardedRoute } from "@/server/auth/session";
import { getReport } from "@/server/modules/report";
import { drawReport } from "@/server/modules/report/pdf";

/** Drawn inside the shared guard, so sign-in, role, data and error rules are the same as for every other route. */
const guarded = withPermission("overview", async (_req, { role }) => {
  const report = await getReport(role);
  return { fileName: report.fileName, base64: Buffer.from(await drawReport(report)).toString("base64") };
});
async function file(req: Request): Promise<Response> {
  const res = await guarded(req);
  if (!res.ok) return res;
  const { fileName, base64 } = (await res.json()) as { fileName: string; base64: string };
  return new Response(Buffer.from(base64, "base64"), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "private, no-store" } });
}
export const GET: GuardedRoute = Object.assign(file, { permission: guarded.permission });
