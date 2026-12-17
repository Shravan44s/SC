import type { JourneyStage, LineView, LotAgeing, NetworkSite } from "@/lib/contracts";
import type { Place, Stop } from "@/lib/places";

/** Null means still loading, or this role may not see it. Draw the place anyway, without figures. */
export interface ValleyData { sites: NetworkSite[]; stages: JourneyStage[] | null; lots: LotAgeing[] | null; lines: LineView[] | null }
export interface ValleyProps {
  at: Exclude<Place, "world">; item: string | null; onGo: (p: Place) => void; onItem: (id: string | null) => void;
  /** Ids (clusters, lots, blend) on the lit trail, or null when nothing is traced. */
  trace: ReadonlySet<string> | null; data: ValleyData;
  /** Pixels covered by panels, so the subject is framed in what is left. */
  pad: { right: number; bottom: number; top: number };
  /** Called once the whole valley is built and drawn. */
  onReady?: () => void;
  /** Covered by a stop explorer: stop drawing. */
  paused?: boolean;
}
/** Every stop draws itself around its own origin (0,0,0), ground at y = 0, front facing +z. */
export interface StopProps {
  /** The camera is at this stop: open the roof, mount the interior, show item labels. */
  active: boolean;
  /** Item ids: farms C1 C2 C3; warehouse LOT-nn; factory L1 L2 L3; markets MK-S MK-SE MK-NE. Plant has none. */
  item: string | null; onItem: (id: string | null) => void; trace: ReadonlySet<string> | null; data: ValleyData;
}
export type { Stop };
