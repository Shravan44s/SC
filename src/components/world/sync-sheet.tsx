"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Button, Loaded, Sheet, StatusPill } from "@/components/ui";
import { call, useApi } from "@/lib/api";
import type { SyncView } from "@/lib/contracts";
import { clock, int } from "@/lib/format";

export function SyncSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const query = useApi<SyncView>(open ? "/api/sync" : null);
  const cache = useQueryClient();
  const run = useMutation({ mutationFn: () => call("/api/sync", { method: "POST" }), onSuccess: () => cache.invalidateQueries() });
  return <Sheet open={open} onOpenChange={onOpenChange} title="Data sources" description="Every source is read only. Nothing is written back.">
    <Loaded query={query}>{(d) => <div className="grid gap-6">
      <div className="flex gap-3 rounded-xl bg-good-soft p-4 text-good"><ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden /><p className="text-sm text-ink"><span className="font-semibold">Kinaxis is read only.</span> {d.modeLabel}</p></div>
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-ink-2">{d.lastSuccessAt ? `Refreshed ${clock(d.lastSuccessAt)}. Next in ${int(d.nextRunInMinutes)} min.` : "Not refreshed yet."}</p>
        {d.canRun && <Button size="sm" onClick={() => run.mutate()} disabled={run.isPending}><RefreshCw className={run.isPending ? "size-4 animate-spin" : "size-4"} aria-hidden />Refresh</Button>}</div>
      {run.error && <p role="alert" className="text-sm text-bad">{run.error.message}</p>}
      <section><h3 className="text-sm font-medium text-ink-2">Kinaxis plans</h3><ul className="mt-1 divide-y divide-line">{d.kinaxis.map((k) => <li key={k.operation} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span>{k.label}<span className="block text-ink-2">{int(k.rows)} rows</span></span><StatusPill status={k.ok ? "good" : "bad"}>{k.ok ? "Read" : "Failed"}</StatusPill></li>)}</ul></section>
      <section><h3 className="text-sm font-medium text-ink-2">Other systems</h3><ul className="mt-1 divide-y divide-line">{d.sources.map((s) => <li key={s.source} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span>{s.source}</span><span className="text-ink-2">{int(s.rows)} rows{s.illustrative && ", illustrative"}</span></li>)}</ul></section>
    </div>}</Loaded>
  </Sheet>;
}
