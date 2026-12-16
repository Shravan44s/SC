export const ROLES = ["executive", "planner", "leaf", "factory"] as const;
export type Role = (typeof ROLES)[number];
export type Permission = "overview" | "network" | "demand" | "ageing" | "genealogy" | "journey" | "factory" | "execution" | "materials" | "sync" | "sync:run" | "assistant";

export const ROLE_INFO: Record<Role, { label: string; about: string }> = {
  executive: { label: "Executive", about: "Everything, from farm to market" },
  planner: { label: "Planner", about: "Demand, leaf cover, plan gaps and materials" },
  leaf: { label: "Leaf Manager", about: "Lots, ageing, tracing and leaf losses" },
  factory: { label: "Factory Manager", about: "Lines, waste, root causes and materials" },
};
const COMMON: Permission[] = ["overview", "network", "sync", "assistant"];
const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  executive: new Set([...COMMON, "demand", "ageing", "genealogy", "journey", "factory", "execution", "materials", "sync:run"]),
  planner: new Set([...COMMON, "demand", "ageing", "execution", "materials", "sync:run"]),
  leaf: new Set([...COMMON, "demand", "ageing", "genealogy", "journey"]),
  factory: new Set([...COMMON, "genealogy", "journey", "factory", "execution", "materials"]),
};
export const can = (role: Role, permission: Permission) => GRANTS[role].has(permission);
