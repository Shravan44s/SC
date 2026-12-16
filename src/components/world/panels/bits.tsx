"use client";
import { ChevronDown, Waypoints } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, Skeleton, Sources } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Source, Status } from "@/lib/contracts";

export const mark = (s: Status) => ({ good: "bg-good-mark", warn: "bg-warn-mark", bad: "bg-bad-mark", neutral: "bg-line-strong" })[s];
export const Dot = ({ status, className }: { status: Status; className?: string }) => <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", mark(status), className)} />;
/** The one thing this panel says. */
export function Lead({ children, sub }: { children: ReactNode; sub?: ReactNode }) { return <div><p className="text-pretty text-lg font-semibold leading-snug">{children}</p>{sub && <p className="mt-1 text-pretty text-sm text-ink-2">{sub}</p>}</div>; }
export function Section({ title, children }: { title: string; children: ReactNode }) { return <section><h2 className="mb-2 text-sm font-medium text-ink-2">{title}</h2>{children}</section>; }
/** Keeps what is on track out of the way until asked for. */
export function More({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control text-left text-sm font-medium text-ink-2 hover:text-ink md:min-h-9">{label}<ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden /></button>{open && <div className="pt-2">{children}</div>}</div>;
}
export const TraceButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <Button size="sm" onClick={onClick}><Waypoints className="size-4" aria-hidden />{children}</Button>;
/** Loading and error handling, then content with its sources at the foot. */
export function Body<T extends { sources: Source[] }>({ query, children }: { query: { data: T | undefined; error: Error | null; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (query.data) return <div className="grid gap-5">{children(query.data)}<Sources sources={query.data.sources} /></div>;
  if (query.error) return <div role="alert" className="grid justify-items-start gap-3"><p>{query.error.message}</p><Button size="sm" onClick={() => query.refetch()}>Try again</Button></div>;
  return <div role="status" aria-label="Loading" className="grid gap-3"><Skeleton className="h-12" /><Skeleton className="h-56" /></div>;
}
/** A value against a limit or target. Ticks carry their own label in the row text. */
export function Meter({ value, max, status, ticks = [], className }: { value: number; max: number; status: Status; ticks?: number[]; className?: string }) {
  const at = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return <div aria-hidden className={cn("relative h-2.5 rounded-full bg-line", className)}><div className={cn("h-full rounded-full", mark(status))} style={{ width: at(value) }} />{ticks.map((t, i) => <span key={i} className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: at(t) }} />)}</div>;
}
