export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { runSync, startScheduler } = await import("@/server/sync/run");
  startScheduler();
  // A database that is not reachable must not stop the server; screens show the error instead.
  void runSync().catch((e) => console.warn("[sync] first run failed:", e instanceof Error ? e.message : e));
}
