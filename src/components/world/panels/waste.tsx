"use client";
import { StatusPill } from "@/components/ui";
import { can } from "@/lib/access";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { FactoryView, LineView, LotAgeing, RcaCause, RcaView } from "@/lib/contracts";
import { day, dec1, dec2, int, kg, pct } from "@/lib/format";
import { pathOf, withPath } from "@/lib/places";
import { aisleOf } from "@/scenes/explore/warehouse/aisles";
import type { PanelProps } from "../panel";
import { Body, Dot, Lead, Meter, More, Section, TraceButton } from "./bits";

const FILL: Record<RcaCause["id"], string> = { lot: "var(--leaf)", restarts: "var(--series-1)", other: "var(--line-strong)" };

function Cause({ line, role, go }: { line: string; role: PanelProps["role"]; go: PanelProps["go"] }) {
  const query = useApi<RcaView>(`/api/factory/rca?line=${line}&days=30`);
  // While another line loads, the previous answer would be wrong here.
  return <Body query={query.data && query.data.line.id !== line ? { ...query, data: undefined } : query}>{(r) => !r.overLimit ? <p className="text-sm">{r.line.name} is within its waste limit: {pct(r.wastePct, 2)} against {pct(r.limitPct, 2)}.</p> : <>
    <Lead sub={`${kg(r.excessKg)} of leaf above the limit in 30 days.`}>{r.causes[0]!.label} explains {pct(r.causes[0]!.sharePct, 0)} of the extra waste on {r.line.name}</Lead>
    <div><div aria-hidden className="flex h-11 gap-0.5 overflow-hidden rounded-xl">{r.causes.map((c) => <div key={c.id} style={{ flexGrow: c.sharePct, background: FILL[c.id] }} />)}</div>
      <ul className="mt-3 grid gap-3">{r.causes.map((c) => <li key={c.id} className="grid grid-cols-[auto_1fr_auto] gap-x-2.5 text-sm"><span aria-hidden className="mt-1 size-3 rounded" style={{ background: FILL[c.id] }} /><span className="font-medium">{c.label}</span><span className="tabular-nums">{pct(c.sharePct, 0)}<span className="text-ink-2">, {dec2(c.points)} pts</span></span><span className="col-start-2 col-end-4 text-ink-2">{c.evidence}</span></li>)}</ul></div>
    {r.lot && <div className="rounded-xl bg-surface-2 p-3 text-sm"><p>{r.lot.id} tested at <span className="font-semibold">{pct(r.lot.moisturePct)}</span> moisture. Its range is {int(r.lot.moistureRange[0])} to {int(r.lot.moistureRange[1])}%. It came from {int(r.lot.farmerCount)} farmers in {r.lot.clusterNames.join(" and ")}.</p>
      {can(role, "genealogy") && <div className="mt-3"><TraceButton onClick={() => go({ at: "valley", trace: r.lot!.id })}>Trace {r.lot.id} to its farms</TraceButton></div>}</div>}
    <Section title="What to do"><ol className="grid list-decimal gap-1.5 pl-5 text-sm">{r.actions.map((a) => <li key={a}>{a}</li>)}</ol></Section>
    <More label="The full explanation"><p className="text-pretty text-sm">{r.narrative.text}</p><p className="mt-2 text-xs text-ink-3">{r.narrative.by === "ai" ? "Written by AI from these figures." : "AI not connected. Written from the platform's own figures."}{r.daysToRootCause !== null && ` The cause was clear ${int(r.daysToRootCause)} days after waste first went over the limit.`}</p></More>
  </>}</Body>;
}
/** Daily waste on one line against its limit. Each dot is a batch; clicking one opens it in the 3D view. */
function Daily({ f, line, chosen, onBatch }: { f: FactoryView; line: LineView; chosen: string | null; onBatch: (id: string) => void }) {
  const rows = f.daily.filter((d) => d.lineId === line.id), W = 320, H = 132, L = 30, R = 8, T = 10, B = 20;
  if (rows.length < 2) return null;
  const hi = Math.max(line.wasteLimitPct, ...rows.map((r) => r.wastePct)) * 1.1, lo = Math.min(line.wasteLimitPct, ...rows.map((r) => r.wastePct)) * 0.9;
  const x = (i: number) => L + (i / (rows.length - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const batchOf = (d: (typeof rows)[number]) => f.batches.find((b) => b.lineId === d.lineId && b.day === d.day);
  const ticks = [lo, (lo + hi) / 2, hi];
  return <Section title={`Waste each day on ${line.name}`}>
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Daily waste on ${line.name} from ${day(rows[0]!.day)} to ${day(rows.at(-1)!.day)}, against a limit of ${pct(line.wasteLimitPct, 1)}`}>
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} /><text x={L - 4} y={y(v) + 3} textAnchor="end" fontSize={9} fill="var(--ink-3)">{dec1(v)}%</text></g>)}
      <line x1={L} x2={W - R} y1={y(line.wasteLimitPct)} y2={y(line.wasteLimitPct)} stroke="var(--ink)" strokeWidth={1.25} strokeDasharray="4 3" />
      <text x={W - R} y={y(line.wasteLimitPct) - 4} textAnchor="end" fontSize={9} fill="var(--ink-2)">Limit {pct(line.wasteLimitPct, 1)}</text>
      <polyline points={rows.map((r, i) => `${x(i)},${y(r.wastePct)}`).join(" ")} fill="none" stroke="var(--series-1)" strokeWidth={1.75} strokeLinejoin="round" />
      {rows.map((r, i) => { const b = batchOf(r), over = r.wastePct > r.limitPct, on = !!b && b.id === chosen; return <circle key={r.day} cx={x(i)} cy={y(r.wastePct)} r={on ? 4.5 : b?.anomaly ? 3.5 : 2.25}
        fill={b?.anomaly || over ? "var(--bad-mark)" : "var(--series-1)"} stroke={on ? "var(--ink)" : "var(--surface)"} strokeWidth={on ? 1.5 : 0.75} className={b ? "cursor-pointer" : undefined} onClick={b ? () => onBatch(b.id) : undefined}>
        <title>{`${day(r.day)}: ${pct(r.wastePct, 2)}${b ? `, ${b.id}` : ""}`}</title></circle>; })}
      <text x={L} y={H - 4} fontSize={9} fill="var(--ink-3)">{day(rows[0]!.day)}</text><text x={W - R} y={H - 4} textAnchor="end" fontSize={9} fill="var(--ink-3)">{day(rows.at(-1)!.day)}</text>
    </svg>
    <p className="text-xs text-ink-2">Red dots are over the limit; larger ones are unusual batches. Click one to open it.</p>
  </Section>;
}
/** Minutes each machine stood still, in flow order. Picking one drills the 3D view to it. */
function Stops({ line, chosen, onMachine }: { line: LineView; chosen: string | null; onMachine: (name: string) => void }) {
  const max = Math.max(1, ...line.machines.map((m) => m.stopMinutes));
  return <Section title={`Machine stops on ${line.name}`}><ul className="grid gap-1">{line.machines.map((m) => <li key={m.name}><button type="button" aria-pressed={m.name === chosen} onClick={() => onMachine(m.name)} className={cn("w-full rounded-lg border border-transparent p-2 text-left hover:bg-surface-2", m.name === chosen && "border-line bg-surface")}>
    <span className="mb-1.5 flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2 font-medium"><Dot status={m.status} />{m.name}</span><span className="tabular-nums">{int(m.stopMinutes)} min</span></span>
    <Meter value={m.stopMinutes} max={max} status={m.status} /><span className="mt-1 block text-xs text-ink-2">{m.topReason ? `Mostly ${m.topReason.toLowerCase()}` : "No stops recorded"}</span></button></li>)}</ul></Section>;
}
/** The batch open in the 3D view, and the lots it used. */
function BatchFacts({ b, line, pack, role, go, lots }: { b: FactoryView["batches"][number]; line: LineView; pack: string | null; role: PanelProps["role"]; go: PanelProps["go"]; lots: LotAgeing[] | null }) {
  const over = b.wastePct > line.wasteLimitPct;
  // Straight to the lot on its aisle when the ageing data is here. Otherwise the warehouse moves the old-style link itself.
  const openLot = (id: string) => { const l = lots?.find((x) => x.id === id); go(l ? withPath({ at: "warehouse", view: null, item: null, sub: null, trace: null }, [aisleOf(l), l.id]) : { at: "warehouse", view: null, item: id, sub: null }); };
  return <Section title={pack ? `${pack.replace("pack-", "Pack ")} from ${b.id}` : `Batch ${b.id}`}><div className="rounded-xl bg-surface-2 p-3 text-sm">
    <div className="flex items-center justify-between gap-2"><p className="font-medium">{b.blend}, {day(b.day)}</p><StatusPill status={b.anomaly ? "bad" : over ? "warn" : "good"}>{b.anomaly ? "Unusual waste" : over ? "Over limit" : "Within limit"}</StatusPill></div>
    <dl className="mt-2 grid grid-cols-3 gap-2"><div><dt className="text-xs text-ink-2">Leaf</dt><dd className="tabular-nums">{kg(b.leafKg)}</dd></div><div><dt className="text-xs text-ink-2">Wasted</dt><dd className="tabular-nums">{kg(b.wasteKg)}</dd></div><div><dt className="text-xs text-ink-2">Waste</dt><dd className="tabular-nums">{pct(b.wastePct, 2)}</dd></div></dl>
    <p className="mt-3 text-xs text-ink-2">Lots in this batch{can(role, "ageing") ? ". Open one in the warehouse" : ""}</p>
    <ul className="mt-1 flex flex-wrap gap-1.5">{b.lots.map((l) => <li key={l}>{can(role, "ageing") ? <button type="button" onClick={() => openLot(l)} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:border-accent">{l}</button> : <span className="rounded-full bg-surface px-2.5 py-1 text-xs">{l}</span>}</li>)}</ul>
  </div></Section>;
}
/** Leaf wasted on each line against its limit, then the open line's days, machines and batch, then why. */
export function WastePanel({ role, where, go, data }: PanelProps) {
  const query = useApi<FactoryView>("/api/factory?days=30"), f = query.data;
  const path = pathOf(where), lines = f?.lines ?? [];
  const chosen = lines.find((l) => l.id === path[0]) ?? [...lines].sort((a, b) => b.wastePct - b.wasteLimitPct - (a.wastePct - a.wasteLimitPct))[0];
  const open = !!chosen && chosen.id === path[0];
  const machine = open && chosen ? chosen.machines.find((m) => m.name === path[1]) ?? null : null, batch = machine && chosen ? f?.batches.find((b) => b.id === path[2] && b.lineId === chosen.id) ?? null : null;
  const drill = (p: string[]) => go(withPath(where, p));
  const max = Math.max(0, ...lines.map((l) => Math.max(l.wastePct, l.wasteLimitPct))) * 1.2;
  return <div className="grid gap-5">
    <ul className="grid gap-1.5">{lines.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === path[0]} onClick={() => drill(l.id === path[0] ? [] : [l.id])} className={cn("w-full rounded-xl border border-transparent p-2.5 text-left hover:bg-surface-2", l.id === chosen?.id && "border-line bg-surface")}>
      <span className="mb-2 flex items-center justify-between gap-2 text-sm"><span className="font-medium">{l.name}</span><span className="flex items-center gap-2"><span className="tabular-nums">{pct(l.wastePct, 2)}</span><StatusPill status={l.wastePct > l.wasteLimitPct ? "bad" : "good"}>{l.wastePct > l.wasteLimitPct ? "Over limit" : "Within limit"}</StatusPill></span></span>
      <Meter value={l.wastePct} max={max} ticks={[l.wasteLimitPct]} status={l.wastePct > l.wasteLimitPct ? "bad" : "good"} /></button></li>)}</ul>
    <p className="-mt-3 text-xs text-ink-2">Leaf wasted in 30 days. The tick is the limit for the line. Pick a line to open it.</p>
    {query.error && <p role="alert">{query.error.message}</p>}
    {f && chosen && batch && <BatchFacts b={batch} line={chosen} pack={path[3] ?? null} role={role} go={go} lots={data.lots} />}
    {f && chosen && <Daily f={f} line={chosen} chosen={batch?.id ?? null} onBatch={(id) => drill([chosen.id, machine?.name ?? chosen.machines[0]!.name, id])} />}
    {chosen && <Stops line={chosen} chosen={machine?.name ?? null} onMachine={(name) => drill(name === machine?.name ? [chosen.id] : [chosen.id, name])} />}
    {chosen && <Cause line={chosen.id} role={role} go={go} />}
  </div>;
}
