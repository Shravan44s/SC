"use client";
import dynamic from "next/dynamic";
import { STOPS, type Stop } from "@/lib/places";
import type { ExploreProps } from "./types";

const LOAD = { farms: () => import("./farms"), plant: () => import("./plant"), warehouse: () => import("./warehouse"), factory: () => import("./factory"), markets: () => import("./markets") };
/** One explorer per stop. Each has to name its import itself, or Next cannot tell which file it needs. */
const EXPLORERS: Record<Stop, React.ComponentType<ExploreProps>> = {
  farms: dynamic(() => import("./farms"), { ssr: false }),
  plant: dynamic(() => import("./plant"), { ssr: false }),
  warehouse: dynamic(() => import("./warehouse"), { ssr: false }),
  factory: dynamic(() => import("./factory"), { ssr: false }),
  markets: dynamic(() => import("./markets"), { ssr: false }),
};
/** Fetches the code of every stop that is switched on, so the first one opened does not wait for it. */
export const fetchExplorers = () => Promise.all(STOPS.map((s) => LOAD[s]()));
export default function StopExplorer(p: ExploreProps) {
  const E = EXPLORERS[p.stop];
  return <E key={p.stop} {...p} />;
}
