"use client";
import { PanelRightOpen } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { LeafLoader } from "@/components/ui/leaf";
import { can, type Role } from "@/lib/access";
import { Button } from "@/components/ui";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { AgeingView, FactoryView, GenealogyView, JourneyView, OverviewView } from "@/lib/contracts";
import { isStop, pathOf, placeHref, readWhere, withPath, type Place, type Stop, type Where } from "@/lib/places";
import { traceFrom } from "@/lib/trace";
import { Boundary, useMounted, useView3d } from "@/scenes/shared/scene-frame";
import type { ValleyData } from "@/scenes/valley/types";
import { useMedia, usePrefs, useReducedMotion } from "@/store/prefs";
import { ExitStop, StopDrawn } from "./exit";
import { Panel } from "./panel";
import { ProcessStrip } from "./process-strip";
import { TopBar } from "./top-bar";
import { TraceSteps } from "./trace-steps";
import { TrackBar, TrackSheet } from "./track";

const loadValley = () => import("@/scenes/valley");
const Globe = dynamic(() => import("./globe"), { ssr: false });
const Valley = dynamic(loadValley, { ssr: false });
const loadExplorer = () => import("@/scenes/explore");
const Explorer = dynamic(loadExplorer, { ssr: false });
const NO_PATH: string[] = [];
/** Until the hall has closed over the valley (its delay and fade, below), for one stop to make way for the next, and for a stop to close. */
const FLY_IN_MS = 1070, SWAP_MS = 260, CLOSE_MS = 400;

/** Moves without a server round trip. Next keeps useSearchParams in step with history. */
function useWhere() {
  const params = useSearchParams();
  const where = useMemo(() => readWhere(params), [params]);
  // Picking another item drops the deeper choice, unless the caller set a new one with it.
  // `replace` swaps the current history entry, so a redirect (an old link moved onto its new path) never traps Back.
  const go = useCallback((next: Partial<Where>, opts?: { replace?: boolean }) => {
    const changed = next.at !== where.at || next.item !== where.item;
    const href = placeHref(changed && next.sub === where.sub ? { ...next, sub: null } : next);
    // A link to figures opens the panel they are in.
    if (next.view && next.view !== where.view) usePrefs.getState().setPanelOpen(true);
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
  const { assistantOpen, setAssistantOpen, panelOpen, setPanelOpen } = usePrefs();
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
  // The loader covers everything until the first scene is drawn. It gives up after a while, so a slow part never locks anyone out.
  const [booted, setBooted] = useState(false), [loaderGone, setLoaderGone] = useState(false);
  const boot = useCallback(() => setBooted(true), []);
  useEffect(() => { const t = setTimeout(boot, 12_000); return () => clearTimeout(t); }, [boot]);
  const loading = view3d.show3d && !overview.error && !(booted && ready);
  useEffect(() => {
    if (inside || warm || !ready) return;
    const t = setTimeout(() => { void loadValley().then(() => setWarm(true)); }, 900);
    return () => clearTimeout(t);
  }, [inside, warm, ready]);
  // Fetch the interiors while the valley is on show, so the first one opens on time.
  useEffect(() => { if (at !== "valley") return; const t = setTimeout(() => void loadExplorer().then((m) => m.fetchExplorers()), 1500); return () => clearTimeout(t); }, [at]);
  const [globeGone, setGlobeGone] = useState(inside);
  useEffect(() => { const t = setTimeout(() => setGlobeGone(inside), inside ? 700 : 0); return () => clearTimeout(t); }, [inside]);

  // Going from the world into the valley always plays the dive, whichever button starts it.
  const [dive, setDive] = useState(false);
  const enter = useCallback(() => { setDive(false); go({ at: "valley" }); }, [go]);
  const drill = useCallback((next: Partial<Where>) => { if (at === "world" && next.at === "valley" && !next.trace) setDive(true); else go(next); }, [at, go]);
  const onGo = useCallback((p: Place) => go({ at: p }), [go]);
  const exit = useCallback(() => go({ at: "valley" }), [go]);
  const tracking = usePrefs((s) => s.track !== null);
  const onItem = useCallback((id: string | null) => go({ ...where, item: id }), [go, where]);
  // Phones keep the panel: there it is the bottom sheet, not a sidebar.
  const shut = !panelOpen && !phone;
  // Measured, not guessed: the 3D view frames its subject in whatever the panels leave free.
  const panel = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState({ right: 0, bottom: 0, top: 72 });
  useEffect(() => {
    const read = () => {
      const r = panel.current?.getBoundingClientRect(), f = foot.current?.getBoundingClientRect();
      const next = { top: 72, right: !phone && !shut && r && r.width ? Math.round(innerWidth - r.left) : 0, bottom: Math.round(Math.max(f && f.height ? innerHeight - f.top : 0, phone && r && r.height ? innerHeight - r.top : 0)) };
      setPad((old) => (old.right === next.right && Math.abs(old.bottom - next.bottom) < 24 ? old : next));
    };
    const ro = new ResizeObserver(read);
    if (panel.current) ro.observe(panel.current);
    if (foot.current) ro.observe(foot.current);
    ro.observe(document.documentElement);
    read();
    return () => ro.disconnect();
  }, [phone, shut, at, trace, mounted]);

  const stop = isStop(at) ? at : null;
  const props = { at: inside ? at : ("valley" as const), item, onGo, onItem, trace: lit, data, pad };
  // Each stop opens on its own canvas. The valley camera flies into the site under it, then the valley stops drawing until you
  // move on. Going from one stop to the next wakes it for the trip.
  const [covered, setCovered] = useState(stop);
  useEffect(() => { const t = setTimeout(() => setCovered(stop), stop ? 2100 : 0); return () => clearTimeout(t); }, [stop]);
  const valley = { ...props, item: null, paused: !!stop && covered === stop };
  // Building an interior holds the page up for a moment, so it waits until nothing on screen is moving: the valley camera flies in, the
  // hall's plain background closes over it (`hall` below), and only then is the interior built, unseen, and faded in. The stop you leave
  // stays up just long enough to close.
  const still = useReducedMotion();
  const [shown, setShown] = useState(stop), [ready3d, setReady3d] = useState<Stop | null>(null);
  useEffect(() => {
    if (shown === stop) return;
    const t = setTimeout(() => { setReady3d(null); setShown(stop); }, still ? 0 : !stop ? CLOSE_MS : shown ? SWAP_MS : FLY_IN_MS);
    return () => clearTimeout(t);
  }, [stop, shown, still]);
  const drawn = useCallback(() => { setReady3d(shown); setBooted(true); }, [shown]);

  const drillTo = useCallback((path: string[], opts?: { replace?: boolean }) => go(withPath(where, path), opts), [go, where]);
  const tracks = can(role, "genealogy");
  const ribbon = trace && can(role, "genealogy") ? <TraceSteps graph={graph} trace={trace} onTrace={(t) => go({ ...where, trace: t })} /> : null;
  return <div className="relative isolate h-dvh overflow-hidden bg-bg">
    <a href="#panel" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3">Skip to figures</a>
    {mounted && <div role="group" aria-label="Scene of the leaf supply chain. The same places and figures are in the panels." className="absolute inset-0">
      {view3d.show3d ? <>
        {(inside || warm) && <div className={cn("absolute inset-0 transition-opacity duration-700 ease-out", !inside && "pointer-events-none opacity-0", stop && "pointer-events-none")} aria-hidden={!inside || !!stop}><Boundary onFail={view3d.fail}><Valley {...valley} onReady={at === "valley" ? boot : undefined} /></Boundary></div>}
        {inside && <div aria-hidden className={cn("hall pointer-events-none absolute inset-0 transition-opacity ease-in-out", stop ? "delay-[650ms] duration-[400ms]" : "opacity-0 duration-[400ms]")} />}
        {shown && inside && <div key={shown} inert={stop !== shown} aria-hidden={stop !== shown} className={cn("absolute inset-0", stop !== shown ? "stop-close pointer-events-none" : ready3d === shown ? "stop-open" : "opacity-0")}>
          <Boundary onFail={view3d.fail}><ExitStop value={exit}><StopDrawn value={drawn}><Explorer stop={shown} path={stop === shown ? pathOf(where) : NO_PATH} go={drillTo} role={role} data={data} pad={pad} /></StopDrawn></ExitStop></Boundary>
        </div>}
      </> : inside && <p role="status" className="absolute left-4 top-24 max-w-sm text-sm text-ink-2 md:left-5">{view3d.why} All the figures are in the panel.</p>}
      {(!inside || !globeGone) && overview.data && <div className={cn("absolute inset-0 transition-opacity duration-700", inside && "pointer-events-none opacity-0")}><Globe network={overview.data.network} pad={pad} dive={dive} onEnter={enter} onReady={boot} /></div>}
    </div>}
    <TopBar role={role} where={where} go={go} itemName={data.sites.find((s) => s.id === item)?.name ?? data.lines?.find((l) => l.id === item)?.name ?? item} />
    <div ref={panel} id="panel" tabIndex={-1} className={cn("pointer-events-none absolute z-10 outline-none max-md:inset-x-0 max-md:bottom-0 md:bottom-3 md:right-3 md:top-20", shut ? "md:w-0" : isStop(at) ? "md:w-[25rem] xl:w-[28rem]" : "md:w-[21rem] xl:w-[23rem]")}>
      {ribbon ? phone && ribbon : !shut && <Panel role={role} where={where} go={drill} overview={overview} data={data} />}
      {!ribbon && shut && <Button variant="glass" onClick={() => setPanelOpen(true)} aria-label="Show the side panel" className="pointer-events-auto absolute bottom-0 right-0"><PanelRightOpen className="size-4" aria-hidden />Details</Button>}
    </div>
    <div ref={foot} className={cn("pointer-events-none absolute z-10 max-md:hidden md:bottom-3 md:left-3", ribbon || shut ? "md:right-4" : isStop(at) ? "md:right-[27rem] xl:right-[30rem]" : "md:right-[23rem] xl:right-[25rem]")}>
      <div className="grid gap-2">{/* One at a time: a trace stands in for the Track bar while it is open. */}{tracks && !phone && !ribbon && <TrackBar go={go} />}{!phone && ribbon ? ribbon : inside && !(tracks && tracking && !phone) && <ProcessStrip at={at} onGo={onGo} />}</div>
    </div>
    {tracks && phone && !ribbon && <div className="pointer-events-none absolute inset-x-2 top-20 z-20"><TrackBar go={go} /></div>}
    <AssistantPanel open={assistantOpen} onOpenChange={setAssistantOpen} />
    {tracks && <TrackSheet where={where} go={go} />}
    {!loaderGone && <div onTransitionEnd={(e) => { if (e.target === e.currentTarget) setLoaderGone(true); }} className={cn("absolute inset-0 z-40 grid place-items-center bg-bg transition-opacity duration-500 ease-out", !loading && "loader-done pointer-events-none opacity-0")}><LeafLoader label={loading ? "Loading" : "Ready"} /></div>}
  </div>;
}
