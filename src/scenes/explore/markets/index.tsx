"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Color, type Group } from "three";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { ShipmentsView } from "@/lib/contracts";
import { int, month, msticks, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { statusColor, useFly } from "../kit";
import { ExplorerShell, type Card, type Level } from "../shell";
import type { ExploreProps } from "../types";
import { Cigarette } from "./cigarette";
import { Docks, Lineup, casesFor, lineupX, rowWidth, type Dock, type SkuRow } from "./docks";
import {
  CASE_ON_PALLET, CASE_PARK, CASE_SLOTS, CASE_SPOT, CIG_QUAT, CIG_SLOTS, HERO_IN_PACK, HERO_SPOT, OUTER_IN_CASE, OUTER_PARK, OUTER_SLOTS, OUTER_SPOT,
  PACK_PARK, PACK_QUAT, PACK_SLOTS, PACK_SPOT, PALLET_PARK, PALLET_SPOT, PER, SHOTS, STICKS,
} from "./layout";
import { CaseModel, OuterModel, PackModel, Pallet, useOpening } from "./packaging";

const CRUMBS = ["Markets", "Region", "SKU", "Case", "Outer", "Pack", "Cigarette"];
const HINTS = [
  "Pick a region's dock to see what it shipped",
  "Pick a SKU's pallet. The outline is demand, the line is what shipped",
  "Pick a case to lift it off the pallet",
  "Pick an outer from the open case",
  "Pick a pack from the outer",
  "Pick a cigarette to draw it out",
  "Click the cigarette to close or open it",
];
/** "case-3" → 3, when it is a whole number below `count`. */
const slot = (id: string | undefined, prefix: string, count: number) => {
  const m = id?.match(new RegExp(`^${prefix}-(\\d+)$`)), n = m ? Number(m[1]) : -1;
  return n >= 0 && n < count ? n : null;
};

/** Reads a drill path against the data. `depth` is how much of it is valid. */
function resolve(path: string[], docks: Dock[], d: ShipmentsView | undefined) {
  const region = docks.find((r) => r.id === path[0]) ?? null;
  const skus: SkuRow[] = region && d ? d.marketSkus.filter((s) => s.market === region.name) : [];
  const max = Math.max(1e-9, ...skus.map((s) => s.plan));
  const sku = skus.find((s) => s.skuId === path[1]) ?? null;
  const cases = sku ? casesFor(sku, max) : 0;
  const caseN = sku ? slot(path[2], "case", cases) : null;
  const outerN = caseN !== null ? slot(path[3], "outer", PER.outers) : null;
  const packN = outerN !== null ? slot(path[4], "pack", PER.packs) : null;
  const cigN = packN !== null ? slot(path[5], "cig", PER.sticks) : null;
  const depth = !region ? 0 : !sku ? 1 : caseN === null ? 2 : outerN === null ? 3 : packN === null ? 4 : cigN === null ? 5 : 6;
  return { region, skus, max, sku, cases, caseN, outerN, packN, cigN, depth };
}
type At = ReturnType<typeof resolve>;

type FlyOpts = Parameters<typeof useFly>[1];
/**
 * One flying container. It is mounted while its id is remembered, so stepping back plays the flight home
 * instead of popping; it stays hidden for its first frame, until it has been moved to its slot.
 */
function Flyer({ me, opens, children, ...fly }: FlyOpts & { me: RefObject<Group | null>; opens: boolean; children: (open: RefObject<number>) => ReactNode }) {
  useFly(me, fly);
  const open = useOpening(me, fly.podium, opens), frames = useRef(0);
  useFrame(() => { if (frames.current < 2 && me.current) me.current.visible = ++frames.current > 1; });
  return <group ref={me} visible={false}>{children(open)}</group>;
}

function Hero({ me, parent, cig, depth, blend }: { me: RefObject<Group | null>; parent: RefObject<Group | null>; cig: number; depth: number; blend: string }) {
  const [landed, setLanded] = useState(false), [shut, setShut] = useState(false);
  const focused = depth >= 6;
  useFrame(() => { const g = me.current, on = focused && !!g && g.position.distanceTo(HERO_SPOT.pos) < 0.3; if (on !== landed) { setLanded(on); if (!on) setShut(false); } });
  return <Flyer me={me} parent={parent} slot={CIG_SLOTS[cig]!} slotRot={CIG_QUAT} slotScale={HERO_IN_PACK} focused={focused} podium={HERO_SPOT} spawn={cig} opens={false}>
    {() => <Cigarette open={landed && !shut} interactive={focused} onToggle={() => setShut((s) => !s)} blend={blend} />}
  </Flyer>;
}

function Stage({ docks, at, held, go, colorOf }: { docks: Dock[]; at: At; held: At; go: (p: string[]) => void; colorOf: (sku: string) => string }) {
  const t = useTokens(), docksRef = useRef<Group>(null), lineup = useRef<Group>(null), pallet = useRef<Group>(null), box = useRef<Group>(null), outer = useRef<Group>(null), pack = useRef<Group>(null), hero = useRef<Group>(null);
  const depth = at.depth, h = held, color = h.sku ? colorOf(h.sku.skuId) : "#888888";
  const base = [h.region?.id, h.sku?.skuId, `case-${h.caseN}`, `outer-${h.outerN}`, `pack-${h.packN}`].filter(Boolean) as string[];
  const to = (d: number, id: string) => go([...base.slice(0, d), id]);
  const si = h.sku ? h.skus.findIndex((s) => s.skuId === h.sku!.skuId) : -1;
  return <>
    <Docks docks={docks} active={depth === 0} onPick={(id) => go([id])} holder={docksRef} />
    {h.region && <Lineup skus={h.skus} held={h.sku?.skuId ?? null} active={depth === 1} shown={depth === 1} onPick={(id) => to(1, id)} holder={lineup} />}
    {h.sku && <Flyer me={pallet} parent={lineup} slot={[lineupX(si, h.skus.length), 0, 0]} focused={depth >= 2} podium={PALLET_SPOT} parked={depth >= 3} park={PALLET_PARK} spawn={h.sku.skuId} opens={false}>
      {() => <Pallet cases={h.cases} skip={h.caseN} wrap={depth < 2} pickable={depth === 2} onPick={(i) => to(2, `case-${i}`)}
        ghost={depth <= 2 ? { plan: (4 * h.sku!.plan) / h.max, shipped: (4 * h.sku!.actual) / h.max, color: statusColor(t, h.sku!.status) } : null} />}
    </Flyer>}
    {h.caseN !== null && <Flyer me={box} parent={pallet} slot={CASE_SLOTS[h.caseN]!} slotScale={CASE_ON_PALLET} focused={depth >= 3} podium={CASE_SPOT} parked={depth >= 4} park={CASE_PARK} spawn={h.caseN} opens={depth >= 3}>
      {(open) => <CaseModel open={open} skip={h.outerN} color={color} pickable={depth === 3} onPick={(i) => to(3, `outer-${i}`)} />}
    </Flyer>}
    {h.outerN !== null && <Flyer me={outer} parent={box} slot={OUTER_SLOTS[h.outerN]!} slotScale={OUTER_IN_CASE} focused={depth >= 4} podium={OUTER_SPOT} parked={depth >= 5} park={OUTER_PARK} spawn={h.outerN} opens={depth >= 4}>
      {(open) => <OuterModel open={open} skip={h.packN} color={color} pickable={depth === 4} onPick={(i) => to(4, `pack-${i}`)} />}
    </Flyer>}
    {h.packN !== null && <Flyer me={pack} parent={outer} slot={PACK_SLOTS[h.packN]!} slotRot={PACK_QUAT} focused={depth >= 5} podium={PACK_SPOT} parked={depth >= 6} park={PACK_PARK} spawn={h.packN} opens={depth >= 5}>
      {(open) => <PackModel open={open} skip={h.cigN} color={color} pickable={depth === 5} onPick={(i) => to(5, `cig-${i}`)} />}
    </Flyer>}
    {h.cigN !== null && <Hero me={hero} parent={pack} cig={h.cigN} depth={depth} blend={h.sku!.blend.name} />}
  </>;
}

/** Markets: three regional docks → a region's SKU pallets → a pallet → case → outer → pack → one cigarette. */
export default function Explorer({ path, go, role, data, pad }: ExploreProps) {
  const t = useTokens(), allowed = can(role, "shipments");
  const { data: d, error } = useApi<ShipmentsView>(allowed ? "/api/shipments?days=30" : null);
  const docks = useMemo<Dock[]>(() => data.sites.filter((s) => s.kind === "market").map((s) => ({ id: s.id, name: s.name, row: d?.markets.find((m) => m.name === s.name) ?? null })), [data.sites, d]);

  // Remember the deepest path while you step back up it, so containers fly home rather than vanish.
  const [mem, setMem] = useState(path);
  const within = path.every((p, i) => mem[i] === p);
  if (!within) setMem(path);
  const at = resolve(path, docks, d), held = resolve(within ? mem : path, docks, d);
  const depth = d ? at.depth : 0;

  const colorOf = useMemo(() => {
    const ids = d?.skus.map((s) => s.id) ?? [];
    return (id: string) => `#${new Color(t.accent).offsetHSL((Math.max(0, ids.indexOf(id)) / Math.max(1, ids.length)) * 0.6 - 0.1, -0.05, t.dark ? -0.04 : 0).getHexString()}`;
  }, [d, t]);

  // The region's pallets stand in one row. Keep the whole row in sight, with room for the labels at either end, however narrow the free area is.
  const rowOf = (at.region ? at : held).skus.length;
  // Levels you are in are named after what you picked; the ones below keep their generic word.
  const nth = (word: string, k: number | null) => (k === null ? null : `${word} ${k + 1}`);
  const named = [null, at.region?.name, at.sku?.name, nth("Case", at.caseN), nth("Outer", at.outerN), nth("Pack", at.packN), nth("Cigarette", at.cigN)];
  const levels: Level[] = (d ? CRUMBS : CRUMBS.slice(0, 1)).map((crumb, i) => ({ crumb: named[i] ?? crumb, hint: HINTS[i]!, shot: i === 1 && rowOf ? { ...SHOTS[i]!, box: [[-rowWidth(rowOf) / 2, 0, -0.5], [rowWidth(rowOf) / 2, 1.5, 0.5]] as const } : SHOTS[i]! }));

  const r = at.region?.id ? docks.find((x) => x.id === at.region!.id)?.row ?? null : null, s = at.sku;
  const shipped = d ? d.markets.reduce((a, m) => a + m.actual, 0) : 0, demand = d ? d.markets.reduce((a, m) => a + m.plan, 0) : 0;
  const pva = (x: { plan: number; actual: number; attainmentPct: number }): Card[] => [{ label: "Shipped", value: msticks(x.actual) }, { label: "Demand", value: msticks(x.plan) }, { label: "Attainment", value: pct(x.attainmentPct) }];
  const n = (k: number | null) => (k ?? 0) + 1;
  let title: string = "Markets", subtitle: string | undefined, eyebrow = "Markets", cards: Card[] = [], status: { status: SkuRow["status"]; label: string } | undefined;
  if (!allowed) subtitle = "Your role does not include shipment figures.";
  else if (error) subtitle = error.message;
  else if (!d) subtitle = "Loading shipments…";
  else if (depth === 0) { eyebrow = `Markets · ${month(d.marketMonth)}`; subtitle = "Sticks shipped against demand, by region"; cards = [{ label: "Shipped", value: msticks(shipped) }, { label: "Demand", value: msticks(demand) }, { label: "Attainment", value: pct(demand ? (shipped / demand) * 100 : 0) }, { label: "Regions", value: String(d.markets.length) }]; }
  else {
    const rg = at.region!;
    eyebrow = depth === 1 ? `Markets · ${month(d.marketMonth)}` : `${rg.name} · ${s!.name}`;
    if (depth === 1) { title = rg.name; if (r) { status = { status: r.status, label: r.statusLabel }; cards = [...pva(r), { label: "SKUs", value: String(at.skus.length) }]; } subtitle = "One pallet per SKU, scaled to the region's biggest demand"; }
    else if (depth === 2) { title = s!.name; status = { status: s!.status, label: s!.statusLabel }; cards = [...pva(s!), { label: "Pallets shipped", value: `≈ ${int((s!.actual * 1e6) / STICKS.pallet)}` }, { label: "On this pallet", value: `${at.cases} cases` }]; subtitle = `${int(PER.cases)} cases make a full pallet of ${int(STICKS.pallet)} sticks`; }
    else if (depth === 3) { title = `Case ${n(at.caseN)}`; cards = [{ label: "Case", value: `${n(at.caseN)} of ${at.cases}` }, { label: "Outers", value: String(PER.outers) }, { label: "Packs", value: int(PER.outers * PER.packs) }, { label: "Sticks", value: int(STICKS.case) }]; subtitle = s!.name; }
    else if (depth === 4) { title = `Outer ${n(at.outerN)}`; cards = [{ label: "Outer", value: `${n(at.outerN)} of ${PER.outers}` }, { label: "Packs", value: String(PER.packs) }, { label: "Sticks", value: int(STICKS.outer) }]; subtitle = `${s!.name} · case ${n(at.caseN)}`; }
    else if (depth === 5) { title = `Pack ${n(at.packN)}`; cards = [{ label: "SKU", value: s!.name }, { label: "Blend", value: s!.blend.name }, { label: "Sticks", value: String(PER.sticks) }, { label: "Rows", value: "7 · 6 · 7" }]; subtitle = `Case ${n(at.caseN)} · outer ${n(at.outerN)}`; }
    else { title = "One cigarette"; cards = [{ label: "SKU", value: s!.name }, { label: "Blend", value: s!.blend.name }, { label: "Stick", value: `${n(at.cigN)} of ${PER.sticks}` }, { label: "Parts", value: "4" }]; subtitle = `Case ${n(at.caseN)} · outer ${n(at.outerN)} · pack ${n(at.packN)}`; }
  }

  return <ExplorerShell eyebrow={eyebrow} title={title} subtitle={subtitle} status={status} cards={cards} pad={pad} levels={levels} depth={depth} onDepth={(k) => go(path.slice(0, k))} floor={8}
    locked={allowed ? undefined : { role, permission: "shipments", what: "shipment figures" }}>
    <Stage docks={docks} at={{ ...at, depth }} held={held} go={allowed ? go : () => {}} colorOf={colorOf} />
  </ExplorerShell>;
}
