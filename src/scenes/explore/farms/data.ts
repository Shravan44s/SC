"use client";
import { useMemo } from "react";
import { can, type Role } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { GenealogyView, GraphNode, Status } from "@/lib/contracts";

/** Leaf above this moisture at buying counts as wet. Mirrors WET_AT_BUYING in the network module, which is server-only. */
export const WET_AT_BUYING = 15;

/** A bale card's detail, read back into parts: "21 bales, Leaf, orange, 13.8% moisture, bought 2025-03-19". */
export interface BaleFacts { bales: number | null; grade: string | null; moisture: number | null; bought: string | null }
export function baleFacts(detail: string): BaleFacts {
  const m = /^(\d+) bales, (.+), ([\d.]+)% moisture, bought (\S+)$/.exec(detail);
  return m ? { bales: Number(m[1]), grade: m[2]!, moisture: Number(m[3]), bought: m[4]! } : { bales: null, grade: null, moisture: null, bought: null };
}

export interface Bale { node: GraphNode; facts: BaleFacts; status: Status; lots: GraphNode[] }
export interface Farmer { node: GraphNode; bales: Bale[]; moisture: number | null; wet: number; offGrade: boolean; status: Status }
export interface Cluster { node: GraphNode; farmers: Farmer[] }
export interface Farms {
  clusters: Cluster[]; byId: Map<string, GraphNode>;
  cluster: Map<string, Cluster>; farmer: Map<string, Farmer>; bale: Map<string, Bale>;
  /** Every node downstream of `id`, one list per kind, with the kg that flowed along the first link in. */
  downstream: (id: string) => Record<"green" | "processed" | "blend", { node: GraphNode; kg: number }[]>;
  coverage: GenealogyView["coverage"]; sources: GenealogyView["sources"];
}

/** Off-grade lot beats wet leaf: off-grade leaf is lost to its blend, wet leaf only needs watching. */
const statusOf = (offGrade: boolean, wet: boolean): Status => (offGrade ? "bad" : wet ? "warn" : "good");

export function buildFarms(g: GenealogyView): Farms {
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const out = new Map<string, { to: string; kg: number }[]>();
  for (const l of g.links) { const a = out.get(l.from); if (a) a.push({ to: l.to, kg: l.kg }); else out.set(l.from, [{ to: l.to, kg: l.kg }]); }
  const kids = (id: string, kind: GraphNode["kind"]) => (out.get(id) ?? []).map((l) => byId.get(l.to)).filter((n): n is GraphNode => n?.kind === kind);
  const bale = new Map<string, Bale>(), farmer = new Map<string, Farmer>(), cluster = new Map<string, Cluster>();
  const clusters = g.nodes.filter((n) => n.kind === "cluster").map((c): Cluster => {
    const farmers = kids(c.id, "farmer").map((f): Farmer => {
      const bales = kids(f.id, "bale").map((b): Bale => {
        const facts = baleFacts(b.detail), lots = kids(b.id, "green");
        const x: Bale = { node: b, facts, lots, status: statusOf(lots.some((l) => l.offGrade), (facts.moisture ?? 0) > WET_AT_BUYING) };
        bale.set(b.id, x);
        return x;
      });
      const weighed = bales.filter((b) => b.facts.moisture !== null), kg = weighed.reduce((s, b) => s + b.node.kg, 0);
      const moisture = kg > 0 ? weighed.reduce((s, b) => s + b.facts.moisture! * b.node.kg, 0) / kg : null;
      const wet = bales.filter((b) => (b.facts.moisture ?? 0) > WET_AT_BUYING).length, offGrade = bales.some((b) => b.status === "bad");
      const x: Farmer = { node: f, bales, moisture, wet, offGrade, status: statusOf(offGrade, wet > 0) };
      farmer.set(f.id, x);
      return x;
    });
    const x = { node: c, farmers };
    cluster.set(c.id, x);
    return x;
  });
  const downstream = (id: string) => {
    const res: ReturnType<Farms["downstream"]> = { green: [], processed: [], blend: [] }, seen = new Set<string>([id]), queue = [id];
    while (queue.length) for (const l of out.get(queue.shift()!) ?? []) {
      if (seen.has(l.to)) continue;
      seen.add(l.to); queue.push(l.to);
      const n = byId.get(l.to);
      if (n && (n.kind === "green" || n.kind === "processed" || n.kind === "blend")) res[n.kind].push({ node: n, kg: l.kg });
    }
    return res;
  };
  return { clusters, byId, cluster, farmer, bale, downstream, coverage: g.coverage, sources: g.sources };
}

/** The genealogy graph as clusters, farmers and bale cards. Null while loading or when the role may not see farm records. */
export function useFarms(role: Role) {
  const allowed = can(role, "genealogy");
  const q = useApi<GenealogyView>(allowed ? "/api/genealogy" : null);
  const farms = useMemo(() => (q.data ? buildFarms(q.data) : null), [q.data]);
  return { farms, allowed, query: q };
}

/** The drill path cut back to the part that still names real things: [cluster, farmer, bale]. */
export function validPath(f: Farms | null, path: string[]): string[] {
  if (!f) return [];
  const [c, fa, b] = path, cl = c ? f.cluster.get(c) : undefined;
  if (!cl) return [];
  const fm = fa ? cl.farmers.find((x) => x.node.id === fa) : undefined;
  if (!fm) return [cl.node.id];
  const bl = b ? fm.bales.find((x) => x.node.id === b) : undefined;
  return bl ? [cl.node.id, fm.node.id, bl.node.id] : [cl.node.id, fm.node.id];
}
