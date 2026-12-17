import type { Permission, Role } from "./access";
import { can } from "./access";
import { ALL_STOPS, stopOn, type Stop } from "./features";

/** The app is one view. The URL says how far you have drilled in: /?at=warehouse&view=ageing&item=LOT-12 */
export type { Stop };
/** The stops that are switched on. A link to one that is off opens the world view. */
export const STOPS: readonly Stop[] = ALL_STOPS.filter(stopOn);
export type Place = "world" | "valley" | Stop;
export interface Where { at: Place; view: string | null; /** Second level inside a stop: cluster, lot, aisle, line or region. */ item: string | null; /** Levels below `item`, joined by "/": e.g. "Maker 1/B-204/pack-3". */ sub: string | null; /** Any genealogy node id. Lights its whole trail. */ trace: string | null }
export interface StopView { id: string; label: string; permission: Permission }
/** What each drill level is called at a stop. Threshing has one level below the stop. */
export const LEVELS: Record<Stop, readonly [string, string | null]> = { farms: ["Cluster", "Farmer"], plant: ["Lot", null], warehouse: ["Aisle", "Lot"], factory: ["Line", "Machine"], markets: ["Region", "SKU"] };
export const STOP_INFO: Record<Stop, { label: string; short: string; about: string; stage: string; views: StopView[] }> = {
  farms: { label: "Farms and buying", short: "Farms", about: "Where leaf is grown, cured and bought", stage: "Buying", views: [{ id: "origin", label: "Origin", permission: "genealogy" }, { id: "bought", label: "Bought", permission: "demand" }, { id: "suppliers", label: "Suppliers", permission: "journey" }] },
  plant: { label: "Threshing plant", short: "Threshing", about: "Stems and sand come out, lots are packed", stage: "Threshing", views: [{ id: "loss", label: "Loss and quality", permission: "journey" }] },
  warehouse: { label: "Leaf warehouse", short: "Ageing", about: "Leaf ages here until its window opens", stage: "Storage", views: [{ id: "ageing", label: "Ageing", permission: "ageing" }, { id: "cover", label: "Next quarter", permission: "demand" }] },
  factory: { label: "Factory A", short: "Factory", about: "Leaf is blended and made into packs", stage: "Manufacturing", views: [{ id: "waste", label: "Waste", permission: "factory" }, { id: "plan", label: "Plan gap", permission: "execution" }, { id: "materials", label: "Materials", permission: "materials" }] },
  markets: { label: "Markets", short: "Markets", about: "Packs leave for three regions", stage: "", views: [{ id: "shipped", label: "Shipped", permission: "shipments" }] },
};
export const viewsFor = (role: Role, stop: Stop) => STOP_INFO[stop].views.filter((v) => can(role, v.permission));
export const isStop = (p: string): p is Stop => (STOPS as readonly string[]).includes(p);

export function readWhere(q: { get(k: string): string | null }): Where {
  const at = q.get("at") ?? "";
  return { at: at === "valley" || isStop(at) ? at : "world", view: q.get("view"), item: q.get("item"), sub: q.get("item") ? q.get("sub") : null, trace: q.get("trace") };
}
export function placeHref(w: Partial<Where>): string {
  const q = new URLSearchParams();
  if (w.at && w.at !== "world") q.set("at", w.at);
  for (const k of ["view", "item", "sub", "trace"] as const) if (w[k]) q.set(k, w[k]);
  const s = q.toString();
  return s ? `/?${s}` : "/";
}

/** The drill path below a stop: [item, ...sub]. */
export const pathOf = (w: Where): string[] => (w.item ? [w.item, ...(w.sub ? w.sub.split("/") : [])] : []);
/** The same place with a new drill path. */
export const withPath = (w: Where, path: string[]): Where => ({ ...w, item: path[0] ?? null, sub: path.length > 1 ? path.slice(1).join("/") : null });
