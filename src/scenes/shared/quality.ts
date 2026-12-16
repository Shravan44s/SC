"use client";
import { create } from "zustand";

/** Render quality tiers. Adapted from Omni-opal: the governor drops effects first and never goes below native pixel density on desktop. */
export type Tier = "high" | "medium" | "low";
/** Only pixel density and detail counts change between tiers. Switching shadows or effects would rebuild every shader and freeze the view. */
export interface Quality { tier: Tier; maxDpr: number; /** Multiplier for particle and detail counts. */ detail: number }
export const TIERS: Record<Tier, Quality> = {
  high: { tier: "high", maxDpr: 1.5, detail: 1 },
  medium: { tier: "medium", maxDpr: 1.15, detail: 0.6 },
  low: { tier: "low", maxDpr: 0.9, detail: 0.3 },
};
const ORDER: Tier[] = ["low", "medium", "high"];
interface State { quality: Quality; /** True once the lowest tier still runs too slowly. */ tooSlow: boolean; start: () => void; down: () => void; up: () => void; reset: () => void }

function firstTier(): Tier {
  if (typeof window === "undefined") return "medium";
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (phone || cores <= 4) return cores <= 2 ? "low" : "medium";
  return "high";
}
export const useQuality = create<State>((set, get) => ({
  quality: TIERS.medium, tooSlow: false,
  start: () => set({ quality: TIERS[firstTier()] }),
  down: () => { const i = ORDER.indexOf(get().quality.tier); if (i === 0) set({ tooSlow: true }); else set({ quality: TIERS[ORDER[i - 1]!] }); },
  up: () => { const i = ORDER.indexOf(get().quality.tier); if (i < ORDER.length - 1) set({ quality: TIERS[ORDER[i + 1]!] }); },
  reset: () => set({ tooSlow: false, quality: TIERS.medium }),
}));
/** At most one 4K frame of pixels, whatever the display reports. */
export function resolveDpr(maxDpr: number): number {
  const density = window.devicePixelRatio || 1;
  return Math.max(0.75, Math.min(density, maxDpr, Math.sqrt((3840 * 2160) / Math.max(1, innerWidth * innerHeight))));
}
