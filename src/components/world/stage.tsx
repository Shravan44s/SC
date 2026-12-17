"use client";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { FlatMap } from "@/components/flat/flat-map";
import { can, type Role } from "@/lib/access";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { AgeingView, FactoryView, GenealogyView, JourneyView, OverviewView } from "@/lib/contracts";
import { isStop, pathOf, placeHref, readWhere, withPath, type Place, type Where } from "@/lib/places";
import { traceFrom } from "@/lib/trace";
import { Boundary, useMounted, useView3d } from "@/scenes/shared/scene-frame";
import type { ValleyData } from "@/scenes/valley/types";
import { useMedia, usePrefs } from "@/store/prefs";
import { Panel } from "./panel";
import { ProcessStrip } from "./process-strip";
import { TopBar } from "./top-bar";
import { TraceRibbon } from "./trace-ribbon";
import { TrackFollow, TrackSheet } from "./track";

const loadValley = () => import("@/scenes/valley");
const Globe = dynamic(() => import("./globe"), { ssr: false });
const Valley = dynamic(loadValley, { ssr: false });
const Explorer = dynamic(() => import("@/scenes/explore"), { ssr: false });

/** Moves without a server round trip. Next keeps useSearchParams in step with history. */
function useWhere() {
  const params = useSearchParams();
  const where = useMemo(() => readWhere(params), [params]);
  // Picking another item drops the deeper choice, unless the caller set a new one with it.
  // `replace` swaps the current history entry, so a redirect (an old link moved onto its new path) never traps Back.
  const go = useCallback((next: Partial<Where>, opts?: { replace?: boolean }) => {
    const changed = next.at !== where.at || next.item !== where.item;
    const href = placeHref(changed && next.sub === where.sub ? { ...next, sub: null } : next);
    if (opts?.replace) window.history.replaceState(null, "", href); else window.history.pushState(null, "", href);
  }, [where]);
  return { where, go };
}

/** The whole application: one view you drill into. World, valley, stop, item. */
export function Stage({ role }: { role: Role }) {
  const { where, go } = useWhere();
  const { at, item, trace } = where;
  const mounted = useMounted();
  const view3d = useView3d();
  const { assistantOpen, setAssistantOpen } = usePrefs();
  const phone = useMedia("(width < 768px)");
  const overview = useApi<OverviewView>("/api/overview");
  const ready = !!overview.data;
  // Everything the valley needs is small, so it is fetched as soon as the first paint is done.
  const journey = useApi<JourneyView>(ready && can(role, "journey") ? "/api/journey" : null);
  const ageing = useApi<AgeingView>(ready && can(role, "ageing") ? "/api/ageing" : null);
  const factory = useApi<FactoryView>(ready && can(role, "factory") ? "/api/factory?days=30" : null);
  const graph = useApi<GenealogyView>(trace && can(role, "genealogy") ? "/api/genealogy" : null);
  const data = useMemo<ValleyData>(() => ({ sites: overview.data?.network.sites ?? [], stages: journey.data?.stages ?? null, lots: ageing.data?.lots ?? null, lines: factory.data?.lines ?? null }), [overview.data, journey.data, ageing.data, factory.data]);
  const lit = useMemo(() => (trace && graph.data ? traceFrom(graph.data.links, trace).nodes : null), [trace, graph.data]);

  // Build the valley behind the globe while the user looks at it, so entering is instant.
  const [warm, setWarm] = useState(false);
  const inside = at !== "world";
  useEffect(() => {
    if (inside || warm || !ready) return;
    const t = setTimeout(() => { void loadValley().then(() => setWarm(true)); }, 900);
    return () => clearTimeout(t);
  }, [inside, warm, ready]);
  const [globeGone, setGlobeGone] = useState(inside);
  useEffect(() => { const t = setTimeout(() => setGlobeGone(inside), inside ? 700 : 0); return () => clearTimeout(t); }, [inside]);

  // Going from the world into the valley always plays the dive, whichever button starts it.
  const [dive, setDive] = useState(false);
  const enter = useCallback(() => { setDive(false); go({ at: "valley" }); }, [go]);
  const drill = useCallback((next: Partial<Where>) => { if (at === "world" && next.at === "valley" && !next.trace) setDive(true); else go(next); }, [at, go]);
  const onGo = useCallback((p: Place) => go({ at: p }), [go]);
  const onItem = useCallback((id: string | null) => go({ ...where, item: id }), [go, where]);
  // Measured, not guessed: the 3D view frames its subject in whatever the panels leave free.
  const panel = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState({ right: 0, bottom: 0, top: 56 });
  useEffect(() => {
    const read = () => {
      const r = panel.current?.getBoundingClientRect(), f = foot.current?.getBoundingClientRect();
      const next = { top: 56, right: !phone && r && r.width ? Math.round(innerWidth - r.left) : 0, bottom: Math.round(Math.max(f && f.height ? innerHeight - f.top : 0, phone && r && r.height ? innerHeight - r.top : 0)) };
      setPad((old) => (old.right === next.right && Math.abs(old.bottom - next.bottom) < 24 ? old : next));
    };
    const ro = new ResizeObserver(read);
    if (panel.current) ro.observe(panel.current);
    if (foot.current) ro.observe(foot.current);
    ro.observe(document.documentElement);
    read();
    return () => ro.disconnect();
  }, [phone, at, trace, mounted]);

  const stop = isStop(at) ? at : null;
  const props = { at: inside ? at : ("valley" as const), item, onGo, onItem, trace: lit, data, pad };
  // Each stop opens on its own canvas. The valley camera first flies into the site under it, so the change reads as one
  // move, then the valley stops drawing until you come back out.
  const [covered, setCovered] = useState(!!stop);
  useEffect(() => { const t = setTimeout(() => setCovered(!!stop), stop ? 1900 : 0); return () => clearTimeout(t); }, [stop]);
  const valley = { ...props, item: null, paused: covered && !!stop };
  const drillTo = useCallback((path: string[], opts?: { replace?: boolean }) => go(withPath(where, path), opts), [go, where]);
  const tracks = can(role, "genealogy");
  const ribbon = trace && can(role, "genealogy") ? <TraceRibbon graph={graph} trace={trace} onTrace={(t) => go({ ...where, trace: t })} /> : null;
  return <div className="relative isolate h-dvh overflow-hidden bg-bg">
    <a href="#panel" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3">Skip to figures</a>
    {mounted && <div role="group" aria-label="Map of the leaf supply chain. The same places and figures are in the panels." className="absolute inset-0">
      {view3d.show3d ? <>
        {(inside || warm) && <div className={cn("absolute inset-0 transition-[opacity,transform,filter] duration-700 ease-out", !inside && "pointer-events-none opacity-0", stop && "dive-past pointer-events-none")} aria-hidden={!inside || !!stop}><Boundary onFail={view3d.fail}><Valley {...valley} /></Boundary></div>}
        {stop && <div key={stop} className="stop-in absolute inset-0"><Boundary onFail={view3d.fail}><Explorer stop={stop} path={pathOf(where)} go={drillTo} role={role} data={data} pad={pad} /></Boundary></div>}
      </> : inside && <FlatMap {...props} />}
      {(!inside || !globeGone) && overview.data && <div className={cn("absolute inset-0 transition-opacity duration-700", inside && "pointer-events-none opacity-0")}><Globe network={overview.data.network} pad={pad} flat={!view3d.show3d} dive={dive} onEnter={enter} /></div>}
    </div>}
    <TopBar role={role} where={where} go={go} view3d={view3d} itemName={data.sites.find((s) => s.id === item)?.name ?? data.lines?.find((l) => l.id === item)?.name ?? item} />
    <div ref={panel} id="panel" tabIndex={-1} className={cn("pointer-events-none absolute z-10 outline-none max-md:inset-x-0 max-md:bottom-0 md:bottom-4 md:right-4 md:top-18", isStop(at) ? "md:w-[25rem] xl:w-[28rem]" : "md:w-[21rem] xl:w-[23rem]")}>
      {ribbon ? phone && ribbon : <Panel role={role} where={where} go={drill} overview={overview} data={data} />}
    </div>
    <div ref={foot} className={cn("pointer-events-none absolute z-10 max-md:hidden md:bottom-4 md:left-4", ribbon ? "md:right-4" : isStop(at) ? "md:right-[27rem] xl:right-[30rem]" : "md:right-[23rem] xl:right-[25rem]")}>
      <div className="grid gap-2">{tracks && !phone && <TrackFollow go={go} />}{!phone && ribbon ? ribbon : inside && <ProcessStrip at={at} data={data} onGo={onGo} />}</div>
    </div>
    {tracks && phone && <div className="pointer-events-none absolute inset-x-2 top-16 z-20"><TrackFollow go={go} /></div>}
    <AssistantPanel open={assistantOpen} onOpenChange={setAssistantOpen} />
    {tracks && <TrackSheet go={go} />}
  </div>;
}
