import { cn } from "@/lib/cn";

const LEAF = "M20.5 3.500C11 3 4 8.500 4 16c0 1.300.2 2.500.6 3.600C6.800 14.500 10.500 11 16 8.500c-4.700 3.400-7.900 7.200-9.600 12 .9.300 1.900.5 3 .5 8 0 11.600-7.500 11.100-17.500Z";
const TILE = "grid shrink-0 place-items-center bg-gradient-to-br from-[#1f3a2e] to-[#0e1a15] text-[#e0ad66] ring-1 ring-white/10";

/** The app's mark. */
export const LeafMark = () => <span className={cn(TILE, "size-9 rounded-xl shadow-sm")}><svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="currentColor" d={LEAF} /></svg></span>;

/** The app's loader: the mark draws itself, then fills from stem to tip, inside a slim turning ring. Under reduced motion it is the plain mark. */
export function LeafLoader({ label = "Loading" }: { label?: string }) {
  return <div role="status" aria-label={label} className="grid justify-items-center gap-5">
    <span className="relative grid size-24 place-items-center" aria-hidden>
      <svg viewBox="0 0 96 96" className="loader-turn absolute inset-0" fill="none" strokeWidth="2" strokeLinecap="round"><circle cx="48" cy="48" r="46" className="stroke-line" /><path d="M48 2a46 46 0 0 1 46 46" stroke="#c98f3f" /></svg>
      <span className={cn(TILE, "size-16 rounded-[1.25rem] shadow-lg")}><svg viewBox="0 0 24 24" className="size-9 overflow-visible">
        <path d={LEAF} fill="none" stroke="currentColor" strokeWidth="0.7" strokeLinejoin="round" pathLength={1} strokeDasharray="1" className="leaf-draw" />
        <path d={LEAF} fill="currentColor" className="leaf-fill" />
      </svg></span>
    </span>
    <span className="text-sm font-semibold tracking-tight text-ink" aria-hidden>Leaf to Line</span>
  </div>;
}
