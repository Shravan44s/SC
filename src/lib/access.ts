import { stopOn } from "./features";

export const ROLES = ["executive", "planner", "leaf", "factory"] as const;
export type Role = (typeof ROLES)[number];
export type Permission = "overview" | "network" | "demand" | "ageing" | "genealogy" | "journey" | "factory" | "execution" | "shipments" | "materials" | "sync" | "sync:run" | "assistant";

export const ROLE_INFO: Record<Role, { label: string; about: string }> = {
  executive: { label: "Executive", about: stopOn("markets") ? "Everything, from farm to market" : "Everything, from farm to warehouse" },
  planner: { label: "Planner", about: stopOn("factory") ? "Demand, leaf cover, plan gaps and materials" : stopOn("markets") ? "Demand, leaf cover, ageing and shipments" : "Demand, leaf cover and ageing" },
  leaf: { label: "Leaf Manager", about: "Lots, ageing, tracing and leaf losses" },
  factory: { label: "Factory Manager", about: "Lines, waste, root causes and materials" },
};
const COMMON: Permission[] = ["overview", "network", "sync", "assistant"];
const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  executive: new Set([...COMMON, "demand", "ageing", "genealogy", "journey", "factory", "execution", "shipments", "materials", "sync:run"]),
  planner: new Set([...COMMON, "demand", "ageing", "execution", "shipments", "materials", "sync:run"]),
  leaf: new Set([...COMMON, "demand", "ageing", "genealogy", "journey"]),
  factory: new Set([...COMMON, "genealogy", "journey", "factory", "execution", "shipments", "materials"]),
};
/** Data that only exists for a stop closes with it, so views, figures, APIs and the assistant all follow one switch. */
const CLOSED: ReadonlySet<Permission> = new Set([...(stopOn("factory") ? [] : ["factory", "execution", "materials"] as const), ...(stopOn("markets") ? [] : ["shipments"] as const)]);
export const isClosed = (permission: Permission) => CLOSED.has(permission);
export const can = (role: Role, permission: Permission) => !isClosed(permission) && GRANTS[role].has(permission);
/** Roles offered at sign-in. The factory role has no place of its own while the factory is off. */
export const OPEN_ROLES: readonly Role[] = ROLES.filter((r) => r !== "factory" || stopOn("factory"));
