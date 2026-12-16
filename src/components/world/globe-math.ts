import type { FlowStatus, NetworkFlow, NetworkSite, NetworkView, Status } from "@/lib/contracts";

export interface LngLat { lng: number; lat: number }
/** Centre and radius of the sphere in pixels, with its rotation in degrees. */
export interface Sphere { cx: number; cy: number; r: number; rotX: number; rotY: number }
const RAD = Math.PI / 180;

/** Screen position of a point `lift` radii above the surface. `depth` above 0 faces the viewer. */
export function onSphere(s: Sphere, p: LngLat, lift = 0): { x: number; y: number; depth: number } {
  const l = (p.lng + s.rotX) * RAD, f = p.lat * RAD, t = s.rotY * RAD;
  const x = Math.cos(f) * Math.cos(l), y = Math.cos(f) * Math.sin(l), z = Math.sin(f), k = s.r * (1 + lift);
  return { x: s.cx + k * y, y: s.cy - k * (z * Math.cos(t) + x * Math.sin(t)), depth: x * Math.cos(t) - z * Math.sin(t) };
}
/** Points along the great circle, rising to an arch in the middle. */
export function arch(a: LngLat, b: LngLat, steps: number): { at: LngLat; lift: number }[] {
  const v = (p: LngLat) => [Math.cos(p.lat * RAD) * Math.cos(p.lng * RAD), Math.cos(p.lat * RAD) * Math.sin(p.lng * RAD), Math.sin(p.lat * RAD)] as const;
  const m = v(a), n = v(b), angle = Math.acos(Math.min(1, m[0] * n[0] + m[1] * n[1] + m[2] * n[2])) || 1e-6, high = Math.min(0.3, angle * 0.32);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, p = Math.sin((1 - t) * angle) / Math.sin(angle), q = Math.sin(t * angle) / Math.sin(angle);
    const x = p * m[0] + q * n[0], y = p * m[1] + q * n[1], z = p * m[2] + q * n[2];
    return { at: { lng: Math.atan2(y, x) / RAD, lat: Math.asin(Math.max(-1, Math.min(1, z))) / RAD }, lift: Math.sin(Math.PI * t) * high };
  });
}
/** The equivalent of `to` closest to `from`, so turns take the short way round. */
export const nearest = (from: number, to: number) => from + ((((to - from + 180) % 360) + 360) % 360) - 180;

const rgb = (h: string) => { const s = h.replace("#", ""), f = s.length === 3 ? [...s].map((c) => c + c).join("") : s; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
/** Blend two hex colours. `t` = 0 gives `a`. */
export function mix(a: string, b: string, t: number): string {
  const p = rgb(a), q = rgb(b);
  return `#${p.map((v, i) => Math.round(v + ((q[i] ?? v) - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export type Region = "Brazil";
export interface RegionInfo { name: Region; code: "BR"; at: LngLat; sites: NetworkSite[]; status: Status; line: string }
const RANK: Record<Status, number> = { bad: 3, warn: 2, good: 1, neutral: 0 };
/** One group per country, with a short status counted from its own sites. */
export function region(network: NetworkView, name: Region): RegionInfo | null {
  const sites = network.sites.filter((s) => s.country === name), first = sites[0];
  if (!first) return null;
  const status = sites.reduce<Status>((w, s) => (RANK[s.status] > RANK[w] ? s.status : w), "neutral");
  const n = sites.filter((s) => s.status === status).length, many = `${n} of ${sites.length} sites`;
  const line = status === "bad" ? `${many} need attention` : status === "warn" ? `${many} at risk` : "All sites on plan";
  return { name, code: "BR", at: { lng: first.lng, lat: first.lat }, sites, status, line };
}

export const FLOW: Record<FlowStatus, { label: string; dash: string; token: "good-mark" | "warn-mark" | "bad-mark" }> = {
  on_plan: { label: "On plan", dash: "", token: "good-mark" }, at_risk: { label: "At risk", dash: "9 5", token: "warn-mark" }, delayed: { label: "Delayed", dash: "2 5", token: "bad-mark" },
};
export interface Arc { flow: NetworkFlow; from: NetworkSite; to: NetworkSite; points: ReturnType<typeof arch>; width: number }
export function arcsOf(network: NetworkView): Arc[] {
  const site = new Map(network.sites.map((s) => [s.id, s]));
  return network.flows.flatMap((flow) => {
    const from = site.get(flow.from), to = site.get(flow.to);
    return from && to ? [{ flow, from, to, points: arch(from, to, 20), width: 1.6 + flow.weight * 2.6 }] : [];
  });
}
