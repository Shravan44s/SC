"use client";
import dynamic from "next/dynamic";
import type { Stop } from "@/lib/places";
import type { ExploreProps } from "./types";

/** One explorer per stop, each loaded only when you go there. */
const EXPLORERS: Record<Stop, React.ComponentType<ExploreProps>> = {
  farms: dynamic(() => import("./farms"), { ssr: false }),
  plant: dynamic(() => import("./plant"), { ssr: false }),
  warehouse: dynamic(() => import("./warehouse"), { ssr: false }),
  factory: dynamic(() => import("./factory"), { ssr: false }),
  markets: dynamic(() => import("./markets"), { ssr: false }),
};
export default function StopExplorer(p: ExploreProps) {
  const E = EXPLORERS[p.stop];
  return <E key={p.stop} {...p} />;
}
