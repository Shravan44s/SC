"use client";
import { CalendarRange, ChevronRight, FileText, ListChecks, Database, LogOut, MessageSquareText, MoreHorizontal, Moon, Sun } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BAR_ITEM, BAR_TEXT, Button, POPUP, POPUP_ITEM } from "@/components/ui";
import { ROLE_INFO, can, type Role } from "@/lib/access";
import { LeafMark } from "@/components/ui/leaf";
import { cn } from "@/lib/cn";
import { STOP_INFO, isStop, type Where } from "@/lib/places";
import { usePrefs } from "@/store/prefs";
import { ActionsSheet } from "./actions";
import { AlertsButton } from "./alerts";
import { SeasonSheet } from "./season";
import { SyncSheet } from "./sync-sheet";
import { TrackButton } from "./track";

/** Where you are, and the few things that are not places. */
export function TopBar({ role, where, go, itemName }: { role: Role; where: Where; go: (w: Partial<Where>) => void; itemName: string | null }) {
  const { theme, setTheme, followSystem, setAssistantOpen, seasonOpen, setSeasonOpen } = usePrefs();
  const router = useRouter();
  const [sync, setSync] = useState(false);
  const [actions, setActions] = useState(false);
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: dark)"); const on = () => followSystem(m.matches ? "dark" : "light"); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, [followSystem]);
  const signOut = async () => { await fetch("/api/session", { method: "DELETE" }); location.assign(new URL("/signin", location.origin)); };
  const { at, item } = where;
  const crumbs: { label: string; to: Partial<Where> }[] = [{ label: "World", to: {} }];
  if (at !== "world") crumbs.push({ label: "Brazil", to: { at: "valley" } });
  if (isStop(at)) crumbs.push({ label: STOP_INFO[at].label, to: { at } });
  if (isStop(at) && item) crumbs.push({ label: itemName ?? item, to: where });
  // One line, one height: a pill bar with round-ended items inside it, the same gap on every side of them.
  return <header className="glass absolute inset-x-2 top-2 z-30 flex h-14 items-center gap-1 rounded-full px-1.5 md:px-2 sm:inset-x-3 sm:top-3">
    <button type="button" onClick={() => go({})} aria-label="Leaf to Line, back to the world view" className="flex h-10 shrink-0 items-center gap-2.5 rounded-full font-bold tracking-tight max-md:h-11 xl:pr-3">
      <LeafMark className="size-10 rounded-full" /><span className="whitespace-nowrap max-xl:hidden">Leaf to Line</span></button>
    <span className="mx-1 h-5 w-px shrink-0 bg-line max-xl:hidden" aria-hidden />
    <nav aria-label="Where you are" className="min-w-0 flex-1"><ol className="flex min-w-0 items-center text-sm">{crumbs.map((c, i) => { const last = i === crumbs.length - 1; return <li key={c.label} className={cn("flex min-w-0 items-center", !last && "shrink-0 max-sm:hidden")}>
      {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-ink-3 max-sm:hidden" aria-hidden />}
      <button type="button" onClick={() => go(c.to)} aria-current={last ? "page" : undefined} className={cn("h-10 truncate rounded-full px-2.5 transition-colors max-md:h-11", last ? "font-semibold text-ink" : "font-medium text-ink-3 hover:bg-surface-2 hover:text-ink")}>{c.label}</button></li>; })}</ol></nav>
    {can(role, "genealogy") && <TrackButton />}
    <AlertsButton go={go} />
    <Button variant="ghost" onClick={() => setActions(true)} aria-label="Action board" title="Action board" className={cn(BAR_ITEM, "max-sm:hidden")}><ListChecks className="size-[1.125rem]" aria-hidden /><span className={BAR_TEXT}>Actions</span></Button>
    <Button variant="ghost" onClick={() => setAssistantOpen(true)} aria-label="Ask the assistant" title="Ask the assistant" className={cn(BAR_ITEM, "max-sm:hidden")}><MessageSquareText className="size-[1.125rem]" aria-hidden /><span className={BAR_TEXT}>Ask</span></Button>
    <M.Root><M.Trigger asChild><Button variant="ghost" aria-label="More" title="More" className="size-10 min-h-0 shrink-0 p-0 max-md:size-11"><MoreHorizontal className="size-5" aria-hidden /></Button></M.Trigger>
      <M.Portal><M.Content align="end" sideOffset={14} collisionPadding={12} className={cn(POPUP, "w-60")}>
        <p className="px-3 py-2 text-xs text-ink-2">Signed in as {ROLE_INFO[role].label}</p>
        <p className="px-3 pb-2 text-xs text-ink-3">Illustrative data, not BAT data</p>
        {/* Phones have no room for these two in the bar. */}
        <M.Item className={cn(POPUP_ITEM, "sm:hidden")} onSelect={() => setActions(true)}><ListChecks className="size-4" aria-hidden />Actions</M.Item>
        <M.Item className={cn(POPUP_ITEM, "sm:hidden")} onSelect={() => setAssistantOpen(true)}><MessageSquareText className="size-4" aria-hidden />Ask</M.Item>
        <M.Item className={POPUP_ITEM} onSelect={() => router.push("/report")}><FileText className="size-4" aria-hidden />Weekly report</M.Item>
        {can(role, "genealogy") && <M.Item className={POPUP_ITEM} onSelect={() => setSeasonOpen(true)}><CalendarRange className="size-4" aria-hidden />Compare seasons</M.Item>}
        <M.Item className={POPUP_ITEM} onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}{theme === "dark" ? "Light theme" : "Dark theme"}</M.Item>
        {can(role, "sync") && <M.Item className={POPUP_ITEM} onSelect={() => setSync(true)}><Database className="size-4" aria-hidden />Data sources</M.Item>}
        <M.Item className={POPUP_ITEM} onSelect={signOut}><LogOut className="size-4" aria-hidden />Sign out</M.Item>
      </M.Content></M.Portal></M.Root>
    <SyncSheet open={sync} onOpenChange={setSync} />
    {can(role, "genealogy") && <SeasonSheet open={seasonOpen} onOpenChange={setSeasonOpen} go={go} />}
    <ActionsSheet open={actions} onOpenChange={setActions} go={go} />
  </header>;
}
