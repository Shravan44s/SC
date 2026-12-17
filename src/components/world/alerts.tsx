"use client";
import { useQuery } from "@tanstack/react-query";
import { Bell, Droplets, MapPin, OctagonAlert, X } from "lucide-react";
import { Switch as S } from "radix-ui";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BAR_ITEM, BAR_TEXT, Button, Loaded, Sheet, Sources } from "@/components/ui";
import { call, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { AlertKind, AlertsView, LiveAlert } from "@/lib/contracts";
import { dayYear } from "@/lib/format";
import { readWhere, type Where } from "@/lib/places";

const PATH = "/api/alerts", POLL_MS = 60_000, TOAST_MS = 12_000;
const READ_KEY = "leaf-to-line:alerts-read", NOTIFY_KEY = "leaf-to-line:alerts-notify";
const ICON: Record<AlertKind, typeof Bell> = { high_risk: OctagonAlert, wet_delivery: Droplets };
const readIds = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(READ_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
const permissionNow = (): NotificationPermission | "unsupported" => ("Notification" in window ? Notification.permission : "unsupported");
const wantsNotify = () => { try { return localStorage.getItem(NOTIFY_KEY) === "on" && permissionNow() === "granted"; } catch { return false; } };
const whereOf = (a: LiveAlert) => readWhere(new URL(a.href, location.origin).searchParams);

function KindMark({ a }: { a: LiveAlert }) {
  const Icon = ICON[a.kind];
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full", a.severity === "bad" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn")}><Icon className="size-[1.125rem]" /></span>;
}

function Row({ a, isNew, onShow }: { a: LiveAlert; isNew: boolean; onShow: () => void }) {
  return <li className="flex gap-3 py-4 first:pt-0">
    <KindMark a={a} />
    <div className="grid min-w-0 flex-1 gap-1">
      <p className="flex items-center gap-2 text-xs text-ink-2">{a.at ? dayYear(a.at) : "Now"}{isNew && <span className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">New</span>}</p>
      <h3 className={cn("text-pretty", isNew ? "font-semibold" : "font-medium text-ink-2")}>{a.title}</h3>
      <p className="text-pretty text-sm text-ink-2">{a.detail}</p>
      <p className="text-pretty text-sm"><span className="font-semibold">What to do:</span> {a.action}</p>
      <Button size="sm" onClick={onShow} aria-label={`Show me: ${a.title}`} className="mt-1 justify-self-start"><MapPin className="size-4" aria-hidden />Show me</Button>
    </div>
  </li>;
}

/** Off until asked for. The browser's own permission question only comes from this switch. */
function NotifySwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const id = useId(), [permission, setPermission] = useState(permissionNow);
  const turn = async (next: boolean) => {
    if (!next) return onChange(false);
    const p = await Notification.requestPermission();
    setPermission(p);
    if (p !== "granted") return;
    // Some phone browsers offer the API but refuse to show anything, so the first one doubles as the check.
    try { new Notification("Alerts are on", { body: "New alerts show up like this.", tag: "leaf-to-line" }); onChange(true); } catch { setPermission("unsupported"); }
  };
  const off = permission === "denied" || permission === "unsupported";
  return <div className="flex items-start justify-between gap-4 rounded-xl bg-surface-2 p-4">
    <div><label htmlFor={id} className="text-sm font-medium">Notify me on this device</label>
      <p id={`${id}-about`} aria-live="polite" className="mt-0.5 text-pretty text-sm text-ink-2">{permission === "unsupported" ? "This browser cannot show notifications. New alerts still appear here." : permission === "denied" ? "Your browser blocks notifications from this app. Allow them in its site settings, then open this again." : "Works while the app is open in a browser tab."}</p></div>
    <S.Root id={id} checked={on && !off} disabled={off} onCheckedChange={(v) => void turn(v)} aria-describedby={`${id}-about`} className="relative h-7 w-12 shrink-0 rounded-full bg-line-strong transition-colors before:absolute before:-inset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-accent">
      <S.Thumb className="block size-5 translate-x-1 rounded-full bg-surface shadow transition-transform data-[state=checked]:translate-x-6" /></S.Root>
  </div>;
}

/** A bell for what just went wrong. It looks again every minute, and something new also shows as a short note under the bar. */
export function AlertsButton({ go }: { go: (w: Partial<Where>) => void }) {
  const [open, setOpen] = useState(false);
  const [notify, setNotify] = useState(() => typeof window !== "undefined" && wantsNotify());
  const query = useQuery<AlertsView, ApiError>({ queryKey: [PATH], queryFn: () => call<AlertsView>(PATH), staleTime: POLL_MS, refetchInterval: POLL_MS, refetchIntervalInBackground: notify });
  const alerts = query.data?.alerts ?? [];
  const [read, setRead] = useState<string[]>(() => (typeof window === "undefined" ? [] : readIds()));
  /** Read before the sheet was opened. What was new then keeps its mark until the sheet closes. */
  const [before, setBefore] = useState<string[]>([]);
  const unread = alerts.filter((a) => !read.includes(a.id));
  const markRead = (ids: string[]) => { const next = [...new Set([...read, ...ids])]; keep(READ_KEY, JSON.stringify(next)); setRead(next); };
  const toggle = (v: boolean) => { if (v) { setBefore(read); setNote([]); } markRead(alerts.map((a) => a.id)); setOpen(v); };
  const bell = useRef<HTMLButtonElement>(null), wasOpen = useRef(false);
  // The sheet has no trigger of its own to hand focus back to.
  useEffect(() => { if (wasOpen.current && !open) bell.current?.focus(); wasOpen.current = open; }, [open]);

  // What is here now and was not on the last look. The first look only sets the mark to compare with.
  const [note, setNote] = useState<LiveAlert[]>([]), [held, setHeld] = useState(false);
  const [last, setLast] = useState(query.data);
  if (query.data && query.data !== last) {
    setLast(query.data);
    const fresh = last ? query.data.alerts.filter((a) => !last.alerts.some((b) => b.id === a.id)) : [];
    if (fresh.length) setNote(fresh);
  }
  const hide = () => { setNote([]); setHeld(false); };
  const show = (a: LiveAlert) => { setOpen(false); hide(); markRead(open ? alerts.map((x) => x.id) : [a.id]); go(whereOf(a)); };
  useEffect(() => { if (!note.length || held) return; const timer = setTimeout(() => setNote([]), TOAST_MS); return () => clearTimeout(timer); }, [note, held]);
  const announce = useEffectEvent((fresh: LiveAlert[]) => {
    const first = fresh[0];
    if (!first || !notify) return;
    try {
      const n = new Notification(fresh.length > 1 ? `${fresh.length} new alerts` : first.title, { body: fresh.length > 1 ? fresh.map((a) => a.title).join("\n") : first.action, tag: fresh.map((a) => a.id).join() });
      n.onclick = () => { window.focus(); n.close(); if (fresh.length > 1) toggle(true); else show(first); };
    } catch { /* permission taken back, or a browser that will not show it: the note in the app still does */ }
  });
  useEffect(() => announce(note), [note]);

  const first = note[0];
  return <>
    <Button ref={bell} variant="ghost" onClick={() => toggle(true)} aria-label={unread.length ? `Alerts, ${unread.length} new` : "Alerts"} title="Alerts" className={cn("relative", BAR_ITEM)}>
      <Bell className="size-[1.125rem]" aria-hidden /><span className={BAR_TEXT}>Alerts</span>
      {unread.length > 0 && <span aria-hidden className="grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-bad px-1 text-[0.6875rem] font-bold leading-none tabular-nums text-surface max-[959px]:absolute max-[959px]:left-5 max-[959px]:top-0.5">{unread.length > 9 ? "9+" : unread.length}</span>}
    </Button>
    <Sheet open={open} onOpenChange={toggle} title="Alerts" description="What needs attention, and what to do.">
      <div className="grid gap-5">
        <Loaded query={query}>{(d) => d.alerts.length
          ? <ul className="divide-y divide-line">{d.alerts.map((a) => <Row key={a.id} a={a} isNew={!before.includes(a.id)} onShow={() => show(a)} />)}</ul>
          : <div className="grid justify-items-center gap-2 py-10 text-center"><Bell className="size-8 text-ink-3" aria-hidden /><p className="font-semibold">No alerts</p><p className="text-sm text-ink-2">Nothing needs your attention right now.</p></div>}</Loaded>
        <NotifySwitch on={notify} onChange={(on) => { keep(NOTIFY_KEY, on ? "on" : "off"); setNotify(on); }} />
        {query.data && <Sources sources={query.data.sources} />}
      </div>
    </Sheet>
    {/* Outside the bar, whose blur would otherwise pin it. Always in the page, so screen readers hear what is put in it. */}
    {query.data && createPortal(<div aria-live="polite" className="pointer-events-none fixed inset-x-2 top-[4.75rem] z-30 flex justify-center sm:top-20">
      {first && !open && <div key={first.id} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} className="fade-up pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card border border-line bg-raised p-3 shadow-xl">
        <KindMark a={first} />
        <div className="min-w-0 flex-1 text-sm"><p className="text-xs font-medium text-ink-2">{note.length > 1 ? `${note.length} new alerts` : "New alert"}</p><p className="text-pretty font-semibold">{first.title}</p></div>
        <Button size="sm" onClick={() => { if (note.length > 1) { hide(); toggle(true); } else { show(first); bell.current?.focus(); } }} className="shrink-0">{note.length > 1 ? "See all" : "Show me"}</Button>
        <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => { hide(); bell.current?.focus(); }} className="-ml-1 shrink-0"><X className="size-4" aria-hidden /></Button>
      </div>}
    </div>, document.body)}
  </>;
}
