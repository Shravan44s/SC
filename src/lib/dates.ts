/** Date helpers on YYYY-MM-DD strings in UTC, so results never depend on the machine's time zone. */
export const AS_OF = "2026-12-16";
export const DAY_MS = 86_400_000;
export const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(toMs(d) + n * DAY_MS);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export function addMonths(d: string, n: number): string {
  const t = new Date(toMs(d));
  t.setUTCMonth(t.getUTCMonth() + n);
  return iso(t.getTime());
}
export const monthOf = (d: string) => `${d.slice(0, 7)}-01`;
const SHUTDOWN = new Set(["2026-12-25", "2027-01-01"]);
export function isProductionDay(d: string): boolean {
  const w = new Date(toMs(d)).getUTCDay();
  return w !== 0 && w !== 6 && !SHUTDOWN.has(d);
}
export function productionDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (isProductionDay(d)) out.push(d);
  return out;
}
/** The planning quarter that follows the as-of date. */
export const NEXT_QUARTER = { from: "2027-01-01", to: "2027-03-31", label: "Q1 2027" } as const;
