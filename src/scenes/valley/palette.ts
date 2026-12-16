"use client";
import { useMemo } from "react";
import { usePrefs } from "@/store/prefs";

/** Natural colours for the landscape: daylight in the light theme, dusk with lit windows in the dark one. */
const DAY = {
  night: false, sky: "#a9cbe8", horizon: "#e4edf2", sun: "#fff1d6", sunPower: 3.1, skyFill: "#bcd7f2", groundFill: "#7d8a55", fillPower: 1.05,
  grass: "#7f9b52", grassDry: "#a9ab63", soil: "#8a6444", forest: "#3f6138", hill: "#6d8a56", road: "#6f7073", roadLine: "#e9e4d4", yard: "#b9b5aa", water: "#5f93ad",
  crop: "#5f8f3a", cropLight: "#86ad4c", cured: "#b07a35", curedDeep: "#7d4f22", bark: "#6b5138",
  wall: "#e9e6de", wallAlt: "#c9ced2", roof: "#8e979f", roofRed: "#a35a42", trim: "#4b5660", concrete: "#c4c1b8", brick: "#b27858", glass: "#7fa3b8", steel: "#a9b1b8", machine: "#dfe4e6", accent: "#2f55d4", truck: "#f4f4f1", timber: "#9a7750",
  windowGlow: "#ffd9a0", windowPower: 0, trail: "#ff9a2e",
};
export type Palette = typeof DAY;
const DUSK: Palette = {
  ...DAY, night: true, sky: "#16243c", horizon: "#5c5468", sun: "#ffc08a", sunPower: 2.2, skyFill: "#5a78ac", groundFill: "#2b3028", fillPower: 1.7,
  grass: "#4b6140", grassDry: "#6a6b48", soil: "#553f31", forest: "#263f2e", hill: "#3b5040", road: "#3c3f47", roadLine: "#a39c86", yard: "#6a6a6e", water: "#2f5069",
  crop: "#45702f", cropLight: "#5f863c", cured: "#a5712f", curedDeep: "#6c441d",
  wall: "#b5b5b8", wallAlt: "#8e969f", roof: "#59626d", roofRed: "#7c4536", trim: "#323a44", concrete: "#7f8085", brick: "#86594a", glass: "#3f5a70", steel: "#7c858e", machine: "#b3bac1", accent: "#86a4ff", truck: "#c9cbce", timber: "#6f573d",
  windowPower: 1.6, trail: "#ffad4a",
};
export function usePalette(): Palette { const dark = usePrefs((s) => s.theme === "dark"); return useMemo(() => (dark ? DUSK : DAY), [dark]); }
