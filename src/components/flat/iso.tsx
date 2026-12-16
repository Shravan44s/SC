"use client";
import type { KeyboardEvent, ReactNode } from "react";
import type { Status } from "@/lib/contracts";
import type { Palette } from "@/scenes/valley/palette";
import { mix } from "@/components/world/globe-math";

/** Isometric helpers. x runs to the lower right, y to the lower left, z up. */
export type P3 = readonly [number, number, number?];
export const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * 0.866, (x + y) * 0.5 - z];
const pt = (p: P3) => { const [a, b] = iso(p[0], p[1], p[2]); return `${a.toFixed(1)} ${b.toFixed(1)}`; };
export const line = (...p: P3[]) => `M${p.map(pt).join("L")}`;
export const face = (...p: P3[]) => `${line(...p)}Z`;
export const lit = (c: string, k: number) => mix(c, k > 0 ? "#ffffff" : "#000000", Math.abs(k));

/** Light comes from the upper left: tops brightest, right-hand faces darkest. */
export function Box({ at: [x, y, z = 0], size: [w, d, h], c, top }: { at: P3; size: [number, number, number]; c: string; top?: string }) {
  return <>
    <path fill={lit(c, -0.08)} d={face([x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])} />
    <path fill={lit(c, -0.26)} d={face([x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h])} />
    <path fill={top ?? lit(c, 0.2)} d={face([x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h])} />
  </>;
}
/** Pitched roof with its ridge along x or along y. */
export function Roof({ at: [x, y, z = 0], size: [w, d, r], c, wall, along = "x", over = 2.5 }: { at: P3; size: [number, number, number]; c: string; wall: string; along?: "x" | "y"; over?: number }) {
  const o = over;
  if (along === "x") { const m = y + d / 2; return <>
    <path fill={lit(c, 0.24)} d={face([x - o, y - o, z - 1], [x + w + o, y - o, z - 1], [x + w + o, m, z + r], [x - o, m, z + r])} />
    <path fill={lit(wall, -0.26)} d={face([x + w, y, z], [x + w, y + d, z], [x + w, m, z + r])} />
    <path fill={lit(c, -0.06)} d={face([x - o, y + d + o, z - 1], [x + w + o, y + d + o, z - 1], [x + w + o, m, z + r], [x - o, m, z + r])} />
    <path stroke={lit(c, 0.4)} strokeWidth={0.8} d={line([x - o, m, z + r], [x + w + o, m, z + r])} />
  </>; }
  const m = x + w / 2; return <>
    <path fill={lit(c, 0.2)} d={face([x - o, y - o, z - 1], [x - o, y + d + o, z - 1], [m, y + d + o, z + r], [m, y - o, z + r])} />
    <path fill={lit(wall, -0.08)} d={face([x, y + d, z], [x + w, y + d, z], [m, y + d, z + r])} />
    <path fill={lit(c, -0.16)} d={face([x + w + o, y - o, z - 1], [x + w + o, y + d + o, z - 1], [m, y + d + o, z + r], [m, y - o, z + r])} />
    <path stroke={lit(c, 0.4)} strokeWidth={0.8} d={line([m, y - o, z + r], [m, y + d + o, z + r])} />
  </>;
}
/** Upright cylinder: silos, drums and stacks. */
export function Tube({ at: [x, y, z = 0], r, h, c, cap }: { at: P3; r: number; h: number; c: string; cap?: "cone" }) {
  const [cx, cy] = iso(x, y, z), a = r * 1.2247, b = r * 0.7071, t = cy - h;
  return <>
    <path fill={lit(c, -0.1)} d={`M${cx - a} ${t}V${cy}A${a} ${b} 0 0 0 ${cx + a} ${cy}V${t}Z`} />
    <path fill={lit(c, -0.28)} d={`M${cx + a * 0.25} ${t}V${cy + b * 0.96}A${a} ${b} 0 0 0 ${cx + a} ${cy}V${t}Z`} />
    <path fill={lit(c, 0.18)} opacity={0.8} d={`M${cx - a * 0.72} ${t}V${cy + b * 0.69}L${cx - a * 0.45} ${cy + b * 0.89}V${t}Z`} />
    {cap ? <><path fill={lit(c, 0.05)} d={`M${cx - a} ${t}A${a} ${b} 0 0 0 ${cx + a} ${t}L${cx} ${t - r * 0.95}Z`} /><path fill={lit(c, -0.2)} d={`M${cx + a * 0.25} ${t + b * 0.96}A${a} ${b} 0 0 0 ${cx + a} ${t}L${cx} ${t - r * 0.95}Z`} /></> : <ellipse cx={cx} cy={t} rx={a} ry={b} fill={lit(c, 0.24)} />}
  </>;
}
/** Evenly spaced windows or doors on one wall, drawn as a single path. `on` = "y" is the left wall, "x" the right. */
export function Openings({ on, plane, from, to, z, n, w, c, opacity }: { on: "x" | "y"; plane: number; from: number; to: number; z: [number, number]; n: number; w: number; c: string; opacity?: number }) {
  const step = (to - from) / n, p = (s: number, k: number): P3 => (on === "y" ? [s, plane, k] : [plane, s, k]);
  return <path fill={c} opacity={opacity} d={Array.from({ length: n }, (_, i) => { const a = from + step * (i + 0.5) - w / 2; return face(p(a, z[0]), p(a + w, z[0]), p(a + w, z[1]), p(a, z[1])); }).join("")} />;
}
/** Flat yard or floor. The wide stroke rounds its corners. */
export function Slab({ at: [x, y], size: [w, d], c, round = 8, edge }: { at: P3; size: [number, number]; c: string; round?: number; edge?: string }) {
  const k = round / 2, f = face([x + k, y + k], [x + w - k, y + k], [x + w - k, y + d - k], [x + k, y + d - k]);
  return <>{edge && <path d={f} transform="translate(0 3)" fill={edge} stroke={edge} strokeWidth={round} strokeLinejoin="round" />}<path d={f} fill={c} stroke={c} strokeWidth={round} strokeLinejoin="round" /></>;
}
export const Shadow = ({ at: [x, y], size: [w, d], h }: { at: P3; size: [number, number]; h: number }) => <path fill="#0b1420" opacity={0.16} d={face([x, y + d], [x + w, y + d], [x + w, y], [x + w + h * 0.75, y - h * 0.1], [x + w + h * 0.75, y + d + h * 0.15], [x + h * 0.6, y + d + h * 0.15])} />;
export function Truck({ at: [x, y], p, load }: { at: P3; p: Palette; load?: string }) {
  return <g><Shadow at={[x, y]} size={[21, 8]} h={5} /><Box at={[x, y, 1.5]} size={[14, 8, 9]} c={load ?? p.truck} /><Box at={[x + 15, y + 0.5, 1.5]} size={[6, 7, 6.5]} c={p.accent} />
    <path fill={p.trim} d={[3, 10, 17].map((i) => { const [a, b] = iso(x + i, y + 8.2, 1); return `M${a - 1.8} ${b}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0`; }).join("")} /></g>;
}
/** Text lying on the ground along the x axis. */
export function FloorText({ at: [x, y], size, c, children }: { at: P3; size: number; c: string; children: string }) {
  const [a, b] = iso(x, y);
  return <text transform={`matrix(.866 .5 -.866 .5 ${a.toFixed(1)} ${b.toFixed(1)})`} fontSize={size} fontWeight={650} fill={c} aria-hidden>{children}</text>;
}

/** Status is a shape as well as a colour. Drawn 14 px wide around 0,0. */
export function Mark({ s }: { s: Status }) {
  const c = s === "neutral" ? "var(--ink-3)" : `var(--${s}-mark)`;
  if (s === "good") return <g><circle r={7} fill={c} /><path d="M-3.2 .2L-.9 2.6L3.4 -2.5" stroke="#fff" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>;
  if (s === "warn") return <g><path d="M0 -7.2L7.4 5.8H-7.4Z" fill={c} stroke={c} strokeWidth={2} strokeLinejoin="round" /><path d="M0 -3V1.5M0 4V4.1" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" /></g>;
  if (s === "bad") return <g><path d="M-3 -7.2H3L7.2 -3V3L3 7.2H-3L-7.2 3V-3Z" fill={c} /><path d="M0 -3.8V.8M0 3.7V3.8" stroke="#fff" strokeWidth={2} strokeLinecap="round" /></g>;
  return <circle r={5.5} fill="none" stroke={c} strokeWidth={1.8} strokeDasharray="3 2.4" />;
}
export const WORD: Record<Status, string> = { good: "on plan", warn: "at risk", bad: "needs attention", neutral: "" };

const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null | undefined;
function textWidth(s: string, size: number, weight: number): number {
  const key = `${weight} ${size} ${s}`, known = widths.get(key);
  if (known) return known;
  if (pen === undefined) pen = document.createElement("canvas").getContext("2d");
  if (!pen) return s.length * size * 0.54;
  pen.font = `${weight} ${size}px "Hanken Grotesk Variable", system-ui, sans-serif`;
  const w = pen.measureText(s).width;
  widths.set(key, w);
  return w;
}
/** Label card in screen pixels, whatever the zoom. `u` is world units per pixel. The point it names is at x, y. */
export function Tag({ x, y, u, title, sub, status, on, stem = 14, side = "top", shift = 0 }: { x: number; y: number; u: number; title: string; sub?: string | undefined; status?: Status | undefined; on?: boolean; stem?: number; side?: "top" | "right"; /** Moves a right-hand card up or down, in pixels. */ shift?: number }) {
  const icon = status ? 20 : 0, w = Math.max(textWidth(title, 13.5, 650) + icon, sub ? textWidth(sub, 12, 450) : 0) + 24, h = sub ? 44 : 30;
  const ox = side === "top" ? -w / 2 : stem, oy = side === "top" ? -stem - h : shift - h / 2;
  return <g className="fm-tag" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${u.toFixed(4)})`}>
    <path d={side === "top" ? `M0 0V${-stem}` : `M0 0L${stem} ${shift}`} stroke={on ? "var(--accent)" : "var(--ink-3)"} strokeWidth={1.5} /><circle r={2.6} fill={on ? "var(--accent)" : "var(--ink-3)"} />
    <rect x={ox + 1} y={oy + 4} width={w - 2} height={h} rx={11} fill="#0b1420" opacity={0.16} />
    <rect x={ox} y={oy} width={w} height={h} rx={11} fill="var(--surface)" stroke={on ? "var(--accent)" : "var(--line)"} strokeWidth={on ? 2 : 1} />
    {status && <g transform={`translate(${ox + 19} ${oy + 15})`}><Mark s={status} /></g>}
    <text x={ox + 12 + icon} y={oy + 19.5} fontSize={13.5} fontWeight={650} fill="var(--ink)">{title}</text>
    {sub && <text x={ox + 12} y={oy + 35} fontSize={12} fontWeight={450} fill="var(--ink-2)">{sub}</text>}
  </g>;
}
/** A focusable place or item. Plain drawing when `live` is false. */
export function Hit({ live, label, on, u, onPick, muted, children, focusable = true }: { live: boolean; label: string; on?: boolean; u: number; onPick: () => void; muted?: boolean; children: ReactNode; focusable?: boolean }) {
  const look = { opacity: muted ? 0.28 : 1, transition: "opacity .4s" };
  if (!live) return <g style={look}>{children}</g>;
  return <g role="button" tabIndex={focusable ? 0 : -1} aria-label={label} aria-pressed={on} className="fm-hit" style={{ ...look, outlineWidth: 2 * u, outlineOffset: 3 * u }}
    onClick={(e) => { e.stopPropagation(); onPick(); }} onKeyDown={(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onPick(); } }}><g className="fm-lift">{children}</g></g>;
}
