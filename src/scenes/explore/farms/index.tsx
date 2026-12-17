"use client";
import { useEffect, useMemo, useState } from "react";
import { Dot } from "@/components/world/panels/bits";
import type { Status } from "@/lib/contracts";
import { dayYear, int, kg, mt, pct } from "@/lib/format";
import { STOP_INFO } from "@/lib/places";
import { ProcessView, STOCK_OR_PROCESS } from "../process-view";
import { ExplorerShell, type Card, type Level } from "../shell";
import { buyingStations } from "../stations";
import type { ExploreProps } from "../types";
import { useFarms, validPath, WET_AT_BUYING } from "./data";
import { FarmsScene } from "./scene";

const LEVELS: Level[] = [
  { crumb: "Farms", hint: "Pick a cluster to see its farmers", shot: { pos: [0, 5.4, 10.5], target: [0, 0.7, 0], box: [[-5, 0, -4], [5, 2.6, 2.2]] } },
  { crumb: "Cluster", hint: "Pick a farmer. Taller bars sold more leaf", shot: { pos: [0, 5.8, 7.8], target: [0, 0.2, -0.4], box: [[-2.6, 0, -3.9], [2.6, 1.6, 2.2]] } },
  { crumb: "Farmer", hint: "Pick a bale card to open it", shot: { pos: [0.3, 3.4, 7.4], target: [0, 0.8, 0.3], box: [[-2.6, 0, -0.5], [3, 2.2, 1.2]] } },
  { crumb: "Bale", hint: "The leaf in this bale, and where it went", shot: { pos: [0.3, 5.4, 7.8], target: [0.1, 0.5, -0.3], box: [[-4, 0, -3], [3.9, 1.7, 2.2]] } },
];

/** What each colour means, under the cards. Colour is never the only cue: labels say it too. */
function Legend({ items }: { items: [Status, string][] }) {
  return <ul className="glass flex flex-wrap gap-x-3 gap-y-1 rounded-lg px-2.5 py-1.5 text-xs text-ink-2">{items.map(([s, l]) => <li key={l} className="flex items-center gap-1.5"><Dot status={s} />{l}</li>)}</ul>;
}
const KEY: [Status, string][] = [["good", "Dry, on grade"], ["warn", `Wet, above ${WET_AT_BUYING}%`], ["bad", "In an off-grade lot"]];

/** Farms and buying: clusters, then a cluster's farmers, then a farmer's bale cards, then one bale opened. */
export default function FarmsExplorer({ path, go, role, data, pad }: ExploreProps) {
  const { farms, allowed, query } = useFarms(role);
  const at = useMemo(() => validPath(farms, path), [farms, path]);
  // A path that names nothing (an old link, a typo) is cut back once the records have loaded.
  useEffect(() => { if (farms && at.length !== path.length) go(at); }, [farms, at, path.length, go]);
  const depth = at.length, info = STOP_INFO.farms;
  const c = at[0] ? farms?.cluster.get(at[0]) : undefined, f = at[1] ? farms?.farmer.get(at[1]) : undefined, b = at[2] ? farms?.bale.get(at[2]) : undefined;
  const site = c && data.sites.find((s) => s.id === c.node.id);
  const [mode, setMode] = useState("stock");
  const modes = STOCK_OR_PROCESS(mode, setMode, "Farms");
  if (mode === "process") {
    // Bale cards of the cluster in view, or of every cluster.
    const cards = farms ? [...farms.bale.values()].filter((x) => !c || c.farmers.some((fm) => fm.bales.includes(x))) : [];
    const read = cards.filter((x) => x.facts.moisture !== null), wet = read.length ? read.filter((x) => x.facts.moisture! > WET_AT_BUYING).length / read.length : null;
    const buying = data.stages?.find((x) => x.name === "Buying") ?? null;
    return <ProcessView eyebrow={`${info.label} · Buying station`} title={c ? `Buying in ${c.node.label}` : "The buying station"} modes={modes} pad={pad}
      stations={buyingStations(buying, wet)} totals={[...(buying ? [{ label: "Reception loss", value: pct(buying.lossPct) }] : []), { label: "Bale cards", value: int(cards.length) }, ...(wet !== null ? [{ label: `Wet, above ${WET_AT_BUYING}%`, value: pct(wet * 100, 0) }] : [])]} />;
  }

  let title: string = info.label, subtitle: string = info.about, status: { status: Status; label: string } | undefined, cards: Card[] = [], aside = null as React.ReactNode;
  if (b && f) {
    const down = farms!.downstream(b.node.id);
    title = b.node.label; subtitle = `${f.node.label} · ${b.facts.grade ?? b.node.detail}`;
    if (b.status !== "good") status = { status: b.status, label: b.status === "bad" ? "Off-grade lot" : "Wet leaf" };
    cards = [{ label: "Weight", value: kg(b.node.kg) }];
    if (b.facts.bales !== null) cards.push({ label: "Bales", value: int(b.facts.bales) });
    if (b.facts.moisture !== null) cards.push({ label: "Moisture", value: pct(b.facts.moisture) });
    if (b.facts.bought) cards.push({ label: "Bought", value: dayYear(b.facts.bought) });
    cards.push({ label: "Went into", value: down.green.map((x) => x.node.label).join(", ") || "Not yet in a lot" });
    if (down.blend.length) cards.push({ label: "Ends in", value: down.blend.map((x) => x.node.label).join(", ") });
  } else if (f && c) {
    const lots = [...new Set(f.bales.flatMap((x) => x.lots.map((l) => l.label)))];
    title = f.node.label; subtitle = `${f.node.detail} · ${c.node.label}`;
    if (f.status !== "good") status = { status: f.status, label: f.offGrade ? "Off-grade lot" : "Wet leaf" };
    cards = [{ label: "Leaf sold", value: mt(f.node.kg) }, { label: "Bale cards", value: int(f.bales.length) }];
    if (f.moisture !== null) cards.push({ label: "Moisture", value: pct(f.moisture) });
    cards.push({ label: "Lots", value: lots.join(", ") || "None yet" });
    aside = <Legend items={KEY} />;
  } else if (c) {
    title = c.node.label; subtitle = c.node.detail;
    if (site && site.status !== "good") status = { status: site.status, label: "Wet leaf" };
    cards = site ? site.stats.map((s) => ({ label: s.label, value: s.value })) : [{ label: "Leaf bought", value: mt(c.node.kg) }];
    cards.push({ label: "Off-grade farmers", value: int(c.farmers.filter((x) => x.offGrade).length) }, { label: "Wet bale cards", value: int(c.farmers.reduce((s, x) => s + x.wet, 0)) });
    aside = <Legend items={KEY} />;
  } else if (farms) {
    cards = [{ label: "Clusters", value: int(farms.clusters.length) }, { label: "Farmers", value: int(farms.farmer.size) },
      { label: "Leaf bought", value: mt(farms.clusters.reduce((s, x) => s + x.node.kg, 0)) }, { label: "Traced to a farm", value: pct(farms.coverage.pct) }];
  } else if (!allowed) {
    aside = <p className="glass rounded-lg px-2.5 py-1.5 text-xs text-ink-2">Your role can see what each cluster sold, but not farm records.</p>;
  } else if (query.error) {
    aside = <p role="alert" className="glass rounded-lg px-2.5 py-1.5 text-xs text-ink-2">{query.error.message}</p>;
  }

  const levels = allowed ? LEVELS : [{ ...LEVELS[0]!, hint: "Each bar is leaf bought, coloured by moisture at buying" }];
  return <ExplorerShell outdoor eyebrow={depth ? `${info.label} · ${LEVELS[depth]!.crumb}` : "Brazil valley"} levels={levels} depth={depth} onDepth={(d) => go(at.slice(0, d))}
    title={title} subtitle={subtitle} status={status} cards={cards} aside={aside} pad={pad} modes={allowed ? modes : undefined}>
    <FarmsScene farms={farms} sites={data.sites} path={at} go={go} />
  </ExplorerShell>;
}
