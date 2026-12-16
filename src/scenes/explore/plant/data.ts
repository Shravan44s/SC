"use client";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { call } from "@/lib/api";
import type { JourneyStage, JourneyView } from "@/lib/contracts";
import type { V3 } from "../kit";

/** One processed lot as it stands in the plant's dispatch row. */
export interface LotRow { id: string; label: string; packedKg: number; lossPct: number; quality: number; slot: V3; layers: number }

/** Carton footprint and step, in scene units. */
export const CARTON = { w: 0.8, h: 0.28, step: 0.29 } as const;
/** Pallet deck height: cartons start here. */
export const PALLET = 0.11;
/** Height of a lot's stack, pallet included. */
export const stackTop = (layers: number) => PALLET + layers * CARTON.step;
/** Bar height per percentage point lost. */
export const BAR_PER_PCT = 0.04;
const COLS = 6, DX = 1.15, DZ = 1.6;

/** URL id for a stage: its name in lower case, which never holds a "/". */
export const stageId = (s: JourneyStage) => s.name.toLowerCase();

/**
 * Every lot's own journey, so each stack can carry its own threshing loss. Same query keys as useApi,
 * so the panel and the drilled-in lot read from the same cache.
 */
export function useLotRows(lots: JourneyView["lots"] | undefined) {
  const queries = useQueries({
    queries: (lots ?? []).map((l) => {
      const path = `/api/journey?lot=${l.id}`;
      return { queryKey: [path], queryFn: () => call<JourneyView>(path), staleTime: 60_000 };
    }),
  });
  const views = queries.map((q) => q.data);
  const key = views.map((v) => (v ? v.lot : "-")).join();
  return useMemo<LotRow[]>(() => {
    if (!lots) return [];
    const packed = lots.map((_, i) => views[i]?.stages.find((s) => s.name === "Threshing")?.outputKg ?? 0), max = Math.max(1, ...packed);
    const rows = Math.ceil(lots.length / COLS);
    return lots.map((l, i) => {
      const th = views[i]?.stages.find((s) => s.name === "Threshing");
      const col = i % COLS, row = Math.floor(i / COLS), inRow = Math.min(COLS, lots.length - row * COLS);
      return {
        id: l.id, label: l.label, packedKg: packed[i]!, lossPct: th?.lossPct ?? 0, quality: th?.quality ?? 0,
        slot: [(col - (inRow - 1) / 2) * DX, 0, (row - (rows - 1) / 2) * DZ] as const,
        // Stack height follows packed weight, so the big lots read as big at a glance.
        layers: th ? Math.max(1, Math.min(5, Math.round((packed[i]! / max) * 5))) : 1,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lots, key]);
}
