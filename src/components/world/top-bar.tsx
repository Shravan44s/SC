"use client";
import { ChevronRight, ListChecks, Database, LogOut, MessageSquareText, MoreHorizontal, Moon, Route, Sun } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { ROLE_INFO, can, type Role } from "@/lib/access";
import { LeafMark } from "@/components/ui/leaf";
import { cn } from "@/lib/cn";
import { STOP_INFO, isStop, type Where } from "@/lib/places";
import { usePrefs } from "@/store/prefs";
import { ActionsSheet } from "./actions";
import { SyncSheet } from "./sync-sheet";
import { QuickTrack } from "./track";

const itemCls = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-surface-2 md:min-h-10";

/** Where you are, and the few things that are not places. */
export function TopBar({ role, where, go, itemName }: { role: Role; where: Where; go: (w: Partial<Where>) => void; itemName: string | null }) {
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
  return <header className="glass absolute inset-x-2 top-2 z-30 flex h-14 items-center gap-1 px-2 sm:inset-x-3 sm:top-3">
    <button type="button" onClick={() => go({})} aria-label="Leaf to Line, back to the world view" className="flex min-h-11 items-center gap-2.5 rounded-control px-1 font-bold tracking-tight">
      <LeafMark /><span className="whitespace-nowrap max-lg:hidden">Leaf to Line</span></button>
    <span className="mx-2 h-6 w-px shrink-0 bg-line max-lg:hidden" aria-hidden />
    <nav aria-label="Where you are" className="min-w-0 flex-1"><ol className="flex min-w-0 items-center text-sm">{crumbs.map((c, i) => { const last = i === crumbs.length - 1; return <li key={c.label} className={cn("flex min-w-0 items-center", !last && "shrink-0 max-sm:hidden")}>
      {i > 0 && <ChevronRight className="size-4 shrink-0 text-ink-3 max-sm:hidden" aria-hidden />}
      <button type="button" onClick={() => go(c.to)} aria-current={last ? "page" : undefined} className={cn("min-h-9 truncate rounded-control px-2.5 transition-colors max-md:min-h-11", last ? "bg-surface-2 font-semibold" : "font-medium text-ink-3 hover:text-ink")}>{c.label}</button></li>; })}</ol></nav>
    {can(role, "genealogy") && <QuickTrack />}
    <Button variant="ghost" onClick={() => setActions(true)} aria-label="Action board" className="px-3"><ListChecks className="size-[1.125rem]" aria-hidden /><span className="max-sm:hidden">Actions</span></Button>
    {can(role, "genealogy") && <Button variant="ghost" onClick={() => setTrackOpen(true)} aria-label="Track an item" className="px-3 lg:hidden"><Route className="size-5" aria-hidden /><span className="max-sm:hidden">Track</span></Button>}
    <Button variant="ghost" onClick={() => setAssistantOpen(true)} aria-label="Ask the assistant" className="px-3"><MessageSquareText className="size-[1.125rem]" aria-hidden /><span className="max-sm:hidden">Ask</span></Button>
    <M.Root><M.Trigger asChild><Button variant="ghost" size="icon" aria-label="More"><MoreHorizontal className="size-5" aria-hidden /></Button></M.Trigger>
      <M.Portal><M.Content align="end" sideOffset={6} className="z-50 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
        <p className="px-3 py-2 text-xs text-ink-2">Signed in as {ROLE_INFO[role].label}</p>
        <p className="px-3 pb-2 text-xs text-ink-3">Illustrative data, not BAT data</p>
        <M.Item className={itemCls} onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}{theme === "dark" ? "Light theme" : "Dark theme"}</M.Item>
        {can(role, "sync") && <M.Item className={itemCls} onSelect={() => setSync(true)}><Database className="size-4" aria-hidden />Data sources</M.Item>}
        <M.Item className={itemCls} onSelect={signOut}><LogOut className="size-4" aria-hidden />Sign out</M.Item>
      </M.Content></M.Portal></M.Root>
    <SyncSheet open={sync} onOpenChange={setSync} />
    <ActionsSheet open={actions} onOpenChange={setActions} go={go} />
  </header>;
}
