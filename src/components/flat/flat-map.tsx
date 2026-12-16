"use client";
import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { dec1, pct } from "@/lib/format";
import { STOPS, STOP_INFO, type Stop } from "@/lib/places";
import { usePalette, type Palette } from "@/scenes/valley/palette";
import type { ValleyData, ValleyProps } from "@/scenes/valley/types";
import { useReducedMotion } from "@/store/prefs";
import { mix } from "@/components/world/globe-math";
import { Hit, Tag, WORD, face, lit } from "./iso";
import { FRAME, STATION } from "./stations";
import { TALL, WIDE, buildStream, leafLeft, type Layout, type Stream } from "./stream";
import type { Status } from "@/lib/contracts";

const KIND: Record<Stop, string> = { farms: "cluster", plant: "plant", warehouse: "warehouse", factory: "factory", markets: "market" };
const RANK: Record<Status, number> = { bad: 3, warn: 2, good: 1, neutral: 0 };
function stopStatus(stop: Stop, data: ValleyData): Status {
  if (stop === "warehouse" && data.lots) return data.lots.some((l) => l.status === "bad") ? "bad" : "good";
  return data.sites.filter((x) => x.kind === KIND[stop] && !x.summaryOnly).reduce<Status>((w, x) => (RANK[x.status] > RANK[w] ? x.status : w), "neutral");
}
const CSS = `.fm-hit{cursor:pointer}.fm-lift{transition:transform .25s}.fm-hit:hover>.fm-lift{transform:translateY(-2px)}.fm-in{animation:fm-in .5s .25s backwards}@keyframes fm-in{from{opacity:0}}
.fm-run{animation:fm-run 1.6s linear infinite}@keyframes fm-run{to{stroke-dashoffset:-36}}.fm-leaf{animation:fm-flow 34s linear infinite}@keyframes fm-flow{from{offset-distance:0%}to{offset-distance:100%}}.fm-fall{animation:fm-fall 5s linear infinite}@keyframes fm-fall{0%{offset-distance:20%;opacity:0}25%{opacity:1}80%{opacity:1}100%{offset-distance:100%;opacity:0}}`;

export function FlatMap({ at, item, onGo, onItem, trace, data, pad }: ValleyProps) {
  const host = useRef<HTMLDivElement>(null), [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = usePalette(), still = useReducedMotion(), stop = at === "valley" ? null : at;
  const left = useMemo(() => leafLeft(data.stages), [data.stages]);
  const view = useMemo(() => {
    if (!size) return null;
    const free = { w: Math.max(160, size.w - pad.right), h: Math.max(160, size.h - pad.top - pad.bottom) };
    const fit = (w: number, h: number) => Math.min((free.w - 24) / w, (free.h - 20) / h);
    const layout = fit(TALL.w, TALL.h) > fit(WIDE.w, WIDE.h) ? TALL : WIDE;
    const f = stop ? FRAME[stop] : null, o = stop ? layout.at[stop] : null;
    const box = f && o ? { x: o[0] + f.x, y: o[1] + f.y, w: f.w, h: f.h } : { x: 0, y: 0, w: layout.w, h: layout.h }, k = Math.min(fit(box.w, box.h), 4.5);
    return { layout, k, x: free.w / 2 - (box.x + box.w / 2) * k, y: pad.top + free.h / 2 - (box.y + box.h / 2) * k };
  }, [size, pad.right, pad.top, pad.bottom, stop]);
  const layout = view?.layout ?? WIDE, stream = useMemo(() => buildStream(layout, left), [layout, left]), u = view ? 1 / view.k : 1;
  const reach: Stop | null = !trace ? null : trace.has("BX") || trace.has("BY") || trace.has("BZ") || data.lines?.some((l) => l.blends.some((b) => trace.has(b.id))) ? "factory" : data.lots?.some((l) => trace.has(l.id)) ? "warehouse" : "plant";

  return <div ref={host} className="absolute inset-0 overflow-hidden" style={{ background: ground(p) }}>
    <style>{CSS}</style>
    {view && <svg className="absolute inset-0 size-full select-none" onClick={() => { if (item) onItem(null); }} fontFamily="inherit">
      <g style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transition: "transform .95s cubic-bezier(.6, .02, .2, 1)" }}>
        <Land layout={layout} p={p} />
        <LeafStream stream={stream} layout={layout} p={p} still={still} reach={reach} />
        {STOPS.map((s) => {
          const [x, y] = layout.at[s], Draw = STATION[s], open = s === stop, status = stopStatus(s, data), loss = left ? stream.drops.find((d) => d.stop === s)?.pct : undefined, regions = data.sites.filter((k) => k.kind === "market" && !k.summaryOnly).length;
          const line = s === "markets" ? (regions ? `${regions} regions` : "") : loss === undefined ? "" : `${pct(loss)} lost here`, sub = [line, WORD[status]].filter(Boolean).join(", ");
          return <g key={s} transform={`translate(${x} ${y})`}>
            <Hit live={!open} focusable={!stop} u={u} onPick={() => onGo(s)} label={`${STOP_INFO[s].label}${sub ? `, ${sub}` : ""}`}>
              <Draw p={p} u={u} active={open} item={open ? item : null} onItem={onItem} trace={trace} data={data} />
              {!stop && <g className="fm-in"><Tag x={layout.tags[s][0]} y={layout.tags[s][1] + 16} u={u} stem={16} status={status} title={STOP_INFO[s].short} sub={u > 1.9 ? undefined : sub || undefined} /></g>}
            </Hit>
          </g>;
        })}
        {!stop && left && u < 1.55 && <g className="fm-in" pointerEvents="none">{stream.mids.map((m) => <Chip key={m.after} at={m.at} u={u} text={`${dec1(left[m.after])} kg`} />)}<Chip at={layout.start} u={u} text="100 kg" /></g>}
      </g>
    </svg>}
    {!stop && view && left && <p className="pointer-events-none absolute left-4 rounded-full bg-surface/85 px-3 py-1.5 text-xs text-ink-2 max-md:hidden" style={{ top: pad.top + 16 }}>Width of the stream is the leaf left of every 100 kg bought.</p>}
  </div>;
}
const ground = (p: Palette) => (p.night ? mix(p.grass, "#0d131b", 0.62) : mix(p.grass, "#ffffff", 0.56));

function Chip({ at: [x, y], u, text }: { at: readonly [number, number]; u: number; text: string }) {
  const w = text.length * 6.8 + 18;
  return <g transform={`translate(${x} ${y}) scale(${u})`}><rect x={-w / 2} y={-12} width={w} height={24} rx={12} fill="var(--surface)" opacity={0.94} /><text textAnchor="middle" y={4.5} fontSize={12.5} fontWeight={650} fill="var(--ink)">{text}</text></g>;
}

const LEAF = "M-7 0C-4 -5 3 -5.5 8 0C3 5.5 -4 5 -7 0Z", LEAF_BIG = "M-11 0C-6 -7.5 5 -8 12 0C5 8 -6 7.5 -11 0M-9 0H8";
const LeafStream = memo(function LeafStream({ stream: s, layout, p, still, reach }: { stream: Stream; layout: Layout; p: Palette; still: boolean; reach: Stop | null }) {
  const id = useId(), a = layout.at.farms, b = layout.at.markets, dim = reach ? 0.35 : 1;
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1={a[0]} y1={layout === TALL ? a[1] : 0} x2={layout === TALL ? a[0] : b[0]} y2={layout === TALL ? b[1] : 0}><stop offset="0" stopColor={p.cropLight} /><stop offset=".16" stopColor={mix(p.cropLight, "#e0b24a", 0.55)} /><stop offset=".42" stopColor="#d79f45" /><stop offset=".72" stopColor={p.cured} /><stop offset="1" stopColor={p.curedDeep} /></linearGradient></defs>
    <g opacity={dim}>
      {s.drops.map((d) => d.width > 0 && <g key={d.stop}><ellipse cx={d.end[0]} cy={d.end[1] + 3} rx={10 + d.width * 2.2} ry={5 + d.width} fill="#0b1420" opacity={0.12} /><path d={d.d} stroke={mix(p.cured, p.soil, 0.5)} strokeWidth={Math.max(1.2, d.width)} opacity={0.7} />
        {[[-1, 2, 12], [1, 2, -20], [-0.5, -1, 35], [0.6, -1, -40], [0, -4, 8], [0, 4, -4]].map(([x, y, r], i) => <path key={i} d={LEAF} fill={mix(p.cured, i % 2 ? p.curedDeep : p.soil, 0.4 + (i % 3) * 0.2)} transform={`translate(${d.end[0] + x! * (5 + d.width * 0.9)} ${d.end[1] + y! * (0.7 + d.width * 0.09)}) rotate(${r}) scale(${0.95 + d.width * 0.06})`} />)}
        {!still && [0, 1].map((i) => <path key={i} d={LEAF} className="fm-fall" fill={p.curedDeep} style={{ offsetPath: `path("${d.d}")`, animationDelay: `${-i * 2.5}s` }} />)}</g>)}
      <circle cx={layout.start[0]} cy={layout.start[1] + 3} r={28.7} fill={mix(p.curedDeep, "#000000", 0.2)} /><path d={s.ribbon} fill="#0b1420" opacity={0.18} transform="translate(0 7)" /><path d={s.ribbon} fill={mix(p.curedDeep, "#000000", 0.2)} transform="translate(0 3)" /><path d={s.ribbon} fill={`url(#${id})`} /><circle cx={layout.start[0]} cy={layout.start[1]} r={28.7} fill={`url(#${id})`} />
      <path d={s.edge} stroke="#ffffff" strokeOpacity={p.night ? 0.22 : 0.5} strokeWidth={1.6} /><path d={s.spine} stroke="#ffffff" strokeOpacity={0.16} strokeWidth={12} /><path d={s.spine} stroke={p.curedDeep} strokeOpacity={0.22} strokeWidth={1.4} strokeDasharray="26 18" transform="translate(0 9)" />
      {!still && Array.from({ length: 22 }, (_, i) => <g key={i} transform={`translate(0 ${((i * 7) % 5) * 6 - 12})`}><path d={LEAF_BIG} className="fm-leaf" fill={i % 3 ? mix(p.cropLight, "#ffffff", 0.25) : "#f4dca4"} stroke={p.curedDeep} strokeOpacity={0.35} strokeWidth={0.7} style={{ offsetPath: `path("${s.spine}")`, animationDelay: `${(-i * 34) / 22}s` }} /></g>)}
    </g>
    {reach && <><path d={s.upTo[reach]} stroke={p.trail} strokeOpacity={0.35} strokeWidth={26} /><path d={s.upTo[reach]} stroke={p.trail} strokeWidth={11} /><path d={s.upTo[reach]} className="fm-run" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={3} strokeDasharray="10 26" /></>}
  </g>;
});

/** Fields, hills, water and trees around the stops. Fixed for a layout, so it never redraws while you move. */
const Land = memo(function Land({ layout, p }: { layout: Layout; p: Palette }) {
  const g = ground(p), { w, h } = layout, tone = (c: string, k: number) => mix(g, c, k);
  const trees = useMemo(() => {
    const out: { x: number; y: number; s: number }[] = [], clear = STOPS.map((s) => layout.at[s]), near = layout.bends;
    const r = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
    for (let n = 0; n < 900 && out.length < 130; n++) {
      const x = -320 + r(n) * (w + 640), y = -260 + r(n + 0.37) * (h + 520), grove = Math.sin(x * 0.011 + 1.5) * Math.cos(y * 0.013 - 0.6);
      if (grove < 0.18 || clear.some(([a, b]) => Math.abs(x - a) < 205 && Math.abs(y - b) < 160) || near.some(([a, b]) => Math.hypot(x - a, y - b) < 105) || out.some((t) => Math.hypot(t.x - x, t.y - y) < 17)) continue;
      out.push({ x, y, s: 0.75 + r(n + 0.71) * 0.65 });
    }
    return out.sort((a, b) => a.y - b.y);
  }, [layout, w, h]);
  const quilt = (cx: number, cy: number, cols: number, rows: number, s: number) => Array.from({ length: cols * rows }, (_, i) => { const x = (i % cols) * s, y = Math.floor(i / cols) * s; return <path key={i} transform={`translate(${cx} ${cy})`} fill={tone([p.grassDry, p.cropLight, p.crop, p.grass][(i * 5 + (i >> 1)) % 4]!, 0.42)} d={face([x + 2, y + 2], [x + s - 2, y + 2], [x + s - 2, y + s - 2], [x + 2, y + s - 2])} />; });
  const river = layout === TALL ? `M${w + 340} -60C${w - 60} 40 ${w - 130} 60 ${w - 190} 150S${w - 40} 420 ${w + 320} 520` : `M${w * 0.4} -320C${w * 0.46} -120 ${w * 0.6} -60 ${w * 0.53} 120S${w * 0.4} 420 ${w * 0.36} 600S${w * 0.42} 900 ${w * 0.3} 1200`;
  return <g aria-hidden>
    <defs><g id="fm-tree"><ellipse cx={5} cy={2} rx={11} ry={4.5} fill="#0b1420" opacity={0.16} /><path d="M-1.2 -5H1.2V2H-1.2Z" fill={p.bark} /><path d="M0 -31C8 -24 10 -14 9 -9C7 -3 -7 -3 -9 -9C-10 -14 -8 -24 0 -31Z" fill={lit(p.forest, 0.1)} /><path d="M0 -31C-7 -24 -10 -14 -9 -9C-8 -5 -3 -4 0 -5C-4 -12 -4 -22 0 -31Z" fill={lit(p.forest, 0.26)} /></g>
      <g id="fm-bush"><ellipse cx={4} cy={2} rx={12} ry={4.5} fill="#0b1420" opacity={0.15} /><circle cx={4} cy={-7} r={8} fill={lit(p.forest, 0.06)} /><circle cx={-4} cy={-8} r={8.5} fill={lit(p.forest, 0.2)} /><circle cx={-5} cy={-11} r={4.5} fill={lit(p.forest, 0.34)} /></g></defs>
    <path fill={tone("#ffffff", p.night ? 0.05 : 0.3)} d={`M-2600 ${h * 0.2}C${w * 0.1} ${-h * 0.2} ${w * 0.5} ${h * 0.14} ${w + 2600} ${-h * 0.1}V${h * 0.62}C${w * 0.7} ${h * 0.95} ${w * 0.3} ${h * 0.6} -2600 ${h * 1.02}Z`} opacity={0.35} />
    <g opacity={0.8}>{quilt(w * 0.02, -h * 0.12, 5, 4, 62)}{quilt(w * 0.76, h * 0.98, 5, 4, 66)}{quilt(w * 1.1, -h * 0.1, 4, 5, 58)}{quilt(-w * 0.1, h * 1.02, 4, 4, 60)}</g>
    <g fill="none" stroke={tone(p.forest, 0.3)} strokeWidth={1.2} opacity={0.5}>{Array.from({ length: 9 }, (_, i) => { const y = h * 0.02 + i * 118 - 120; return <path key={i} vectorEffect="non-scaling-stroke" d={`M-2600 ${y + 60}C${w * 0.15} ${y - 60} ${w * 0.35} ${y + 90} ${w * 0.6} ${y}S${w} ${y + 70} ${w + 2600} ${y - 40}`} />; })}</g>
    <g fill="none" strokeLinecap="round"><path d={river} stroke={tone(p.grassDry, 0.6)} strokeWidth={46} /><path d={river} stroke={mix(p.water, g, p.night ? 0.1 : 0.35)} strokeWidth={34} /><path d={river} stroke="#ffffff" strokeOpacity={p.night ? 0.08 : 0.35} strokeWidth={2} strokeDasharray="40 60 14 80" transform="translate(-6 2)" /></g>
    {trees.map((t, i) => <use key={i} href={i % 3 ? "#fm-tree" : "#fm-bush"} transform={`translate(${t.x.toFixed(0)} ${t.y.toFixed(0)}) scale(${t.s.toFixed(2)})`} />)}
  </g>;
});
