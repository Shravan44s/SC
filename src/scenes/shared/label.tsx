"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Vector3, type Object3D } from "three";
import { cn } from "@/lib/cn";
import { labelAreaFor } from "./label-area";
import type { Vec3 } from "./scene-canvas";

interface Entry { el: HTMLDivElement; anchor: Object3D | null; w: number; h: number; priority: number; order: number; /** Pixels it has stepped up or down to clear a neighbour. */ shift: number }
const canvases = new WeakMap<HTMLElement, Set<Entry>>();
/** How far a label may step up or down to clear another. Further than this it would point at the wrong thing, so it hides. */
const STEPS = [0, -12, 12, -24, 24, -36, 36, -48, 48, -60, 60, -74, 74];
const v = new Vector3();
let order = 0;

/**
 * A themed HTML label in 3D space, placed in its parent's coordinates. Labels keep inside the canvas, and where two would overlap the one with the
 * higher `priority` stays. Decorative: the same facts are always in the panels.
 * With `onPick` the label is a click target for the thing it names, and the click stops there instead of reaching whatever is drawn behind it.
 * Written here because drei's Html unmounts its root while React is rendering, which breaks page changes.
 */
export function Label({ position, children, className, interactive, onPick, priority = 0 }: { position: Vec3; children: ReactNode; className?: string; interactive?: boolean; onPick?: () => void; priority?: number }) {
  const host = useThree((s) => s.gl.domElement.parentElement);
  const invalidate = useThree((s) => s.invalidate);
  const root = useRef<Root | null>(null), clickable = !!interactive || !!onPick;
  const [entry] = useState<Entry>(() => ({ el: document.createElement("div"), anchor: null, w: 0, h: 0, priority, order: order++, shift: 0 }));
  useLayoutEffect(() => {
    if (!host) return;
    const { el } = entry;
    el.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;transition:opacity .18s;will-change:transform";
    host.appendChild(el);
    // A fresh holder each time: the old root is unmounted a moment later.
    const holder = document.createElement("div");
    el.replaceChildren(holder);
    const r = createRoot(holder);
    root.current = r;
    const set = canvases.get(host) ?? new Set<Entry>();
    canvases.set(host, set.add(entry));
    const ro = new ResizeObserver(() => { entry.w = el.offsetWidth; entry.h = el.offsetHeight; invalidate(); });
    ro.observe(el);
    return () => { ro.disconnect(); set.delete(entry); el.remove(); root.current = null; invalidate(); setTimeout(() => r.unmount(), 0); };
  }, [host, entry, invalidate]);
  useEffect(() => {
    // The canvas listens on a parent element, so pointer events a label handles must not travel on to it.
    const pick = onPick && { onClick: (e: MouseEvent) => { e.stopPropagation(); onPick(); }, onPointerMove: (e: PointerEvent) => e.stopPropagation() };
    root.current?.render(<div {...pick} className={cn("glass w-max max-w-56 rounded-lg px-2.5 py-1.5 text-xs leading-snug text-ink", onPick && "cursor-pointer select-none hover:ring-2 hover:ring-accent", className)}>{children}</div>);
  });
  useEffect(() => { entry.priority = priority; entry.el.style.pointerEvents = clickable ? "auto" : "none"; invalidate(); }, [entry, position, priority, clickable, invalidate]);
  useFrame(({ camera, size }) => {
    const set = host && canvases.get(host);
    // The first label places them all, so overlaps are settled once per frame.
    if (!set || set.values().next().value !== entry) return;
    camera.updateMatrixWorld();
    const area = labelAreaFor(host);
    // A phone's scene is small, so a long step would land on something else.
    const steps = size.width < 768 ? STEPS.slice(0, 5) : STEPS;
    const taken: [number, number, number, number][] = [];
    for (const e of [...set].sort((a, b) => b.priority - a.priority || a.order - b.order)) {
      if (!e.anchor) continue;
      e.anchor.getWorldPosition(v).project(camera);
      const sx = (v.x * 0.5 + 0.5) * size.width, sy = (-v.y * 0.5 + 0.5) * size.height;
      const maxX = size.width - area.right, maxY = size.height - area.bottom, minY = area.top;
      const inView = v.z < 1 && sx > -20 && sx < maxX + 20 && sy > minY - 20 && sy < maxY + 20 && e.w > 0;
      let left = Math.round(Math.max(6, Math.min(maxX - e.w - 6, sx - e.w / 2)));
      let rest = Math.round(Math.max(minY + 6, Math.min(maxY - e.h - 6, sy - e.h / 2)));
      // Keep clear of the title and fact cards in the top-left corner: step right of them, or just below them, or hide.
      let roomy = true;
      if (area.left > 0 && rest < area.leftBottom && left < area.left + 6) { 
        const beside = Math.round(area.left + 6);
        if (beside + e.w + 6 <= maxX) left = beside;
        else if (area.leftBottom - rest < 60) rest = Math.round(area.leftBottom + 6);
        else roomy = false;
      }
      const floor = area.left > 0 && left < area.left ? Math.max(minY, area.leftBottom) : minY;
      const free = (y: number, gap = 0) => y >= floor + 4 && y + e.h <= maxY - 4 && taken.every(([l, t, r, b]) => left >= r || left + e.w <= l || y >= b + gap || y + e.h <= t - gap);
      // Keep the last step while it still works, and go back only when there is room to spare, so a floating camera never makes labels flicker.
      const step = !inView || !roomy ? undefined : free(rest, e.shift ? 6 : 0) ? 0 : e.shift && free(rest + e.shift) ? e.shift : steps.find((s) => free(rest + s));
      const clear = step !== undefined, top = rest + (step ?? 0);
      e.shift = step ?? 0;
      if (clear) taken.push([left - 4, top - 4, left + e.w + 4, top + e.h + 4]);
      e.el.style.visibility = clear ? "visible" : "hidden"; e.el.style.opacity = clear ? "1" : "0";
      e.el.style.transform = `translate(${left}px,${top}px)`;
    }
  });
  return <object3D ref={(o) => { entry.anchor = o; }} position={[...position]} />;
}
