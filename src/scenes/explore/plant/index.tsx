"use client";
import { useRef, useState, type ReactNode } from "react";
import type { Group } from "three";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { JourneyView } from "@/lib/contracts";
import { day, dec1, int, kg, mt, pct } from "@/lib/format";
import { STOP_INFO } from "@/lib/places";
import { useTokens } from "@/lib/tokens";
import { statusColor, type Shot, type V3 } from "../kit";
import { ExplorerShell, type Card, type Level } from "../shell";
import type { ExploreProps } from "../types";
import { stageId, useLotRows } from "./data";
import { Backdrop, LotMass, Rack, StageSplit, barStatus } from "./scene";

/** Lab moisture for the lot (or all lots), as a small trend under the cards. */
function Moisture({ points }: { points: JourneyView["moisture"] }) {
  if (points.length < 2) return null;
  const v = points.map((p) => p.pct), lo = Math.min(...v) - 0.3, hi = Math.max(...v) + 0.3, last = points.at(-1)!;
  const xy = (i: number, p: number) => `${(i / (points.length - 1)) * 100},${24 - ((p - lo) / (hi - lo)) * 24}`;
  return <figure className="glass w-56 rounded-lg px-2.5 py-2 shadow-none">
    <figcaption className="flex justify-between gap-2 text-[0.6875rem] font-medium uppercase tracking-wider text-ink-3"><span>Moisture</span><span className="tabular-nums text-ink">{pct(last.pct)}</span></figcaption>
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-1 h-8 w-full overflow-visible" aria-hidden>
      <polyline vectorEffect="non-scaling-stroke" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => xy(i, p.pct)).join(" ")} />
      {points.map((p, i) => { const [x, y] = xy(i, p.pct).split(","); return <circle key={p.date} cx={x} cy={y} r="1.6" fill="var(--accent)" vectorEffect="non-scaling-stroke" />; })}
    </svg>
    <p className="flex justify-between text-[0.6875rem] tabular-nums text-ink-3"><span>{day(points[0]!.date)}</span><span>{day(last.date)}</span></p>
    <p className="sr-only">{points.map((p) => `${day(p.date)}: ${pct(p.pct)}`).join(", ")}</p>
  </figure>;
}

/**
 * Slides a shot sideways so its subject sits in the middle of what the side panel leaves visible,
 * not in the middle of the whole canvas. 38° is the shell's field of view.
 */
function framed(pos: V3, target: V3, pad: ExploreProps["pad"]): Shot {
  const w = typeof window === "undefined" ? 1 : window.innerWidth, h = typeof window === "undefined" ? 1 : window.innerHeight;
  const d = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
  const shift = 0.85 * (pad.right / w / 2) * 2 * d * Math.tan((19 * Math.PI) / 180) * (w / h);
  return { pos: [pos[0] + shift, pos[1], pos[2]], target: [target[0] + shift, target[1], target[2]] };
}

/** Threshing plant: every processed lot → one lot through its five stages → one stage's output against its loss. */
export default function Explorer({ path, go, role, data, pad }: ExploreProps) {
  const t = useTokens(), allowed = can(role, "journey");
  const all = useApi<JourneyView>(allowed ? "/api/journey" : null);
  const lots = all.data?.lots, rows = useLotRows(lots);
  const lotId = path[0] && lots?.some((l) => l.id === path[0]) ? path[0] : null;

  // The last lot and stage stay mounted after stepping back, so they can fly home instead of vanishing.
  const [lastLot, setLastLot] = useState<string | null>(null);
  if (lotId && lotId !== lastLot) setLastLot(lotId);
  const shownLot = lotId ?? lastLot;
  const one = useApi<JourneyView>(shownLot ? `/api/journey?lot=${shownLot}` : null);
  const view = one.data?.lot === shownLot ? one.data : undefined, stages = view?.stages;
  const stageKey = lotId && path[1] && stages?.some((s) => stageId(s) === path[1]) ? path[1] : null;
  const [lastStage, setLastStage] = useState<{ lot: string; id: string } | null>(null);
  if (lotId && stageKey && (lastStage?.lot !== lotId || lastStage.id !== stageKey)) setLastStage({ lot: lotId, id: stageKey });
  const depth = !lotId ? 0 : !stageKey ? 1 : 2;
  const shownStage = depth >= 1 ? stageKey ?? (lastStage?.lot === lotId ? lastStage.id : null) : null;

  const rackRef = useRef<Group>(null), massRef = useRef<Group>(null), splitRef = useRef<Group>(null);
  const row = rows.find((r) => r.id === shownLot);
  const si = stages?.findIndex((s) => stageId(s) === shownStage) ?? -1, stage = si >= 0 ? stages![si]! : undefined;
  const lot = view && lotId ? view : undefined, picked = depth === 2 ? stage : undefined;
  const label = lots?.find((l) => l.id === lotId)?.label;

  const levels: Level[] = [
    { crumb: "All lots", hint: "Pick a lot's stack to follow its leaf through every stage", shot: framed([0, 5.8, 11.6], [0, 1.1, -0.3], pad) },
    { crumb: lotId ?? "Lot", hint: "Pick a stage to see what came out and what was lost", shot: framed([0, 3.6, 12.6], [0, 2.0, 0], pad) },
    { crumb: picked?.name ?? "Stage", hint: "Kept on the left, lost on the right", shot: framed([0.7, 3.4, 10.4], [0.1, 1.25, 1.5], pad) },
  ];
  const onDepth = (d: number) => go(path.slice(0, d));
  const eyebrow = STOP_INFO.plant.label;

  if (!allowed) {
    const site = data.sites.find((s) => s.kind === "plant");
    return <ExplorerShell eyebrow={eyebrow} title={site?.name ?? STOP_INFO.plant.short} subtitle="Lot losses need journey access. Site figures only." cards={site?.stats.map((s) => ({ label: s.label, value: s.value })) ?? []}
      levels={levels.slice(0, 1)} depth={0} onDepth={onDepth} pad={pad}><Backdrop depth={0} data={data} at={[0, 0, 0.6]} scale={0.2} /></ExplorerShell>;
  }

  let title: string, subtitle: string, cards: Card[], aside: ReactNode = null;
  if (picked) {
    title = picked.name; subtitle = `${picked.note}.`;
    cards = [{ label: "Went in", value: kg(picked.inputKg) }, { label: "Came out", value: kg(picked.outputKg) }, { label: "Lost", value: kg(picked.lossKg) },
      { label: "Loss", value: pct(picked.lossPct) }, { label: "Quality", value: dec1(picked.quality) }, { label: "Planned loss", value: picked.plannedLoss ? "Yes" : "No" }];
  } else if (lot) {
    const last = lot.stages.at(-1), th = lot.stages.find((s) => s.name === "Threshing"), avoid = lot.stages.filter((s) => !s.plannedLoss).sort((a, b) => b.lossPct - a.lossPct)[0];
    title = label ?? lot.lot ?? ""; subtitle = "What is left of every 100 kg bought, stage by stage. Hatching is the loss.";
    cards = [
      ...(lot.stages[0] ? [{ label: "Bought", value: mt(lot.stages[0].inputKg) }] : []),
      ...(last ? [{ label: `Left after ${last.name.toLowerCase()}`, value: `${int(last.remainingPer100)} of 100 kg` }] : []),
      ...(th ? [{ label: "Threshing loss", value: pct(th.lossPct) }] : []),
      ...(avoid ? [{ label: "Largest unplanned", value: `${avoid.name}, ${pct(avoid.lossPct)}` }] : []),
    ];
    aside = <Moisture points={lot.moisture} />;
  } else {
    const th = all.data?.stages.find((s) => s.name === "Threshing");
    title = STOP_INFO.plant.short; subtitle = "One stack per processed lot, as tall as what was packed. The bar on top is the share lost in threshing.";
    cards = [{ label: "Lots", value: lots ? int(lots.length) : "…" }, ...(th ? [{ label: "Packed", value: mt(th.outputKg) }, { label: "Threshing loss", value: pct(th.lossPct) }, { label: "Quality", value: dec1(th.quality) }] : [])];
    if (all.data) aside = <Moisture points={all.data.moisture} />;
  }

  return <ExplorerShell eyebrow={eyebrow} title={title} subtitle={subtitle} cards={cards} aside={aside} levels={levels} depth={depth} onDepth={onDepth} pad={pad}
    status={picked ? { status: picked.plannedLoss ? "neutral" : "warn", label: picked.plannedLoss ? "Planned loss" : "Not planned" } : undefined}>
    <Backdrop depth={depth} data={data} />
    <Rack rows={rows} hidden={row ? row.id : null} depth={depth} rackRef={rackRef} onPick={(id) => go([id])} />
    {row && <LotMass key={row.id} row={row} stages={stages} depth={depth} stage={shownStage} rackRef={rackRef} massRef={massRef} onOpen={() => go([row.id])} color={statusColor(t, barStatus(row, rows))} onPick={(id) => lotId && go([lotId, id])} />}
    {row && stage && stages && <StageSplit key={`${row.id}-${stage.name}`} s={stage} index={si} n={stages.length} before={si === 0 ? 100 : stages[si - 1]!.remainingPer100} depth={depth} massRef={massRef} splitRef={splitRef} />}
  </ExplorerShell>;
}
