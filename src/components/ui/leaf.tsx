import { cn } from "@/lib/cn";

const LEAF = "M20.5 3.500C11 3 4 8.500 4 16c0 1.300.2 2.500.6 3.600C6.800 14.500 10.500 11 16 8.500c-4.700 3.400-7.900 7.200-9.600 12 .9.300 1.900.5 3 .5 8 0 11.600-7.500 11.100-17.500Z";
const TILE = "grid shrink-0 place-items-center bg-gradient-to-br from-[#1f3a2e] to-[#0e1a15] text-[#e0ad66] ring-1 ring-white/10";

/** The app's mark. */
export const LeafMark = ({ className }: { className?: string }) => <span className={cn(TILE, "size-9 rounded-xl shadow-sm", className)}><svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="currentColor" d={LEAF} /></svg></span>;

/** Where each drifting leaf starts across the screen, its size, and when it sets off. */
const DRIFT = [[8, 22, 0], [21, 14, 3.1], [34, 18, 5.6], [63, 15, 1.7], [77, 24, 4.4], [91, 16, 6.6]] as const;

/**
 * The app's loader. Golden leaf fills the mark from the stem up, inside a turning ring, while loose leaves drift past.
 * Only transforms and opacity move, so the browser keeps it smooth while the main thread builds the 3D valley.
 * Every resting style is the finished picture, which is what reduced motion shows.
 */
export function LeafLoader({ label = "Loading" }: { label?: string }) {
  return <div role="status" aria-label={label} className="loader absolute inset-0 grid place-items-center overflow-hidden">
    <span aria-hidden className="loader-glow absolute left-1/2 top-1/2 size-[46rem] rounded-full" />
    {DRIFT.map(([x, size, wait]) => <span key={x} aria-hidden className="loader-drift absolute bottom-0 text-leaf" style={{ left: `${x}%`, width: size, animationDelay: `${wait}s` }}><svg viewBox="0 0 24 24"><path fill="currentColor" d={LEAF} /></svg></span>)}
    <span aria-hidden className="relative grid justify-items-center gap-9">
      <span className="relative grid size-44 place-items-center">
        <span className="loader-ripple absolute inset-0 rounded-full border border-leaf" /><span className="loader-ripple absolute inset-0 rounded-full border border-leaf" style={{ animationDelay: "1.6s" }} />
        <svg viewBox="0 0 176 176" className="loader-back absolute inset-0" fill="none"><circle cx="88" cy="88" r="72" className="stroke-line-strong" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="1 10.31" /></svg>
        <span className="loader-comet absolute inset-0 rounded-full" />
        <span className="loader-breathe relative size-24">
          <svg viewBox="0 0 24 24" className="absolute inset-0 text-leaf"><path d={LEAF} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.4" strokeLinejoin="round" /></svg>
          <span className="loader-leaf absolute inset-0 overflow-hidden"><span className="loader-fill absolute inset-0"><svg viewBox="0 0 200 12" preserveAspectRatio="none" className="loader-wave absolute -top-[7px] left-0 h-2 w-[200%] text-leaf"><path fill="currentColor" d="M0 6c17-8 33-8 50 0s33 8 50 0 33-8 50 0 33 8 50 0v6H0Z" /></svg></span><span className="loader-shine absolute -inset-y-4 left-0 w-8" /></span>
        </span>
      </span>
      <span className="text-xl font-semibold tracking-tight text-ink">Leaf to Line</span>
    </span>
  </div>;
}
