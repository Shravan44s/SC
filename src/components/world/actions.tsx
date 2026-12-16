"use client";
import { Check, MapPin, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button, Loaded, Sheet, Sources, StatusPill } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ActionArea, ActionBoardView, BoardAction } from "@/lib/contracts";
import { dayYear, usd } from "@/lib/format";
import type { Where } from "@/lib/places";

const DONE_KEY = "leaf-to-line:actions-done";
const AREA: Record<ActionArea, string> = { ageing: "Ageing", waste: "Waste", materials: "Materials", cover: "Leaf cover" };
const readDone = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };

function Row({ a, done, onToggle, onShow }: { a: BoardAction; done: boolean; onToggle: () => void; onShow: () => void }) {
  return <li className={cn("grid gap-2 py-4", done && "opacity-60")}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-xs text-ink-2">{AREA[a.area]}{a.due && <> · by {dayYear(a.due)}</>}</p>
        <p className={cn("font-semibold", done && "line-through")}>{a.title}</p></div>
      <p className="shrink-0 text-right"><span className="block text-lg font-semibold tabular-nums">{usd(a.valueUsd)}</span>{!done && <StatusPill status={a.status}>{a.status === "bad" ? "Act now" : "Soon"}</StatusPill>}</p>
    </div>
    <p className="text-pretty text-sm">{a.step}</p>
    <p className="text-pretty text-sm text-ink-2">{a.why}. {a.basis}.</p>
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant={done ? "ghost" : "secondary"} onClick={onToggle} aria-pressed={done}>{done ? <><RotateCcw className="size-4" aria-hidden />Reopen</> : <><Check className="size-4" aria-hidden />Mark done</>}</Button>
      <Button size="sm" variant="ghost" onClick={onShow}><MapPin className="size-4" aria-hidden />Show me</Button>
    </div>
  </li>;
}

/** Everything worth doing, across stops, ranked by the money it protects. Done marks stay on this device. */
export function ActionsSheet({ open, onOpenChange, go }: { open: boolean; onOpenChange: (v: boolean) => void; go: (w: Partial<Where>) => void }) {
  const query = useApi<ActionBoardView>(open ? "/api/actions" : null);
  const [done, setDone] = useState<string[]>(() => (typeof window === "undefined" ? [] : readDone()));
  const toggle = (id: string) => setDone((d) => { const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id]; try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* private mode */ } return next; });
  const show = (a: BoardAction) => { onOpenChange(false); go({ at: a.place.at, view: a.place.view, item: a.place.path[0] ?? null, sub: a.place.path.length > 1 ? a.place.path.slice(1).join("/") : null, trace: null }); };
  return <Sheet open={open} onOpenChange={onOpenChange} wide title="Action board" description="Ranked by the money each action protects or recovers. Done marks are kept on this device.">
    <Loaded query={query}>{(d) => {
      const openOnes = d.actions.filter((a) => !done.includes(a.id)), closed = d.actions.filter((a) => done.includes(a.id));
      return <div className="grid gap-4">
        <p className="text-lg font-semibold">{openOnes.length ? `${openOnes.length} open, worth ${usd(openOnes.reduce((s, a) => s + a.valueUsd, 0))}` : "Nothing open"}</p>
        <ol className="divide-y divide-line">{openOnes.map((a) => <Row key={a.id} a={a} done={false} onToggle={() => toggle(a.id)} onShow={() => show(a)} />)}</ol>
        {closed.length > 0 && <section><h3 className="text-sm font-medium text-ink-2">Done</h3><ol className="divide-y divide-line">{closed.map((a) => <Row key={a.id} a={a} done onToggle={() => toggle(a.id)} onShow={() => show(a)} />)}</ol></section>}
        <Sources sources={d.sources} />
      </div>;
    }}</Loaded>
  </Sheet>;
}
