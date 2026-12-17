"use client";
import { useState, type ReactNode } from "react";
import { pct } from "@/lib/format";
import { FLOW_SHOT, ProcessFlow, type Station } from "./flow";
import { ExplorerShell, type Card, type Modes } from "./shell";
import { SPLIT_NOTE } from "./stations";
import type { Pad } from "./types";

const STATUS_WORD = { good: "On track", warn: "Watch", bad: "Act now", neutral: "No data" } as const;
export const STOCK_OR_PROCESS = (value: string, onChange: (v: string) => void, stock = "Stock"): Modes => ({ value, onChange, options: [{ value: "stock", label: stock }, { value: "process", label: "Process inside" }] });

/** A stop seen from inside: its process line, with the picked machine's figures in the cards. */
export function ProcessView({ eyebrow, title, subtitle, stations, totals, modes, pad, aside, children }: {
  eyebrow: string; title: string; subtitle?: string; stations: Station[] | null; totals: Card[]; modes: Modes; pad: Pad; aside?: ReactNode; children?: ReactNode;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const s = stations?.find((x) => x.id === picked);
  const cards: Card[] = s ? [{ label: "Machine", value: s.name }, { label: "Takes out", value: s.lossPct > 0 ? `${pct(s.lossPct, 2)} ${s.lossLabel}` : s.lossLabel },
    ...(s.stopShare ? [{ label: "Stopped", value: pct(s.stopShare * 100) }] : []), { label: "Status", value: STATUS_WORD[s.status] }] : totals;
  return <ExplorerShell eyebrow={eyebrow} title={s ? s.name : title} subtitle={s ? SPLIT_NOTE : subtitle ?? SPLIT_NOTE} cards={cards} aside={aside} modes={modes} pad={pad}
    levels={[{ crumb: "Process line", hint: picked ? "Pick the same machine again to see the whole line" : "Pick a machine to see what it takes out. Red bins hold the loss", shot: FLOW_SHOT }]}
    depth={0} onDepth={() => setPicked(null)} floor={7.5} ring={4.8}>
    {stations && <ProcessFlow stations={stations} picked={picked} onPick={(id) => setPicked(id === picked ? null : id)} />}
    {children}
  </ExplorerShell>;
}
