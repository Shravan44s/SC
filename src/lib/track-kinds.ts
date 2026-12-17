import type { TrackKind } from "./contracts";

/** What each kind of item is called, for search results and headings. */
export const TRACK_KIND_LABEL: Record<TrackKind, string> = {
  farmer: "Farmer", bale: "Bale card", green: "Green lot", processed: "Processed lot", batch: "Blend batch", sku: "Brand (SKU)",
};
/** Guesses the kind from an id's shape. Null when it fits none. */
export function kindOfId(id: string): TrackKind | null {
  if (/^F-\d{3}$/.test(id)) return "farmer";
  if (/^BC-\d{4}$/.test(id)) return "bale";
  if (/^B-\d{6}-L\d$/.test(id)) return "batch";
  if (/^LOT-\d{2,4}$/.test(id)) return "processed";
  if (/^[A-Z]\d$/.test(id)) return "sku";
  return null;
}
