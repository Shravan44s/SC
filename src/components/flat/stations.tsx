"use client";
import { useMemo, type ReactNode } from "react";
import type { LotAgeing } from "@/lib/contracts";
import { mt, pct } from "@/lib/format";
import type { Stop } from "@/lib/places";
import type { Palette } from "@/scenes/valley/palette";
import type { ValleyData } from "@/scenes/valley/types";
import { Box, FloorText, Hit, Mark, Openings, Roof, Shadow, Slab, Tag, Truck, Tube, WORD, face, iso, line, lit, type P3 } from "./iso";

export interface StationProps { p: Palette; /** World units per screen pixel at this zoom. */ u: number; active: boolean; item: string | null; onItem: (id: string | null) => void; trace: ReadonlySet<string> | null; data: ValleyData }
/** What must stay in view at each stop, around its own origin. */
export const FRAME: Record<Stop, { x: number; y: number; w: number; h: number }> = {
  farms: { x: -185, y: -125, w: 365, h: 235 }, plant: { x: -140, y: -120, w: 290, h: 210 }, warehouse: { x: -160, y: -112, w: 314, h: 210 }, factory: { x: -145, y: -115, w: 305, h: 210 }, markets: { x: -150, y: -125, w: 310, h: 230 },
};
const layer = (on: boolean) => ({ opacity: on ? 1 : 0, transition: "opacity .5s .15s", pointerEvents: on ? undefined : ("none" as const) });
const pick = (s: StationProps, id: string) => () => s.onItem(s.item === id ? null : id);
/** Too small for a second line on every card. */
const tight = (u: number) => u > 0.62;
const outline = (s: StationProps, id: string) => (s.item === id ? "var(--accent)" : s.trace?.has(id) ? s.p.trail : null);

/* ---------- Farms ---------- */
const PLOTS = [["C1", -60, 58], ["C2", -48, -54], ["C3", 66, -30]] as const, HALF = 41;
function crops(cx: number, cy: number) {
  const rows = 8, step = (HALF * 2 - 8) / rows;
  return Array.from({ length: rows }, (_, j) => line([cx - HALF + 7, cy - HALF + 4 + step * (j + 0.5)], [cx + HALF - 5, cy - HALF + 4 + step * (j + 0.5)])).join("");
}
const CROPS = PLOTS.map(([, x, y]) => crops(x, y));
export function Farms(s: StationProps) {
  const { p, u, active, data, trace, item } = s;
  return <g>
    {PLOTS.map(([id, x, y], i) => {
      const site = data.sites.find((k) => k.id === id), bought = site?.stats.find((k) => k.label === "Leaf bought")?.value, ring = outline(s, id);
      const soil = face([x - HALF, y - HALF], [x + HALF, y - HALF], [x + HALF, y + HALF], [x - HALF, y + HALF]);
      return <Hit key={id} live={active} u={u} on={item === id} muted={!!trace && !trace.has(id)} onPick={pick(s, id)} label={`${site?.name ?? `Cluster ${i + 1}`}${bought ? `, ${bought} bought` : ""}${site ? `, ${WORD[site.status]}` : ""}`}>
        <path d={soil} transform="translate(0 4)" fill={lit(p.soil, -0.35)} stroke={lit(p.soil, -0.35)} strokeWidth={5} strokeLinejoin="round" />
        <path d={soil} fill={lit(p.soil, 0.12)} stroke={ring ?? lit(p.soil, 0.12)} strokeWidth={ring ? 4 : 5} strokeLinejoin="round" />
        <g fill="none" strokeLinecap="round"><path d={CROPS[i]} transform="translate(.8 1.6)" stroke={lit(p.soil, -0.35)} strokeWidth={7.2} strokeDasharray=".01 8.2" />
          <path d={CROPS[i]} transform="translate(0 -1.2)" stroke={lit(p.crop, -0.14)} strokeWidth={7.4} strokeDasharray=".01 8.2" /><path d={CROPS[i]} transform="translate(-.6 -2.4)" stroke={p.crop} strokeWidth={5.2} strokeDasharray=".01 8.2" /><path d={CROPS[i]} transform="translate(-1.2 -3.6)" stroke={p.cropLight} strokeWidth={2.8} strokeDasharray=".01 8.2" /></g>
      </Hit>;
    })}
    <Shadow at={[22, 40]} size={[46, 30]} h={26} /><Box at={[22, 40]} size={[46, 30, 22]} c={p.brick} /><Openings on="y" plane={70} from={24} to={66} z={[3, 15]} n={5} w={4} c={p.night ? p.windowGlow : lit(p.brick, -0.5)} /><Openings on="x" plane={68} from={46} to={64} z={[0, 15]} n={1} w={11} c={lit(p.timber, -0.2)} /><Roof at={[22, 40, 22]} size={[46, 30, 13]} c={p.roofRed} wall={p.brick} />
    <Box at={[26, 82]} size={[24, 18, 12]} c={p.timber} /><Roof at={[26, 82, 12]} size={[24, 18, 8]} c={p.roof} wall={p.timber} />
    <Truck at={[74, 72]} p={p} load={p.cured} />
    {active && <g className="fm-in">{PLOTS.map(([id, x, y], i) => {
      const site = data.sites.find((k) => k.id === id), bought = site?.stats.find((k) => k.label === "Leaf bought")?.value, [lx, ly] = iso(x - HALF * 0.3, y - HALF * 0.3);
      return <g key={id} className="fm-hit" onClick={(e) => { e.stopPropagation(); pick(s, id)(); }} opacity={trace && !trace.has(id) ? 0.4 : 1}><Tag x={lx} y={ly - 4} u={u} on={item === id} status={site?.status} title={site?.name.split(",")[0] ?? `Cluster ${i + 1}`} sub={tight(u) ? undefined : [site?.name.split(", ")[1], bought].filter(Boolean).join(", ") || undefined} /></g>;
    })}</g>}
  </g>;
}

/* ---------- Threshing plant ---------- */
const STEPS = ["Moisten", "Thresh", "Split off stems", "Dry and pack"];
export function Plant({ p, u, active, data }: StationProps) {
  const stage = data.stages?.find((x) => x.name === "Threshing"), belt = line([-80, 22, 8], [86, 22, 8]);
  return <g><Slab at={[-92, -48]} size={[186, 104]} c={p.yard} edge={lit(p.yard, -0.25)} />
    <g style={layer(!active)}>
      <Shadow at={[-78, -38]} size={[124, 74]} h={42} />
      <Box at={[-78, -38]} size={[124, 74, 36]} c={p.wall} /><Roof at={[-78, -38, 36]} size={[124, 37, 15]} c={p.roof} wall={p.wall} /><Roof at={[-78, -1, 36]} size={[124, 37, 15]} c={p.roof} wall={p.wall} />
      <Openings on="y" plane={36} from={-72} to={42} z={[20, 28]} n={9} w={8} c={p.night ? p.windowGlow : p.glass} /><Openings on="y" plane={36} from={-60} to={30} z={[0, 14]} n={3} w={14} c={lit(p.steel, -0.2)} />
      <Openings on="x" plane={46} from={-34} to={34} z={[0, 18]} n={2} w={18} c={lit(p.steel, -0.3)} />
      <Tube at={[66, -24]} r={12} h={52} c={p.steel} cap="cone" /><Tube at={[66, 8]} r={12} h={52} c={p.steel} cap="cone" />
      <Box at={[38, -20, 52]} size={[30, 5, 4]} c={p.trim} /><Tube at={[-50, -50]} r={4.5} h={74} c={p.brick} />
      <Truck at={[54, 34]} p={p} load={p.cured} />
    </g>
    {active && <g className="fm-in">
      <Slab at={[-84, -44]} size={[172, 92]} c={lit(p.concrete, 0.28)} round={2} />
      <path fill={lit(p.wall, -0.04)} d={face([-84, -44], [88, -44], [88, -44, 34], [-84, -44, 34])} /><path fill={lit(p.wall, 0.12)} d={face([-84, -44], [-84, 48], [-84, 48, 34], [-84, -44, 34])} /><path fill="none" stroke={p.trim} strokeWidth={1.6} d={line([-84, 48, 34], [-84, -44, 34], [88, -44, 34])} />
      <Openings on="y" plane={-44} from={-78} to={84} z={[16, 27]} n={10} w={10} c={p.night ? p.windowGlow : p.glass} opacity={0.75} />
      <Box at={[-84, 16, 4]} size={[172, 12, 3]} c={p.trim} top={lit(p.trim, 0.15)} /><path className="fm-run" d={belt} stroke={p.cured} strokeWidth={5} strokeDasharray="5 4" fill="none" />
      <Box at={[-74, -26]} size={[34, 26, 9]} c={p.trim} /><Box at={[-72, -22, 9]} size={[30, 18, 17]} c={p.machine} top={lit(p.accent, 0.35)} /><Openings on="y" plane={-4} from={-70} to={-44} z={[13, 21]} n={3} w={5} c={p.glass} />
      <Box at={[-30, -28]} size={[15, 22, 30]} c={p.machine} /><Box at={[-12, -28]} size={[15, 22, 30]} c={p.machine} /><Openings on="y" plane={-6} from={-30} to={3} z={[8, 22]} n={2} w={9} c={lit(p.accent, 0.2)} /><Box at={[-28, -24, 30]} size={[28, 10, 4]} c={p.steel} />
      <Tube at={[24, -22]} r={9} h={34} c={p.steel} cap="cone" /><Tube at={[41, -10]} r={9} h={27} c={p.steel} cap="cone" />
      <Box at={[60, -28]} size={[20, 24, 20]} c={p.machine} top={lit(p.accent, 0.35)} />{([[58, 34, 0], [72, 34, 0], [65, 34, 9]] as P3[]).map((a, i) => <Box key={i} at={a} size={[12, 11, 9]} c={p.timber} />)}
      <ellipse cx={iso(26, 38)[0]} cy={iso(26, 38)[1]} rx={17} ry={8} fill={p.curedDeep} opacity={0.5} /><ellipse cx={iso(26, 38)[0]} cy={iso(26, 38)[1] - 3} rx={12} ry={6} fill={p.curedDeep} />
      {([[-57, -13, 27], [-13, -17, 35], [32, -16, 40], [70, -16, 22]] as const).map(([x, y, z], i) => { const [a, b] = iso(x, y, z); return <Tag key={i} x={a} y={b} u={u} stem={tight(u) ? [2, 54, 12, 4][i]! : 10} title={`${i + 1}  ${STEPS[i]}`} />; })}
      {stage && <Tag x={iso(26, 38)[0]} y={iso(26, 38)[1]} u={u} side="right" stem={26} title={`${pct(stage.lossPct)} of the leaf`} sub="leaves as stems and sand" />}
    </g>}
  </g>;
}

/* ---------- Warehouse ---------- */
interface Slot { lot: LotAgeing; x: number; y: number; s: number; h: number }
/** Strip along the front of each store that carries its name. */
const SIGN = 9;
interface Zone { name: string; x: number; y: number; w: number; d: number; slots: Slot[] }
/** Floor plan from the lots' own aisle and bay numbers. The biggest store takes the left half, the rest stack on the right. */
function plan(lots: LotAgeing[]): Zone[] {
  const names = [...new Set(lots.map((l) => l.warehouse))].map((n) => ({ n, lots: lots.filter((l) => l.warehouse === n) })).sort((a, b) => b.lots.length - a.lots.length);
  const most = Math.max(...lots.map((l) => l.currentKg), 1), X = -104, Y = -50, W = 208, D = 100, gap = 8;
  const span = names.map((z) => ({ ...z, bays: Math.max(...z.lots.map((l) => l.bay), 4), aisles: Math.max(...z.lots.map((l) => l.aisle), 1) }));
  const main = span[0], rest = span.slice(1);
  if (!main) return [];
  const right = Math.max(0, ...rest.map((z) => z.bays)), leftW = rest.length ? ((W - gap) * main.bays) / (main.bays + right * 1.15) : W, rows = rest.reduce((n, z) => n + z.aisles, 0);
  let y = Y;
  const boxes = [{ ...main, x: X, y: Y, w: leftW, d: D }, ...rest.map((z) => { const d = ((D - gap * (rest.length - 1)) * z.aisles) / rows, b = { ...z, x: X + leftW + gap, y, w: W - leftW - gap, d }; y += d + gap; return b; })];
  return boxes.map((z) => {
    const cw = z.w / z.bays, cd = (z.d - SIGN) / z.aisles, used = new Set<string>();
    return { name: z.n, x: z.x, y: z.y, w: z.w, d: z.d, slots: z.lots.map((lot) => {
      let bay = lot.bay;
      while (used.has(`${lot.aisle} ${bay}`) && bay > 1) bay--;
      used.add(`${lot.aisle} ${bay}`);
      const k = lot.currentKg / most, size = Math.min(cw - 2, cd - 5, 18) * (0.55 + 0.45 * Math.sqrt(k));
      return { lot, s: size, h: 4 + 17 * k, x: z.x + cw * (bay - 0.5) - size / 2, y: z.y + cd * (lot.aisle - 0.5) - size / 2 };
    }).sort((a, b) => a.x + a.y - b.x - b.y) };
  });
}
export function Warehouse(s: StationProps) {
  const { p, u, active, data, item, trace } = s, zones = useMemo(() => plan(data.lots ?? []), [data.lots]), doors = p.night ? p.windowGlow : lit(p.accent, 0.1);
  return <g><Slab at={[-110, -56]} size={[222, 124]} c={p.yard} edge={lit(p.yard, -0.25)} />
    <g style={layer(!active)}>
      <Shadow at={[-102, -48]} size={[198, 92]} h={34} />
      {[-102, -36, 30].map((x) => <g key={x}><Box at={[x, -48]} size={[66, 92, 27]} c={p.wallAlt} /><Roof at={[x, -48, 27]} size={[66, 92, 15]} c={p.roof} wall={p.wallAlt} along="y" over={1.5} /><Openings on="y" plane={44} from={x + 6} to={x + 60} z={[0, 15]} n={2} w={16} c={lit(p.trim, 0.1)} /><Openings on="y" plane={44} from={x + 26} to={x + 40} z={[20, 27]} n={1} w={12} c={doors} /></g>)}
      <Openings on="x" plane={96} from={-42} to={40} z={[14, 20]} n={5} w={9} c={p.night ? p.windowGlow : p.glass} />
      <Truck at={[-92, 52]} p={p} /><Truck at={[46, 52]} p={p} load={p.timber} />
    </g>
    {active && <g className="fm-in">
      <Slab at={[-107, -53]} size={[214, 106]} c={lit(p.concrete, 0.34)} round={2} />
      <path fill={lit(p.wallAlt, -0.04)} d={face([-107, -53], [107, -53], [107, -53, 20], [-107, -53, 20])} /><path fill={lit(p.wallAlt, 0.14)} d={face([-107, -53], [-107, 53], [-107, 53, 20], [-107, -53, 20])} /><path fill="none" stroke={p.trim} strokeWidth={1.5} d={line([-107, 53, 20], [-107, -53, 20], [107, -53, 20])} />
      {zones.map((z) => <g key={z.name}><Slab at={[z.x, z.y]} size={[z.w, z.d]} c={lit(p.concrete, 0.12)} round={4} /><path fill="none" stroke={lit(p.concrete, 0.6)} strokeWidth={0.8} strokeDasharray="3 2.5" d={[...new Set(z.slots.map((k) => k.lot.aisle))].map((a) => { const cd = (z.d - SIGN) / Math.max(...z.slots.map((k) => k.lot.aisle)); return line([z.x + 3, z.y + cd * a], [z.x + z.w - 3, z.y + cd * a]); }).join("")} /><FloorText at={[z.x + 3, z.y + z.d - 2.5]} size={7} c={lit(p.concrete, -0.55)}>{z.name}</FloorText></g>)}
      {zones.map((z) => z.slots.map(({ lot, x, y, s: w, h }) => {
        const on = item === lot.id, ring = outline(s, lot.id), [tx, ty] = iso(x + w / 2, y + w / 2, h), loud = on || lot.status === "bad" || lot.status === "warn", c = lot.kind === "green" ? lit(p.crop, 0.1) : p.timber;
        return <Hit key={lot.id} live={active} u={u} on={on} muted={!!trace && !trace.has(lot.id)} onPick={pick(s, lot.id)} label={`${lot.id}, ${mt(lot.currentKg)}, ${lot.warehouse}, aisle ${lot.aisle}, bay ${lot.bay}, ${lot.statusLabel}`}>
          {(ring || loud) && <path d={face([x - 2, y - 2], [x + w + 2, y - 2], [x + w + 2, y + w + 2], [x - 2, y + w + 2])} fill={ring ?? `var(--${lot.status}-mark)`} opacity={ring ? 1 : 0.45} />}
          <Box at={[x, y]} size={[w, w, h]} c={c} /><path stroke={lit(c, -0.35)} strokeWidth={0.6} fill="none" d={line([x, y + w, h / 2], [x + w, y + w, h / 2], [x + w, y, h / 2]) + line([x + w / 2, y + w, 0], [x + w / 2, y + w, h]) + line([x + w, y + w / 2, 0], [x + w, y + w / 2, h])} />
          <g transform={`translate(${tx} ${ty}) scale(${u})`}>{!loud && <text textAnchor="middle" y={4} fontSize={12} fontWeight={650} fill={lit(c, -0.78)}>{lot.id.replace(/\D+/g, "")}</text>}{loud && !on && <g transform="translate(0 -4) scale(1.3)"><Mark s={lot.status} /></g>}</g>
        </Hit>;
      }))}
      {zones.flatMap((z) => z.slots).filter((k) => (item ? k.lot.id === item : k.lot.status === "bad")).map(({ lot, x, y, s: w, h }) => { const [a, b] = iso(x + w / 2, y + w / 2, h); return <g key={lot.id} pointerEvents="none"><Tag x={a} y={b - 7 * u} u={u} on={item === lot.id} status={lot.status} title={lot.id} sub={`${mt(lot.currentKg)}, ${lot.statusLabel.toLowerCase()}`} /></g>; })}
    </g>}
  </g>;
}

/* ---------- Factory ---------- */
const BAY_Y = [-50, -17, 16], LINE_IDS = ["L1", "L2", "L3"];
/** Outside only. The inside of the factory belongs to the Intelligent Factory application. One hall bay is one line. */
export function Factory(s: StationProps) {
  const { p, u, active, data, item, trace } = s, glow = p.night ? p.windowGlow : p.glass;
  const bays = LINE_IDS.map((id, i) => { const l = data.lines?.find((k) => k.id === id), fed = !!trace && !!l?.blends.some((b) => trace.has(b.id)); return { id, i, l, y: BAY_Y[i]!, ring: outline(s, id) ?? (fed ? p.trail : null), muted: !!trace && !!l && !fed }; });
  return <g><Slab at={[-92, -60]} size={[190, 128]} c={p.yard} edge={lit(p.yard, -0.25)} />
    <Tube at={[-70, -60]} r={5} h={98} c={p.brick} /><Tube at={[-52, -60]} r={5} h={86} c={p.brick} />
    <Shadow at={[-82, -52]} size={[158, 102]} h={44} />
    {bays.map(({ id, i, l, y, ring, muted }) => <Hit key={id} live={active} u={u} on={item === id} onPick={pick(s, id)} muted={active && muted} label={l ? `${l.name}, output ${pct(l.attainmentPct)} of plan, ${l.statusLabel}` : `Line ${i + 1}`}>
      <Box at={[-82, y - 2]} size={[158, 33.5, 36]} c={p.wall} /><Roof at={[-82, y - 2, 36]} size={[158, 33.5, 14]} c={p.roof} wall={p.wall} over={1} />
      <Openings on="x" plane={76} from={y} to={y + 30} z={[0, 21]} n={1} w={18} c={lit(p.trim, 0.12)} /><g transform={(() => { const [a, b] = iso(76.2, y + 17.5, 30); return `matrix(.866 -.5 0 1 ${a} ${b})`; })()}><text textAnchor="middle" fontSize={12} fontWeight={750} fill={p.trim} y={4}>{i + 1}</text></g>
      {active && ring && <path fill="none" stroke={ring} strokeWidth={2.6} strokeLinejoin="round" d={face([76, y - 2, 0], [76, y + 31.5, 0], [76, y + 31.5, 36], [76, y + 14.75, 50], [-82, y + 14.75, 50], [76, y + 14.75, 50], [76, y - 2, 36])} />}
    </Hit>)}
    <Openings on="y" plane={47.5} from={-28} to={74} z={[16, 28]} n={8} w={9} c={glow} /><Box at={[-80, 48]} size={[46, 16, 24]} c={p.brick} top={lit(p.roof, 0.2)} /><Openings on="y" plane={64} from={-78} to={-36} z={[6, 18]} n={5} w={6} c={glow} />
    <Truck at={[4, 54]} p={p} /><Truck at={[40, 54]} p={p} load={p.accent} />
    {active && <g className="fm-in" pointerEvents="none">{bays.map(({ id, i, l, y, muted }) => { const [x, z] = iso(76, y + 15, 12); return <g key={id} opacity={muted ? 0.4 : 1}><Tag x={x} y={z} u={u} side="right" shift={(i - 1) * Math.max(0, (tight(u) ? 34 : 49) - 16.5 / u)} on={item === id} status={l?.status} title={l?.name ?? `Line ${i + 1}`} sub={tight(u) ? undefined : l?.statusLabel} /></g>; })}</g>}
  </g>;
}

/* ---------- Markets ---------- */
const TOWNS = [{ id: "MK-NE", x: 62, y: -52, road: "M-74 34C-50 -6 -10 -40 62 -44" }, { id: "MK-SE", x: 104, y: 14, road: "M-60 44C-20 22 30 18 104 22" }, { id: "MK-S", x: 34, y: 66, road: "M-72 54C-50 78 -20 84 34 74" }];
const BLOCKS: [number, number, number, number, number][] = [[-24, -22, 15, 15, 22], [-5, -24, 13, 14, 34], [12, -20, 14, 13, 18], [-24, -2, 14, 14, 14], [-5, -4, 14, 14, 24], [13, -2, 13, 13, 12]];
export function Markets(s: StationProps) {
  const { p, u, active, data, item, trace } = s, quiet = !!trace;
  return <g>
    <g fill="none" strokeLinecap="round">{TOWNS.map((t) => { const site = data.sites.find((k) => k.id === t.id), on = item === t.id; return <g key={t.id} opacity={quiet ? 0.4 : 1}><path d={t.road} stroke={lit(p.road, -0.2)} strokeWidth={12} transform="translate(0 2)" opacity={0.5} /><path d={t.road} stroke={on ? "var(--accent)" : lit(p.road, 0.25)} strokeWidth={11} />
      <path d={t.road} stroke={site && active ? `var(--${site.status === "neutral" ? "good" : site.status}-mark)` : p.roadLine} strokeWidth={active ? 3 : 1.4} strokeDasharray={!active ? "5 5" : site?.status === "warn" ? "8 4" : site?.status === "bad" ? "2.5 5" : undefined} /></g>; })}</g>
    <g transform="translate(-24 -9)"><Truck at={[0, 0]} p={p} /></g><g transform="translate(6 24)"><Truck at={[-8, -4]} p={p} /></g><g transform="translate(-30 74)"><Truck at={[-4, 0]} p={p} /></g>
    <Slab at={[-58, 48]} size={[64, 52]} c={p.yard} edge={lit(p.yard, -0.25)} />
    <Shadow at={[-52, 54]} size={[42, 34]} h={22} /><Box at={[-52, 54]} size={[42, 34, 20]} c={p.wallAlt} /><Roof at={[-52, 54, 20]} size={[42, 34, 9]} c={p.accent} wall={p.wallAlt} /><Openings on="y" plane={88} from={-50} to={-12} z={[0, 12]} n={3} w={8} c={lit(p.trim, 0.1)} />
    {TOWNS.map((t, n) => {
      const site = data.sites.find((k) => k.id === t.id), share = site?.stats.find((k) => k.label === "Share of demand")?.value, on = item === t.id;
      return <Hit key={t.id} live={active} u={u} on={on} muted={quiet} onPick={pick(s, t.id)} label={`${site?.name ?? t.id}${share ? `, ${share} of demand shipped` : ""}${site ? `, ${WORD[site.status]}` : ""}`}>
        <g transform={`translate(${t.x} ${t.y})`}><Slab at={[-30, -28]} size={[62, 50]} c={lit(p.yard, 0.12)} edge={lit(p.yard, -0.22)} round={12} />{on && <path fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" d={face([-30, -28], [32, -28], [32, 22], [-30, 22])} />}
          {BLOCKS.map(([x, y, w, d, h], i) => { const tall = h * (0.8 + ((i * 7 + n * 5) % 5) * 0.12), c = [p.wall, p.brick, p.wallAlt][(i + n) % 3]!; return <g key={i}><Box at={[x, y]} size={[w, d, tall]} c={c} top={i % 3 === 1 ? lit(p.roofRed, 0.1) : undefined} /><Openings on="y" plane={y + d} from={x + 1} to={x + w - 1} z={[tall * 0.45, tall * 0.75]} n={3} w={2.4} c={p.night ? p.windowGlow : lit(p.glass, -0.1)} /></g>; })}
          {active && <Tag x={0} y={-46} u={u} on={on} status={site?.status} title={site?.name ?? "Market"} sub={share && !tight(u) ? `${share} of demand shipped` : undefined} />}</g>
      </Hit>;
    })}
  </g>;
}
export const STATION: Record<Stop, (s: StationProps) => ReactNode> = { farms: Farms, plant: Plant, warehouse: Warehouse, factory: Factory, markets: Markets };
