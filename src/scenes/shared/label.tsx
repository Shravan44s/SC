"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Vector3, type Object3D } from "three";
import { cn } from "@/lib/cn";
import { labelAreaFor } from "./label-area";
import type { Vec3 } from "./scene-canvas";

interface Entry { el: HTMLDivElement; anchor: Object3D | null; w: number; h: number; priority: number; order: number }
const canvases = new WeakMap<HTMLElement, Set<Entry>>();
const v = new Vector3();
let order = 0;

/**
 * A themed HTML label in 3D space, placed in its parent's coordinates. Labels keep inside the canvas, and where two would overlap the one with the
 * higher `priority` stays. Decorative: the same facts are always in the 2D view.
 * Written here because drei's Html unmounts its root while React is rendering, which breaks page changes.
 */
export function Label({ position, children, className, interactive, priority = 0 }: { position: Vec3; children: ReactNode; className?: string; interactive?: boolean; priority?: number }) {
  const host = useThree((s) => s.gl.domElement.parentElement);
  const invalidate = useThree((s) => s.invalidate);
  const root = useRef<Root | null>(null);
  const [entry] = useState<Entry>(() => ({ el: document.createElement("div"), anchor: null, w: 0, h: 0, priority, order: order++ }));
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
    root.current?.render(<div className={cn("glass w-max max-w-56 rounded-lg px-2.5 py-1.5 text-xs leading-snug text-ink", className)}>{children}</div>);
  });
  useEffect(() => { entry.priority = priority; entry.el.style.pointerEvents = interactive ? "auto" : "none"; invalidate(); }, [entry, position, priority, interactive, invalidate]);
  useFrame(({ camera, size }) => {
    const set = host && canvases.get(host);
    // The first label places them all, so overlaps are settled once per frame.
    if (!set || set.values().next().value !== entry) return;
    camera.updateMatrixWorld();
    const area = labelAreaFor(host);
    const taken: [number, number, number, number][] = [];
    for (const e of [...set].sort((a, b) => b.priority - a.priority || a.order - b.order)) {
      if (!e.anchor) continue;
      e.anchor.getWorldPosition(v).project(camera);
      const sx = (v.x * 0.5 + 0.5) * size.width, sy = (-v.y * 0.5 + 0.5) * size.height;
      const maxX = size.width - area.right, maxY = size.height - area.bottom, minY = area.top;
      const inView = v.z < 1 && sx > -20 && sx < maxX + 20 && sy > minY - 20 && sy < maxY + 20 && e.w > 0;
      let left = Math.round(Math.max(6, Math.min(maxX - e.w - 6, sx - e.w / 2)));
      const top = Math.round(Math.max(minY + 6, Math.min(maxY - e.h - 6, sy - e.h / 2)));
      // Keep clear of the title and fact cards in the top-left corner: step right of them, or hide if that runs off the free area.
      let roomy = true;
      if (area.left > 0 && top < area.leftBottom && left < area.left + 6) { left = Math.round(area.left + 6); roomy = left + e.w + 6 <= maxX; }
      const clear = inView && roomy && taken.every(([l, t, r, b]) => left >= r || left + e.w <= l || top >= b || top + e.h <= t);
      if (clear) taken.push([left - 4, top - 4, left + e.w + 4, top + e.h + 4]);
      e.el.style.visibility = clear ? "visible" : "hidden"; e.el.style.opacity = clear ? "1" : "0";
      e.el.style.transform = `translate(${left}px,${top}px)`;
    }
  });
  return <object3D ref={(o) => { entry.anchor = o; }} position={[...position]} />;
}
