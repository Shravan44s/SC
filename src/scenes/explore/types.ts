import type { Role } from "@/lib/access";
import type { Stop } from "@/lib/places";
import type { ValleyData } from "@/scenes/valley/types";

/** Pixels along each edge that panels cover. */
export interface Pad { right: number; bottom: number; top: number }

/**
 * What every stop explorer receives. `path` is the drill path below the stop, from the URL:
 * [] is the stop itself, [item] one level down, [item, sub] two, [item, sub, deep] three, and so on.
 * Ids are the explorer's own (a line id, a lot id, "case-3"). Call `go` with the whole new path.
 * Pass `{ replace: true }` to swap the current history entry instead of adding one, for redirects that Back should skip.
 */
export interface GoOptions { replace?: boolean }
export interface ExploreProps {
  stop: Stop; path: string[]; go: (path: string[], opts?: GoOptions) => void;
  role: Role; data: ValleyData; pad: Pad;
}
