"use client";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, CircleDashed, OctagonAlert, X } from "lucide-react";
import { Dialog as D, Select as S, Tabs as T } from "radix-ui";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Source, Status } from "@/lib/contracts";

const VARIANT = {
  primary: "bg-accent text-accent-ink hover:opacity-90", secondary: "border border-line bg-surface hover:bg-surface-2", ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  link: "text-accent hover:bg-accent-soft", /** Floating over the 3D view. */ glass: "glass rounded-full text-ink-2 hover:text-ink",
} as const;
const SIZE = { md: "min-h-11 px-4 text-sm", sm: "min-h-9 px-3.5 text-sm max-md:min-h-11", icon: "size-11 shrink-0", "icon-sm": "size-9 shrink-0" } as const;
/** The one button. Every control that does something uses it, so they share one shape, height, hover and focus; list rows and choice cards are not buttons in this sense. */
export function Button({ variant = "secondary", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE }) {
  return <button type="button" {...p} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50", SIZE[size], VARIANT[variant], className)} />;
}

const STATUS = {
  good: { icon: CheckCircle2, cls: "bg-good-soft text-good" }, warn: { icon: AlertTriangle, cls: "bg-warn-soft text-warn" },
  bad: { icon: OctagonAlert, cls: "bg-bad-soft text-bad" }, neutral: { icon: CircleDashed, cls: "bg-surface-2 text-ink-2" },
} as const;
/** Status always carries an icon and a word, never colour alone. */
export function StatusPill({ status, children, className }: { status: Status; children: ReactNode; className?: string }) {
  const { icon: Icon, cls } = STATUS[status];
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", cls, className)}><Icon className="size-3.5 shrink-0" aria-hidden />{children}</span>;
}
export const statusMark = (s: Status) => (s === "good" ? "good-mark" : s === "warn" ? "warn-mark" : s === "bad" ? "bad-mark" : "line-strong") as "good-mark" | "warn-mark" | "bad-mark" | "line-strong";

/** Page heading row. `children` holds controls such as filters. */
export function PageHeader({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div className="min-w-0"><h1 className="text-balance text-2xl font-semibold tracking-tight">{title}</h1>{lead && <p className="mt-1 max-w-[68ch] text-ink-2">{lead}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>;
}
export function Panel({ title, aside, sources, children, className, flush }: { title?: ReactNode; aside?: ReactNode; sources?: Source[]; children: ReactNode; className?: string; flush?: boolean }) {
  const id = useId();
  return <section aria-labelledby={title ? id : undefined} className={cn("card flex min-w-0 flex-col", className)}>
    {title && <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5"><h2 id={id} className="font-semibold">{title}</h2>{aside}</div>}
    <div className={cn("min-w-0 flex-1", flush ? "pt-3" : "p-4 sm:p-5", title && !flush && "pt-3 sm:pt-3")}>{children}</div>
    {sources && <Sources sources={sources} className="border-t border-line px-4 py-2.5 sm:px-5" />}
  </section>;
}
export function Sources({ sources, className }: { sources: Source[]; className?: string }) {
  return <details className={cn("text-xs text-ink-3", className)}><summary className="cursor-pointer select-none">Illustrative data, not BAT data · Sources</summary><p className="mt-1">{sources.map((s) => `${s.system} (${s.detail})`).join("; ")}.</p></details>;
}
export function Figure({ label, value, detail, status, statusLabel, className }: { label: string; value: ReactNode; detail?: ReactNode; status?: Status; statusLabel?: string; className?: string }) {
  return <div className={cn("min-w-0", className)}>
    <p className="text-sm text-ink-2">{label}</p>
    <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
    {status && statusLabel && <StatusPill status={status} className="mt-1">{statusLabel}</StatusPill>}
    {detail && <p className="mt-1 text-sm text-ink-2">{detail}</p>}
  </div>;
}
/** Items in the top bar: one height, with their words from 960px up and as round icon buttons below it. */
export const BAR_ITEM = "h-10 min-h-0 shrink-0 px-3 max-md:h-11 max-[959px]:w-10 max-[959px]:px-0 max-md:w-11";
export const BAR_TEXT = "max-[959px]:hidden";
/** Shared by the dropdown and the menu in the top bar, so every list that opens looks the same. */
export const POPUP = "z-[60] rounded-2xl border border-line bg-surface p-1.5 shadow-xl popup";
export const POPUP_ITEM = "flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-surface-2 md:min-h-10";
/** Radix keeps "" for "nothing chosen", so an empty option travels under this name. */
const NONE = "__none";
export function Select({ label, options, value, onChange, className }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; className?: string }) {
  const id = useId();
  return <div className={cn("flex items-center gap-2 text-sm text-ink-2", className)}><span id={id} className="whitespace-nowrap">{label}</span>
    <S.Root value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <S.Trigger aria-labelledby={id} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-full border border-line bg-surface px-4 text-left font-medium text-ink transition-colors hover:bg-surface-2 data-[state=open]:border-accent md:min-h-9">
        <span className="truncate"><S.Value /></span><S.Icon asChild><ChevronDown className="size-4 shrink-0 text-ink-3" aria-hidden /></S.Icon></S.Trigger>
      <S.Portal><S.Content position="popper" sideOffset={6} collisionPadding={12} className={cn(POPUP, "max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden")}>
        <S.Viewport className="scroll-list max-h-[inherit]">{options.map((o) => <S.Item key={o.value} value={o.value || NONE} className={cn(POPUP_ITEM, "justify-between data-[state=checked]:font-semibold")}><S.ItemText>{o.label}</S.ItemText><S.ItemIndicator><Check className="size-4 text-accent" aria-hidden /></S.ItemIndicator></S.Item>)}</S.Viewport>
      </S.Content></S.Portal>
    </S.Root></div>;
}
export function Segmented<V extends string>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return <div role="radiogroup" aria-label={label} className="flex w-full gap-1 rounded-full border border-line bg-surface p-1">
    {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
      className={cn("min-h-10 flex-1 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors md:min-h-8", o.value === value ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}>{o.label}</button>)}
  </div>;
}
export function Tabs({ tabs, label, value, onChange }: { label: string; tabs: { id: string; label: string; content: ReactNode }[]; value?: string; onChange?: (v: string) => void }) {
  const [own, setOwn] = useState(tabs[0]!.id);
  return <T.Root value={value ?? own} onValueChange={onChange ?? setOwn}>
    <T.List aria-label={label} className="no-bar flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => <T.Trigger key={t.id} value={t.id} className="min-h-11 whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-medium text-ink-2 hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink">{t.label}</T.Trigger>)}
    </T.List>
    {tabs.map((t) => <T.Content key={t.id} value={t.id} className="pt-4">{t.content}</T.Content>)}
  </T.Root>;
}
/** A card that slides in from the side and floats with the same gap on all four sides; on phones it rises from the bottom. */
export function Sheet({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return <D.Root open={open} onOpenChange={onOpenChange}><D.Portal>
    <D.Overlay className="sheet-veil fixed inset-0 z-40 bg-black/40" />
    <D.Content aria-describedby={undefined} className={cn("sheet fixed z-50 flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-2xl outline-none max-md:inset-x-2 max-md:bottom-2 max-md:max-h-[calc(100dvh-1rem)] md:inset-y-3 md:right-3 md:w-[calc(100%-1.5rem)]", wide ? "md:max-w-2xl" : "md:max-w-md")}>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line py-2.5 pl-4 pr-2.5 sm:pl-5 sm:pr-3"><div><D.Title className="text-lg font-semibold">{title}</D.Title>{description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}</div>
        <D.Close asChild><Button variant="ghost" size="icon" aria-label="Close" className="self-start"><X className="size-5" aria-hidden /></Button></D.Close></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
    </D.Content></D.Portal></D.Root>;
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("skeleton h-24 w-full", className)} />;
/** Loading, error and empty handling in one place. Renders children only when data exists. */
export function Loaded<T>({ query, skeleton, children }: { query: { data: T | undefined; error: Error | null; refetch: () => unknown }; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <div role="alert" className="card flex flex-col items-start gap-3 p-5"><p>{query.error.message}</p><Button size="sm" onClick={() => query.refetch()}>Try again</Button></div>;
  return <div role="status" aria-label="Loading">{skeleton ?? <div className="grid gap-4"><Skeleton className="h-28" /><Skeleton className="h-80" /></div>}</div>;
}
