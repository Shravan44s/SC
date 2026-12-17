"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { AgeingView, LotAgeing, Status } from "@/lib/contracts";
import { day, int, mt, pct, usd } from "@/lib/format";
import { DRY_STORE_MAX_HUMIDITY } from "@/lib/thresholds";
import { ExplorerShell, type Card, type Level } from "../shell";
import type { ExploreProps } from "../types";
import { aisleOf, aislesOf, readPath, worst } from "./aisles";
import { KG_CASE, stackOf } from "./layout";
import { WarehouseScene, daysText, type Picked } from "./scene";
import { ZONES_SHOT, ZonesScene, zonesOf } from "./zones";
import { STOCK_OR_PROCESS } from "../process-view";

/** One shot per level, aimed at the podium. The shell slides the picture clear of the side panel and the title column. */
const SHOTS: Level["shot"][] = [
  { pos: [0, 7.4, 10.6], target: [0, 0.2, 0.3], box: [[-4.7, 0, -2.9], [4.5, 1.6, 3.1]] },
  { pos: [0, 4, 9.4], target: [0, 0.7, 0], box: [[-4.2, 0, -0.8], [3.9, 2.1, 1]] },
  { pos: [1.5, 3.4, 9], target: [0, 0.8, 1.4], box: [[-2.8, 0, -0.4], [2.8, 2.3, 3.5]] },
  { pos: [0.3, 3.3, 8.6], target: [0.1, 0.85, 1.3], box: [[-3.1, 0, 0.3], [3.4, 2.5, 4]] },
];
const NO_LOTS: LotAgeing[] = [];
/** The worst status in a set, with the API's own words for it. */
const headline = (lots: LotAgeing[]): { status: Status; label: string } | undefined => { const s = worst(lots), l = lots.find((x) => x.status === s); return l && { status: s, label: l.statusLabel }; };

/** Leaf warehouse: aisles → aisle → lot → case. */
export default function WarehouseExplorer({ path, go, role, pad }: ExploreProps) {
  const allowed = can(role, "ageing");
  const query = useApi<AgeingView>(allowed ? "/api/ageing" : null);
  const lots = query.data?.lots ?? NO_LOTS;
  const aisles = useMemo(() => aislesOf(lots), [lots]);
  const at = useMemo(() => readPath(lots, path), [lots, path]);

  // Older links name a lot straight after the stop. Move them onto its aisle once, without waiting for a click,
  // replacing the old entry so Back goes to where you came from instead of bouncing into this redirect again.
  const moved = useRef<string | null>(null), legacy = at.legacy?.join("/") ?? null;
  useEffect(() => { if (legacy && moved.current !== legacy) { moved.current = legacy; go(legacy.split("/"), { replace: true }); } }, [legacy, go]);

  const aisle = aisles.find((a) => a.id === at.aisleId) ?? null, lot = aisle?.lots.find((l) => l.id === at.lotId) ?? null;
  const stack = useMemo(() => (lot ? stackOf(lot.currentKg) : null), [lot]);
  const n = at.caseId ? Number(/^case-(\d+)$/.exec(at.caseId)?.[1] ?? 0) : 0, caseIdx = stack && n >= 1 && n <= stack.n ? n - 1 : null;
  const depth = !aisle ? 0 : !lot ? 1 : caseIdx === null ? 2 : 3;
  const ids = useMemo(() => [aisle?.id, lot?.id, caseIdx === null ? undefined : `case-${caseIdx + 1}`].filter((x): x is string => !!x), [aisle, lot, caseIdx]);
  const onDepth = useCallback((d: number) => go(ids.slice(0, d)), [go, ids]);
  const pick = useMemo(() => ({
    onAisle: (id: string) => go([id]),
    onLot: (id: string) => aisle && go([aisle.id, id]),
    onCase: (i: number) => aisle && lot && go([aisle.id, lot.id, `case-${i + 1}`]),
  }), [go, aisle, lot]);
  const picked = useMemo<Picked>(() => ({ aisle, lot, caseIdx, depth }), [aisle, lot, caseIdx, depth]);

  const levels: Level[] = [
    { crumb: "Ageing", hint: "Click an aisle to walk along it", shot: SHOTS[0]! },
    { crumb: aisle?.id ?? "Aisle", hint: `Click a lot to bring it forward · one case is about ${mt(KG_CASE)}`, shot: SHOTS[1]! },
    { crumb: lot?.id ?? "Lot", hint: "Click a case to open it", shot: SHOTS[2]! },
    { crumb: caseIdx === null ? "Case" : `Case ${caseIdx + 1}`, hint: "Tubes show the leaf and the store air; each outline is the most that part can add to the risk score", shot: SHOTS[3]! },
  ];

  const [mode, setMode] = useState("stock"), [zoneId, setZoneId] = useState<string | null>(null);
  const modes = STOCK_OR_PROCESS(mode, setMode, "Aisles");
  // An aisle or lot picked in the side panel lives in the racks, so leave the stores view to show it.
  const key = path.join("/"), [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); if (key) setMode("stock"); }
  const zones = useMemo(() => zonesOf(lots), [lots]);
  if (allowed && mode === "process") {
    const z = zones.find((x) => x.id === zoneId), moves = lots.filter((l) => l.action === "transfer");
    const zCards: Card[] = z ? [{ label: "Humidity", value: `${pct(z.humidity, 0)}, dry store ${DRY_STORE_MAX_HUMIDITY}% max` }, { label: "Temperature", value: `${z.temp} °C` }, { label: "Stock", value: mt(z.kg) }] : [{ label: "Stores", value: int(zones.length) }, { label: "Too humid", value: int(zones.filter((x) => x.status === "bad").length) }, { label: "Moves to make", value: moves.length ? moves.map((l) => l.id).join(", ") : "None" }];
    const openLot = (l: LotAgeing) => { setMode("stock"); go([aisleOf(l), l.id]); };
    const zLots = z && <div className="glass max-w-sm rounded-xl p-3 text-sm"><p className="font-medium">Lots in this store</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">{z.lots.map((l) => <li key={l.id}><button type="button" onClick={() => openLot(l)} className="min-h-8 rounded-full border border-line bg-surface px-3 text-xs font-medium hover:border-accent">{l.id}</button></li>)}</ul></div>;
    return <ExplorerShell eyebrow="Leaf warehouse · Stores" title={z ? z.name : "Air in each store"} subtitle={z ? (z.status === "bad" ? "Too humid for ageing leaf" : "Dry enough") : `Columns are humidity; the ring is the ${DRY_STORE_MAX_HUMIDITY}% dry limit. Forklifts show the moves the plan calls for.`}
      status={z ? { status: z.status, label: z.status === "bad" ? "Too humid" : z.status === "warn" ? "Near the limit" : "Dry" } : undefined}
      cards={zCards} aside={zLots} modes={modes} pad={pad} floor={7.5} levels={[{ crumb: "Stores", hint: "Pick a store to see its air and lots", shot: ZONES_SHOT }]} depth={0} onDepth={() => setZoneId(null)}>
      <ZonesScene zones={zones} picked={zoneId} onPick={(id) => setZoneId(id === zoneId ? null : id)} />
    </ExplorerShell>;
  }

  let title = "Ageing", subtitle: string | undefined = "Leaf ages here until its window opens.", status: { status: Status; label: string } | undefined, cards: Card[] = [];
  let eyebrow = "Leaf warehouse";
  const d = query.data;
  if (!allowed) subtitle = "Your role does not include lot ageing.";
  else if (query.error) subtitle = query.error.message;
  else if (!d) subtitle = "Loading lots…";
  else if (depth === 0) {
    status = d.atRiskKg > 0 ? headline(lots) : undefined;
    cards = [{ label: "In stock", value: mt(d.totalKg) }, { label: "At risk", value: mt(d.atRiskKg) }, { label: "At risk value", value: usd(d.atRiskUsd) }, { label: "Aisles", value: int(aisles.length) }];
  } else if (aisle && depth === 1) {
    const ageing = aisle.lots.filter((l) => l.daysLeft !== null), soon = ageing.length ? Math.min(...ageing.map((l) => l.daysLeft!)) : null;
    eyebrow = `Leaf warehouse · ${aisle.warehouse}`; title = aisle.label; subtitle = `${aisle.lots.length} ${aisle.lots.length === 1 ? "lot" : "lots"}, ${mt(aisle.kg)}`; status = headline(aisle.lots);
    cards = [{ label: "In aisle", value: mt(aisle.kg) }, { label: "At risk", value: mt(aisle.atRiskKg) }, ...(soon !== null ? [{ label: "Soonest close", value: `${int(soon)} days` }] : [])];
  } else if (aisle && lot && stack) {
    eyebrow = `${aisle.warehouse} · ${aisle.id === "R" ? "floor" : `aisle ${aisle.id}`} · bay ${lot.bay}`; status = { status: lot.status, label: lot.statusLabel };
    const m = lot.moisturePct === null ? "No sample" : `${pct(lot.moisturePct)} (${lot.moistureRange[0]} to ${lot.moistureRange[1]}%)`;
    if (depth === 2) {
      title = lot.id; subtitle = `${lot.gradeName} · ${lot.actionLabel}`;
      cards = [{ label: "Grade", value: lot.gradeName }, { label: "Stock", value: mt(lot.currentKg) }, { label: "Value", value: usd(lot.valueUsd) },
        { label: "Window opens", value: lot.windowOpens ? day(lot.windowOpens) : "Not set" }, { label: "Window closes", value: lot.windowCloses ? day(lot.windowCloses) : "Not set" },
        { label: "Days left", value: lot.daysLeft === null ? "Not started" : int(lot.daysLeft) }, { label: "Action", value: lot.actionLabel }, { label: "Moisture", value: m },
        { label: "Humidity", value: pct(lot.humidityPct, 0) }, { label: "Temperature", value: `${lot.tempC} °C` }];
    } else {
      title = `Case ${caseIdx! + 1}`; subtitle = `${lot.id}, one of ${stack.n} cases of ${lot.gradeName.toLowerCase()} · ${daysText(lot)}`;
      cards = [{ label: "Moisture", value: m }, { label: "Humidity", value: pct(lot.humidityPct, 0) }, { label: "Temperature", value: `${lot.tempC} °C` }, ...(lot.score !== null ? [{ label: "Risk score", value: `${int(lot.score)} of 100` }] : [])];
    }
  }

  return <ExplorerShell eyebrow={eyebrow} levels={levels} depth={depth} onDepth={onDepth} title={title} subtitle={subtitle} status={status} cards={cards} pad={pad} floor={7.5} modes={allowed ? modes : undefined}
    locked={allowed ? undefined : { role, permission: "ageing", what: "lot ageing" }}>
    {aisles.length > 0 && <WarehouseScene aisles={aisles} picked={picked} pick={pick} />}
  </ExplorerShell>;
}
