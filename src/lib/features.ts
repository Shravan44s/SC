/** Every stop the app knows, in the order leaf moves through them. */
export const ALL_STOPS = ["farms", "plant", "warehouse", "factory", "markets"] as const;
export type Stop = (typeof ALL_STOPS)[number];

/**
 * Stops switched off for now. Their code and data stay, but nothing in the app shows or serves them.
 * Set NEXT_PUBLIC_DISABLED_STOPS to change it, e.g. "factory"; an empty value switches everything on.
 * It is read at build time, so restart `npm run dev` or rebuild after a change.
 */
const OFF = new Set((process.env.NEXT_PUBLIC_DISABLED_STOPS ?? "factory,markets").split(",").map((s) => s.trim()).filter(Boolean));
export const stopOn = (s: Stop) => !OFF.has(s);
