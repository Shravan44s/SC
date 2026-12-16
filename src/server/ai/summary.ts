import "server-only";
import type { Role } from "@/lib/access";
import type { Narrative, OverviewView, Source } from "@/lib/contracts";
import { narrate } from "./narrative";

const sentence = (s: string) => `${s.trim().replace(/[.\s]+$/, "")}.`;
/** Weekly summary of what the role can see: alerts that need a decision, then what is on track. */
export async function summarise(view: OverviewView, role: Role): Promise<Narrative & { sources: Source[] }> {
  const urgent = [...view.alerts].sort((a, b) => Number(b.severity === "bad") - Number(a.severity === "bad")).slice(0, 4);
  const fine = view.kpis.filter((k) => k.status === "good");
  const template = [
    ...(urgent.length ? urgent.map((a) => `${sentence(a.title)} ${sentence(a.action)}`) : ["Nothing needs a decision this week."]),
    ...(fine.length ? [`On track: ${fine.map((k) => `${k.label.toLowerCase()} (${k.display})`).join(", ")}.`] : []),
  ].join(" ");
  const facts = { role, asOf: view.asOf, alerts: urgent.map(({ severity, title, detail, action }) => ({ severity, title, detail, action })), kpis: view.kpis.map(({ label, display, detail, statusLabel }) => ({ label, display, detail, statusLabel })) };
  const sources = new Map(view.kpis.flatMap((k) => k.sources).map((s) => [`${s.system}|${s.detail}`, s]));
  return { ...(await narrate("summary", facts, template)), sources: [...sources.values()] };
}
