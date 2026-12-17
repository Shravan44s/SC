"use client";
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { THEME_KEY } from "@/lib/theme-script";

export type Theme = "light" | "dark";
interface Prefs {
  theme: Theme; assistantOpen: boolean;
  /** The item being tracked, and the step the 3D view is on; -1 until its trail has loaded and picked one. Null when nothing is tracked. */
  track: { id: string; step: number } | null; trackOpen: boolean;
  /** The figures panel beside the 3D view. Every visit starts with it folded away, so the scene comes first. */
  panelOpen: boolean; setPanelOpen: (v: boolean) => void;
  /** This crop against the last one, opened from the menu or the Farms card. */
  seasonOpen: boolean; setSeasonOpen: (v: boolean) => void;
  setTheme: (t: Theme) => void; followSystem: (t: Theme) => void; setAssistantOpen: (v: boolean) => void;
  setTrack: (t: { id: string; step: number } | null) => void; setTrackOpen: (v: boolean) => void;
}
const apply = (theme: Theme) => { if (typeof document !== "undefined") document.documentElement.dataset.theme = theme; };
export const usePrefs = create<Prefs>((set) => ({
  theme: typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  panelOpen: false, assistantOpen: false, track: null, trackOpen: false, seasonOpen: false,
  setTheme: (theme) => { try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ } apply(theme); set({ theme }); },
  followSystem: (theme) => { let saved = null; try { saved = localStorage.getItem(THEME_KEY); } catch { /* private mode */ } if (!saved) { apply(theme); set({ theme }); } },
  setSeasonOpen: (seasonOpen) => set({ seasonOpen }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  setTrack: (track) => set({ track }), setTrackOpen: (trackOpen) => set({ trackOpen }),
}));

const media = (query: string) => ({
  subscribe: (cb: () => void) => { const m = matchMedia(query); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
  get: () => matchMedia(query).matches,
});
export function useMedia(query: string): boolean {
  const m = media(query);
  return useSyncExternalStore(m.subscribe, m.get, () => false);
}
export const useReducedMotion = () => useMedia("(prefers-reduced-motion: reduce)");
