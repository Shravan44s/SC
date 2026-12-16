"use client";
import { useMemo } from "react";
import { usePrefs } from "@/store/prefs";

const NAMES = ["bg", "surface", "surface-2", "line", "line-strong", "ink", "ink-2", "ink-3", "accent", "accent-soft", "good", "warn", "bad", "good-mark", "warn-mark", "bad-mark",
  "series-1", "series-2", "series-3", "leaf", "leaf-deep", "scene-bg", "scene-ground", "scene-grid", "scene-structure", "scene-machine", "scene-light", "scene-fill", "ocean", "land", "land-edge"] as const;
export type TokenName = (typeof NAMES)[number];
export type Tokens = Record<TokenName, string> & { dark: boolean };

/** Current theme colours as plain strings, for canvas charts and three.js. Updates when the theme changes. */
export function useTokens(): Tokens {
  const theme = usePrefs((s) => s.theme);
  return useMemo(() => {
    const style = typeof document === "undefined" ? null : getComputedStyle(document.documentElement);
    const out = { dark: theme === "dark" } as Tokens;
    for (const n of NAMES) out[n] = style?.getPropertyValue(`--${n}`).trim() || "#888888";
    return out;
  }, [theme]);
}
