import type { GraphLink } from "./contracts";

/** Every node upstream and downstream of `id`, including itself. Directions are walked separately so siblings do not light up. */
export function traceFrom(links: GraphLink[], id: string): { nodes: Set<string>; upstream: Set<string>; downstream: Set<string> } {
  const parents = new Map<string, string[]>(), children = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  for (const l of links) { push(parents, l.to, l.from); push(children, l.from, l.to); }
  const walk = (next: Map<string, string[]>) => {
    const seen = new Set<string>(), queue = [id];
    while (queue.length) for (const n of next.get(queue.pop()!) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    return seen;
  };
  const upstream = walk(parents), downstream = walk(children);
  return { upstream, downstream, nodes: new Set([id, ...upstream, ...downstream]) };
}
