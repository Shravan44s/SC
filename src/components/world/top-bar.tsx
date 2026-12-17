"use client";
import { Box, ChevronRight, ListChecks, Database, LogOut, Map as MapIcon, MessageSquareText, MoreHorizontal, Moon, Route, Sun } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { ROLE_INFO, can, type Role } from "@/lib/access";
import { cn } from "@/lib/cn";
import { STOP_INFO, isStop, type Where } from "@/lib/places";
import type { useView3d } from "@/scenes/shared/scene-frame";
import { usePrefs } from "@/store/prefs";
import { ActionsSheet } from "./actions";
import { SyncSheet } from "./sync-sheet";

const itemCls = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-surface-2 md:min-h-10";

/** Where you are, and the few things that are not places. */
export function TopBar({ role, where, go, view3d, itemName }: { role: Role; where: Where; go: (w: Partial<Where>) => void; view3d: ReturnType<typeof useView3d>; itemName: string | null }) {
  const { theme, setTheme, followSystem, setAssistantOpen, setTrackOpen } = usePrefs();
  const [sync, setSync] = useState(false);
  const [actions, setActions] = useState(false);
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: dark)"); const on = () => followSystem(m.matches ? "dark" : "light"); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, [followSystem]);
  const signOut = async () => { await fetch("/api/session", { method: "DELETE" }); location.assign(new URL("/signin", location.origin)); };
  const { at, item } = where;
  const crumbs: { label: string; to: Partial<Where> }[] = [{ label: "World", to: {} }];
  if (at !== "world") crumbs.push({ label: "Brazil", to: { at: "valley" } });
  if (isStop(at)) crumbs.push({ label: STOP_INFO[at].label, to: { at } });
  if (isStop(at) && item) crumbs.push({ label: itemName ?? item, to: where });
  return <header className="glass absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-1 rounded-none border-x-0 border-t-0 px-2 sm:px-4">
    <button type="button" onClick={() => go({})} aria-label="Leaf to Line, back to the world view" className="flex min-h-11 items-center gap-2 rounded-control px-1.5 font-semibold tracking-tight">
      <svg viewBox="0 0 24 24" className="size-6 text-leaf" aria-hidden><path fill="currentColor" d="M20.5 3.500C11 3 4 8.500 4 16c0 1.300.2 2.500.6 3.600C6.800 14.500 10.500 11 16 8.500c-4.700 3.400-7.900 7.200-9.600 12 .9.300 1.900.5 3 .5 8 0 11.600-7.500 11.100-17.500Z" /></svg><span className="max-lg:hidden">Leaf to Line</span></button>
    <nav aria-label="Where you are" className="min-w-0 flex-1"><ol className="flex min-w-0 items-center text-sm">{crumbs.map((c, i) => { const last = i === crumbs.length - 1; return <li key={c.label} className={cn("flex min-w-0 items-center", !last && "shrink-0 max-sm:hidden")}>
      {i > 0 && <ChevronRight className="size-4 shrink-0 text-ink-3 max-sm:hidden" aria-hidden />}
      <button type="button" onClick={() => go(c.to)} aria-current={last ? "page" : undefined} className={cn("min-h-11 truncate rounded-control px-2", last ? "font-semibold" : "text-ink-2 hover:text-ink")}>{c.label}</button></li>; })}</ol></nav>
    <p className="px-2 text-xs text-ink-2 max-md:hidden">Illustrative data, not BAT data</p>
    {view3d.why && <p role="status" className="px-2 text-xs text-ink-2 max-lg:hidden">{view3d.why}</p>}
    {view3d.available && <Button variant="ghost" onClick={view3d.toggle} className="px-3" aria-label={view3d.show3d ? "Show the 2D map" : "Show the 3D view"}>{view3d.show3d ? <MapIcon className="size-5" aria-hidden /> : <Box className="size-5" aria-hidden />}<span>{view3d.show3d ? "2D" : "3D"}</span></Button>}
    <Button variant="ghost" onClick={() => setActions(true)} aria-label="Action board" className="px-3"><ListChecks className="size-5" aria-hidden /><span className="max-sm:hidden">Actions</span></Button>
    {can(role, "genealogy") && <Button variant="ghost" onClick={() => setTrackOpen(true)} aria-label="Track an item" className="px-3"><Route className="size-5" aria-hidden /><span className="max-sm:hidden">Track</span></Button>}
    <Button variant="ghost" onClick={() => setAssistantOpen(true)} aria-label="Ask the assistant" className="px-3"><MessageSquareText className="size-5" aria-hidden /><span className="max-sm:hidden">Ask</span></Button>
    <M.Root><M.Trigger asChild><Button variant="ghost" size="icon" aria-label="More"><MoreHorizontal className="size-5" aria-hidden /></Button></M.Trigger>
      <M.Portal><M.Content align="end" sideOffset={6} className="z-50 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
        <p className="px-3 py-2 text-xs text-ink-2">Signed in as {ROLE_INFO[role].label}</p>
        <M.Item className={itemCls} onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}{theme === "dark" ? "Light theme" : "Dark theme"}</M.Item>
        {can(role, "sync") && <M.Item className={itemCls} onSelect={() => setSync(true)}><Database className="size-4" aria-hidden />Data sources</M.Item>}
        <M.Item className={itemCls} onSelect={signOut}><LogOut className="size-4" aria-hidden />Sign out</M.Item>
      </M.Content></M.Portal></M.Root>
    <SyncSheet open={sync} onOpenChange={setSync} />
    <ActionsSheet open={actions} onOpenChange={setActions} go={go} />
  </header>;
}
