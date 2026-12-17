"use client";
/**
 * Factory A, level by level: the three lines → one line's machines in flow order → a machine with the line's
 * recent batches → a batch case of packs → one pack of 20. The picked thing flies to the podium and the level it
 * came from sinks below the floor; stepping back plays the same flights in reverse.
 */
import { useFrame } from "@react-three/fiber";
import { createRef, useMemo, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import type { FactoryView, LineView, RcaView, Status } from "@/lib/contracts";
import { dec1, dec2, day, int, kg, msticks, pct } from "@/lib/format";
import { useTokens } from "@/lib/tokens";
import { mix, type Item } from "@/scenes/shared/kit";
import { Label } from "@/scenes/shared/label";
import { Pick, spot, statusColor, useDamped, useFly, type V3 } from "../kit";
import { ProcessView, STOCK_OR_PROCESS } from "../process-view";
import { lineStations } from "../stations";
import { ExplorerShell, type Card, type Level } from "../shell";
import type { ExploreProps } from "../types";
import { BatchCase, CASE, GrowBar, LINE_D, LINE_W, LineBed, MACHINE_BOX, MachineModel, machineX, Pack, PACK_SLOTS, Ring, STACK_SCALE, StackBodies, stack, tone, type Machine } from "./models";

type Batch = FactoryView["batches"][number];

/* ── Where things go ─────────────────────────────────────── */
const LINE_GAP = 3.2, LINE_SCALE = 0.85;
const LINE_PODIUM = spot([0, 0, 0], [0, 0, 0], 1.5), LINE_PARK = spot([0, -4, 0], [0, 0, 0], 1.5);
const MACHINE_PODIUM = spot([0, 0, -0.7], [0, 0, 0], 1.9), MACHINE_PARK = spot([0, -4, -0.7], [0, 0, 0], 1.9);
const BATCH_PODIUM = spot([0, 0.75, 1], [0.35, 0, 0], 0.6), BATCH_PARK = spot([0, -3.5, 1], [0.35, 0, 0], 0.6);
const PACK_PODIUM = spot([0, 1.5, 2.2], [0.08, -0.25, 0], 1.6);
const SHOTS: Level["shot"][] = [
  { pos: [0, 6.4, 13.5], target: [0, 0.4, 0] },
  { pos: [0, 3.3, 6.8], target: [0, 0.8, 0] },
  { pos: [0, 4.4, 7.4], target: [0, 0.7, 0.4] },
  { pos: [0, 3.4, 5.8], target: [0, 0.8, 1] },
  { pos: [0.4, 2.4, 6.4], target: [0, 1.55, 2.2] },
];
const SHELF = 8;
/** Waste bars: scene units per percentage point. */
const WASTE_H = 0.45, BATCH_WASTE_H = 0.2;
const packOf = (id: string | undefined) => { const n = Number(id?.match(/^pack-(\d+)$/)?.[1]); return n >= 1 && n <= PACK_SLOTS.length ? n - 1 : null; };
const batchStatus = (b: Batch, limit: number): { status: Status; label: string } => b.anomaly ? { status: "bad", label: "Unusual waste" } : b.wastePct > limit ? { status: "warn", label: "Over limit" } : { status: "good", label: "Within limit" };
const STOPS_LABEL: Record<Status, string> = { bad: "Many stops", warn: "Some stops", good: "Few stops", neutral: "No data" };
const stopHeight = (m: Machine, max: number) => 0.12 + (0.9 * m.stopMinutes) / max;

/** Taller stacks used more leaf: two to four cartons, and the top one is the batch you can pick. */
const cartonsOf = (b: Batch, shelf: Batch[]) => 1 + Math.round((b.leafKg / Math.max(1, ...shelf.map((x) => x.leafKg))) * 3);

/** Remembers the last value that was set, so a flown-out item can fly home after its level is left. */
function useLast<T>(v: T | null): T | null {
  const [last, setLast] = useState<T | null>(v);
  if (v !== null && v !== last) setLast(v);
  return v ?? last;
}
/** Keeps a freshly mounted flyer hidden for its first two frames, until useFly has moved it to its slot, so it never flashes at the origin. */
function useReveal(ref: RefObject<Group | null>) {
  const frames = useRef(0);
  useFrame(() => { if (frames.current > 2 || !ref.current) return; frames.current++; ref.current.visible = frames.current > 2; });
}

/* ── Level 0 and 1: a line ───────────────────────────────── */
function LineRig({ line, i, n, self, floor, depth, chosen, hidden, maxStop, onPick, onMachine }: {
  line: LineView; i: number; n: number; self: RefObject<Group | null>; floor: RefObject<Group | null>; depth: number; chosen: boolean;
  /** Machine that has flown out to the podium. */ hidden: string | null; maxStop: number; onPick: () => void; onMachine: (m: Machine) => void;
}) {
  const t = useTokens(), x = (i - (n - 1) / 2) * LINE_GAP, over = line.wastePct > line.wasteLimitPct;
  const park = useMemo(() => spot([x * LINE_SCALE, -4, 0], [0, 0, 0], LINE_SCALE), [x]);
  useFly(self, { parent: floor, slot: [x, 0, 0], slotScale: LINE_SCALE, focused: chosen && depth >= 1, podium: LINE_PODIUM, parked: depth >= 1 && (!chosen || depth >= 2), park: chosen ? LINE_PARK : park, spawn: line.id });
  const open = chosen && depth === 1;
  return <group ref={self}>
    <group position-y={0.55}><Pick hit size={[LINE_W, 1.1, LINE_D]} disabled={depth > 0} onPick={onPick}><group position-y={-0.55}>
      <LineBed status={line.status} running={depth <= 1} />
      {line.machines.map((m, j) => { const mx = machineX(j, line.machines.length), box = MACHINE_BOX(m); return <group key={m.name} position={[mx, 0, -0.08]} visible={m.name !== hidden}>
        <group position-y={box[1] / 2}><Pick hit size={box} disabled={!open} onPick={() => onMachine(m)}><group position-y={-box[1] / 2}><MachineModel m={m} /></group></Pick></group>
        {/* Stop minutes grow up beside each machine once the line is open. */}
        <GrowBar at={[box[0] / 2 + 0.06, 0, -0.2]} width={0.1} height={stopHeight(m, maxStop)} color={statusColor(t, m.status)} shown={open} />
        {open && <Label position={[0, box[1] + 0.3, 0]} priority={2} onPick={() => onMachine(m)}><p className="font-semibold">{m.name}</p>{m.status !== "good" && <p className="text-ink-2">{int(m.stopMinutes)} min stopped</p>}</Label>}
      </group>; })}
    </group></Pick></group>
    {/* The line's own figures stand behind it: waste against its limit, and share of plan made. */}
    <GrowBar at={[-1.2, 0, -0.6]} width={0.2} height={line.wastePct * WASTE_H} limit={line.wasteLimitPct * WASTE_H} color={statusColor(t, over ? "bad" : "good")} />
    <Ring at={[1.2, 0.7, -0.6]} value={line.attainmentPct} status={line.attainmentPct < 95 ? "warn" : "good"} />
    {depth === 0 && <Label position={[0, 1.6, 0]} priority={3} onPick={onPick}><p className="font-semibold">{line.name}</p>{over && <p className="text-bad">Waste {pct(line.wastePct, 2)}</p>}</Label>}
    {open && <>
      {over && <Label position={[-1.2, line.wastePct * WASTE_H + 0.25, -0.6]} priority={1}><p className="font-medium text-bad">Waste {pct(line.wastePct, 2)}</p></Label>}
      {line.attainmentPct < 95 && <Label position={[1.2, 1.15, -0.6]} priority={1}><p className="font-medium text-warn">{pct(line.attainmentPct, 0)} of plan</p></Label>}
    </>}
  </group>;
}

/* ── Level 2: the machine ────────────────────────────────── */
function MachineRig({ m, parent, slot, depth, focused, spawn, maxStop }: { m: Machine; parent: RefObject<Group | null>; slot: V3; depth: number; focused: boolean; spawn: string; maxStop: number }) {
  const t = useTokens(), self = useRef<Group>(null), here = focused && depth === 2, box = MACHINE_BOX(m);
  useFly(self, { parent, slot, focused: focused && depth >= 2, podium: MACHINE_PODIUM, parked: focused && depth >= 3, park: MACHINE_PARK, spawn });
  useReveal(self);
  return <group ref={self}>
    <MachineModel m={m} />
    <GrowBar at={[box[0] / 2 + 0.06, 0, -0.2]} width={0.1} height={stopHeight(m, maxStop)} color={statusColor(t, m.status)} shown={here} />
    {here && <Label position={[box[0] / 2 + 0.06, stopHeight(m, maxStop) + 0.2, -0.2]} priority={3}><p className="font-semibold">{int(m.stopMinutes)} min stopped</p></Label>}
  </group>;
}

/** The line's recent batches as carton stacks: height is leaf used, colour and the thin bar are waste against the limit. */
function Shelf({ self, batches, limit, depth, hidden, onPick }: { self: RefObject<Group | null>; batches: Batch[]; limit: number; depth: number; hidden: string | null; onPick: (b: Batch) => void }) {
  const t = useTokens(), y = useDamped(depth === 2 ? 0 : -3, 0.01), shown = depth === 2;
  useFrame(() => { if (self.current) self.current.position.y = y.current; });
  const rows = batches.map((b, i) => { const cartons = cartonsOf(b, batches); return { b, cartons, ...stack(i, batches.length, cartons), color: statusColor(t, batchStatus(b, limit).status) }; });
  const bodies: Item[] = rows.flatMap((r) => Array.from({ length: r.cartons - 1 }, (_, k) => ({ pos: [r.x, (k + 0.5) * CASE[1] * STACK_SCALE, r.top[2]] as V3, color: tone(mix(r.color, t.surface, 0.35)) })));
  const size: V3 = [CASE[0] * STACK_SCALE, CASE[1] * STACK_SCALE, CASE[2] * STACK_SCALE];
  return <group ref={self} position-y={-3}>
    <StackBodies items={bodies} />
    {rows.map((r) => <group key={r.b.id}>
      <GrowBar at={[r.x + size[0] / 2 + 0.05, 0, r.top[2]]} width={0.045} height={r.b.wastePct * BATCH_WASTE_H} limit={limit * BATCH_WASTE_H} color={r.color} shown={shown} />
      {/* The whole stack is the target, not just its top carton. */}
      <group position={[r.x, (r.cartons * size[1]) / 2, r.top[2]]}><Pick hit size={[size[0], r.cartons * size[1], size[2]]} disabled={!shown} onPick={() => onPick(r.b)}>{null}</Pick></group>
      <group position={[...r.top]}>
        <group visible={r.b.id !== hidden}>
          <mesh castShadow raycast={() => null}><boxGeometry args={[size[0], size[1] * 0.96, size[2]]} /><meshStandardMaterial color={r.color} roughness={0.85} /></mesh>
          <mesh position={[0, size[1] / 2 + 0.001, 0]} rotation-x={-Math.PI / 2} raycast={() => null}><planeGeometry args={[0.05, size[2]]} /><meshStandardMaterial color={mix(r.color, "#ffffff", 0.45)} roughness={0.4} /></mesh>
        </group>
        {r.b.anomaly && <group position={[-size[0] / 2 + 0.04, size[1] / 2, 0]}>
          <mesh position-y={0.18} raycast={() => null}><cylinderGeometry args={[0.008, 0.008, 0.36, 6]} /><meshStandardMaterial color={t.ink} /></mesh>
          <mesh position={[0.07, 0.3, 0]} raycast={() => null}><boxGeometry args={[0.13, 0.09, 0.008]} /><meshBasicMaterial color={t["bad-mark"]} toneMapped={false} /></mesh>
        </group>}
        {shown && <Label position={[0, size[1] / 2 + 0.45, 0]} priority={r.b.anomaly ? 2 : 0} onPick={() => onPick(r.b)}><p className="font-medium">{day(r.b.day)}{r.b.anomaly && <span className="text-bad"> · unusual</span>}</p>{r.b.anomaly && <p className="text-ink-2">{pct(r.b.wastePct, 2)} waste</p>}</Label>}
      </group>
    </group>)}
  </group>;
}

/* ── Level 3 and 4: the batch case and a pack ────────────── */
function BatchRig({ self, b, limit, parent, slot, depth, focused, pack, onPack }: {
  self: RefObject<Group | null>; b: Batch; limit: number; parent: RefObject<Group | null>; slot: V3; depth: number; focused: boolean; pack: number | null; onPack: (i: number) => void;
}) {
  const t = useTokens(), s = batchStatus(b, limit);
  useFly(self, { parent, slot, slotScale: STACK_SCALE, focused: focused && depth >= 3, podium: BATCH_PODIUM, parked: focused && depth >= 4, park: BATCH_PARK, spawn: b.id });
  useReveal(self);
  return <group ref={self}>
    <BatchCase self={self} open={focused && depth === 3} podium={BATCH_PODIUM} tint={statusColor(t, s.status)} print={{ id: b.id, blend: b.blend, day: day(b.day), waste: pct(b.wastePct, 2), flag: b.anomaly ? "UNUSUAL" : null }}
      hidden={pack} pickable={focused && depth === 3} onPick={onPack} />
  </group>;
}
function PackRig({ parent, i, depth, focused, spawn, blend }: { parent: RefObject<Group | null>; i: number; depth: number; focused: boolean; spawn: string; blend: string }) {
  const self = useRef<Group>(null);
  useFly(self, { parent, slot: PACK_SLOTS[i]!, focused: focused && depth >= 4, podium: PACK_PODIUM, spawn });
  useReveal(self);
  return <group ref={self}><Pack self={self} open={focused && depth >= 4} podium={PACK_PODIUM} blend={blend} /></group>;
}

/** Root-cause split for a line over its waste limit. Same colours as the side panel. */
function Causes({ r }: { r: RcaView }) {
  const fill = { lot: "var(--leaf)", restarts: "var(--series-1)", other: "var(--line-strong)" } as const;
  return <div className="glass max-w-sm rounded-xl p-3 text-sm">
    <p className="font-medium">Why {r.line.name} is over its limit</p>
    <p className="text-xs text-ink-2">{kg(r.excessKg)} of leaf above the limit, {dec2(r.excessPoints)} points</p>
    <div aria-hidden className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full">{r.causes.map((c) => <div key={c.id} style={{ flexGrow: c.sharePct, background: fill[c.id] }} />)}</div>
    <ul className="mt-2 grid gap-1">{r.causes.map((c) => <li key={c.id} className="flex items-center gap-2"><span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: fill[c.id] }} /><span className="flex-1">{c.label}</span><span className="tabular-nums">{pct(c.sharePct, 0)}</span></li>)}</ul>
  </div>;
}

export default function FactoryExplorer({ path, go, role, data, pad }: ExploreProps) {
  const allowed = can(role, "factory");
  const query = useApi<FactoryView>(allowed ? "/api/factory?days=30" : null), f = query.data;
  const lines = useMemo(() => f?.lines ?? [], [f]);

  // The valid part of the path decides the depth, so a stale or mistyped URL lands on the deepest level that exists.
  const line = lines.find((l) => l.id === path[0]) ?? null;
  const machine = line?.machines.find((m) => m.name === path[1]) ?? null;
  const lastLineId = useLast(line?.id ?? null), home = line ?? lines.find((l) => l.id === lastLineId) ?? null;
  const shelf = ((): Batch[] => {
    if (!f || !home) return [];
    const mine = f.batches.filter((b) => b.lineId === home.id), recent = mine.slice(0, SHELF), asked = mine.find((b) => b.id === path[2]);
    // A batch picked in the panel may be older than the shelf shows: it takes the oldest place.
    const list = asked && !recent.includes(asked) ? [asked, ...recent.slice(0, SHELF - 1)] : recent;
    return [...list].sort((a, b) => a.day.localeCompare(b.day));
  })();
  const batch = machine ? shelf.find((b) => b.id === path[2]) ?? null : null;
  const pack = batch ? packOf(path[3]) : null;
  const depth = !line ? 0 : !machine ? 1 : !batch ? 2 : pack === null ? 3 : 4;

  const lastMachine = useLast(line && machine ? `${line.id}|${machine.name}` : null);
  const rigMachine = home && lastMachine?.startsWith(`${home.id}|`) ? home.machines.find((m) => m.name === lastMachine.slice(home.id.length + 1)) ?? null : null;
  const lastBatch = useLast(batch?.id ?? null), rigBatch = shelf.find((b) => b.id === lastBatch) ?? null;
  const lastPack = useLast(batch && pack !== null ? `${batch.id}|${pack}` : null);
  const rigPack = rigBatch && lastPack?.startsWith(`${rigBatch.id}|`) ? Number(lastPack.slice(rigBatch.id.length + 1)) : null;

  const [lineRefs] = useState(() => Array.from({ length: 8 }, () => createRef<Group>()));
  const floor = useRef<Group>(null), shelfRef = useRef<Group>(null), batchRef = useRef<Group>(null);
  const rca = useApi<RcaView>(allowed && line ? `/api/factory/rca?line=${line.id}&days=30` : null).data;
  const maxStop = Math.max(1, ...lines.flatMap((l) => l.machines.map((m) => m.stopMinutes)));
  const onDepth = (d: number) => go(path.slice(0, d));
  // The shell frames every shot for the side panel, so the shots here are plain.
  const shot = (i: number): Level["shot"] => SHOTS[i]!;

  const levels: Level[] = [
    { crumb: "Factory", hint: "Click a line to open it", shot: shot(0) },
    { crumb: line?.name ?? "Line", hint: "Click a machine to see its stops and the line's batches", shot: shot(1) },
    { crumb: machine?.name ?? "Machine", hint: "Click a batch to open its case", shot: shot(2) },
    { crumb: batch?.id ?? "Batch", hint: "Click a pack to open it. The lots it used are in the side panel", shot: shot(3) },
    { crumb: pack !== null ? `Pack ${pack + 1}` : "Pack", hint: "Twenty sticks, packed seven, six, seven", shot: shot(4) },
  ];

  const [mode, setMode] = useState("stock");
  // The process view follows the line in the path. A machine or batch picked in the side panel is only drawn on the lines, so go there.
  const key = path.join("/"), [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); if (path.length > 1) setMode("stock"); }
  const modes = STOCK_OR_PROCESS(mode, setMode, "Lines");
  if (allowed && mode === "process") {
    const worst = [...lines].sort((a, b) => (b.wastePct - b.wasteLimitPct) - (a.wastePct - a.wasteLimitPct))[0];
    const l = line ?? worst;
    const openOf = (id: string) => { const m = l?.machines.find((x) => x.kind === id); return l && m ? { label: `Open ${m.name} and its batches`, onOpen: () => { setMode("stock"); go([l.id, m.name]); } } : null; };
    const pick = <div role="radiogroup" aria-label="Line" className="glass inline-flex gap-0.5 rounded-full p-0.5 text-xs">{lines.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === l?.id} onClick={() => go([x.id])}
      className={x.id === l?.id ? "min-h-8 rounded-full bg-accent px-3 font-medium text-accent-ink" : "min-h-8 rounded-full px-3 font-medium text-ink-2 hover:text-ink"}>{x.name}</button>)}</div>;
    return <ProcessView key={l?.id} eyebrow={`${f?.factory ?? "Factory A"} · Process`} title={l ? `Inside ${l.name}` : "Inside the factory"} modes={modes} pad={pad} aside={pick} openOf={openOf}
      stations={l && f ? lineStations(l, f.days) : null}
      totals={l ? [{ label: "Waste", value: `${pct(l.wastePct, 2)} of ${pct(l.wasteLimitPct, 1)}` }, { label: "Made", value: `${pct(l.attainmentPct)} of plan` }, { label: "Stopped", value: `${int(l.stopMinutes)} min` }] : []} />;
  }

  let title: string = f?.factory ?? "Factory A", subtitle: string | undefined, status: { status: Status; label: string } | undefined, cards: Card[] = [], aside = null;
  if (!allowed) {
    subtitle = "Line figures need factory access. These are the site figures.";
    cards = data.sites.filter((s) => s.kind === "factory" && !s.summaryOnly).flatMap((s) => s.stats).map((s) => ({ label: s.label, value: s.value }));
  } else if (!f) subtitle = query.error ? query.error.message : "Loading the lines";
  else if (depth === 0) {
    const leaf = lines.reduce((v, l) => v + l.leafKg, 0), waste = lines.reduce((v, l) => v + l.wasteKg, 0), made = lines.reduce((v, l) => v + l.actualMsticks, 0), plan = lines.reduce((v, l) => v + l.plannedMsticks, 0), over = lines.filter((l) => l.wastePct > l.wasteLimitPct);
    subtitle = `${int(lines.length)} lines, ${day(f.from)} to ${day(f.to)}`;
    status = over.length ? { status: "bad", label: `${int(over.length)} over waste limit` } : { status: "good", label: "Within waste limits" };
    cards = [{ label: "Sticks made", value: `${msticks(made)} of ${msticks(plan)}` }, { label: "Leaf used", value: kg(leaf) }, { label: "Leaf wasted", value: pct(leaf ? (waste / leaf) * 100 : 0, 2) }];
  } else if (depth === 1 && line) {
    title = line.name; subtitle = `Blends ${line.blends.map((b) => b.name).join(", ")}`; status = { status: line.status, label: line.statusLabel };
    cards = [{ label: "Waste", value: `${pct(line.wastePct, 2)} of ${pct(line.wasteLimitPct, 1)}` }, { label: "Made", value: `${pct(line.attainmentPct)} of plan` }, { label: "Leaf used", value: kg(line.leafKg) }, { label: "Stopped", value: `${int(line.stopMinutes)} min` }];
    if (rca && rca.line.id === line.id && rca.overLimit) aside = <Causes r={rca} />;
  } else if (depth === 2 && line && machine) {
    title = machine.name; subtitle = `${machine.kind === "maker" ? "Maker" : "Packer"} on ${line.name}. Below: its last ${int(shelf.length)} batches`; status = { status: machine.status, label: STOPS_LABEL[machine.status] };
    cards = [{ label: "Kind", value: machine.kind === "maker" ? "Maker" : "Packer" }, { label: "Stopped", value: `${int(machine.stopMinutes)} min` }, { label: "Top reason", value: machine.topReason ?? "None" }, { label: "Unusual batches", value: int(shelf.filter((b) => b.anomaly).length) }];
  } else if (batch && line) {
    const s = batchStatus(batch, line.wasteLimitPct);
    if (depth === 3) {
      title = batch.id; subtitle = `${batch.blend}, blended ${day(batch.day)} on ${line.name}`; status = s;
      cards = [{ label: "Blend", value: batch.blend }, { label: "Day", value: day(batch.day) }, { label: "Leaf", value: kg(batch.leafKg) }, { label: "Wasted", value: `${kg(batch.wasteKg)}, ${pct(batch.wastePct, 2)}` }, { label: "Lots used", value: batch.lots.join(", ") || "None recorded" }];
    } else {
      // Sticks made by this batch come from the daily row for the same line and day.
      const made = f.daily.find((d) => d.day === batch.day && d.lineId === batch.lineId)?.msticks ?? 0, perStick = made > 0 ? batch.leafKg / (made * 1000) : null;
      title = `Pack ${pack! + 1}`; subtitle = `From ${batch.id}, ${batch.blend}`; status = s;
      cards = [{ label: "Sticks", value: "20" }, ...(perStick ? [{ label: "Leaf a stick", value: `${dec2(perStick)} g` }, { label: "Leaf a pack", value: `${dec1(perStick * 20)} g` }] : []), { label: "Batch waste", value: pct(batch.wastePct, 2) }, { label: "Lots", value: batch.lots.join(", ") || "None recorded" }];
    }
  }

  const homeIndex = home ? lines.indexOf(home) : -1, homeRef = homeIndex >= 0 ? lineRefs[homeIndex]! : null;
  const mIndex = home && rigMachine ? home.machines.indexOf(rigMachine) : -1;
  return <ExplorerShell eyebrow={`${f?.factory ?? "Factory A"} · Manufacturing`} levels={levels} depth={depth} onDepth={onDepth} title={title} subtitle={subtitle} status={status} cards={cards} aside={aside} pad={pad} modes={allowed ? modes : undefined} locked={allowed ? undefined : { role, permission: "factory", what: "line and batch figures" }}>
    <group ref={floor} />
    {allowed ? lines.slice(0, lineRefs.length).map((l, i) => <LineRig key={l.id} line={l} i={i} n={lines.length} self={lineRefs[i]!} floor={floor} depth={depth} chosen={l.id === line?.id}
      hidden={l === home && rigMachine ? rigMachine.name : null} maxStop={maxStop} onPick={() => go([l.id])} onMachine={(m) => go([l.id, m.name])} />)
      : <group scale={1.2}><LineBed status="neutral" /></group>}
    {home && homeRef && rigMachine && mIndex >= 0 && <MachineRig key={`${home.id}|${rigMachine.name}`} m={rigMachine} parent={homeRef} slot={[machineX(mIndex, home.machines.length), 0, -0.08]} depth={depth} focused={!!machine && machine.name === rigMachine.name && line === home} spawn={`${home.id}|${rigMachine.name}`} maxStop={maxStop} />}
    {home && <Shelf self={shelfRef} batches={shelf} limit={home.wasteLimitPct} depth={depth} hidden={rigBatch?.id ?? null} onPick={(b) => machine && go([home.id, machine.name, b.id])} />}
    {home && rigBatch && <BatchRig key={rigBatch.id} self={batchRef} b={rigBatch} limit={home.wasteLimitPct} parent={shelfRef} slot={stack(shelf.indexOf(rigBatch), shelf.length, cartonsOf(rigBatch, shelf)).top}
      depth={depth} focused={batch?.id === rigBatch.id} pack={rigPack} onPack={(i) => machine && go([home.id, machine.name, rigBatch.id, `pack-${i + 1}`])} />}
    {rigBatch && rigPack !== null && <PackRig key={`${rigBatch.id}|${rigPack}`} parent={batchRef} i={rigPack} depth={depth} focused={pack === rigPack && batch?.id === rigBatch.id} spawn={`${rigBatch.id}|${rigPack}`} blend={rigBatch.blend} />}
  </ExplorerShell>;
}
