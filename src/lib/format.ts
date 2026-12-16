const nf = (min: number, max: number) => new Intl.NumberFormat("en-GB", { minimumFractionDigits: min, maximumFractionDigits: max });
const zero = nf(0, 0), one = nf(1, 1), two = nf(2, 2);
export const int = (v: number) => zero.format(v);
export const dec1 = (v: number) => one.format(v);
export const dec2 = (v: number) => two.format(v);
export const pct = (v: number, d: 0 | 1 | 2 = 1) => `${(d === 0 ? zero : d === 1 ? one : two).format(v)}%`;
/** Metric tonnes from kg. Whole numbers lose the decimal: 18 MT, 35.4 MT. */
export const mt = (kg: number) => `${nf(0, 1).format(kg / 1000)} MT`;
export const kg = (v: number) => `${zero.format(v)} kg`;
export const msticks = (v: number) => `${one.format(v)} M`;
export const usd = (v: number) => (v >= 10_000 ? `$${zero.format(v / 1000)}k` : `$${zero.format(v)}`);
export const signed = (v: number, f: (n: number) => string) => (v > 0 ? `+${f(v)}` : v < 0 ? `−${f(Math.abs(v))}` : f(0));
export const day = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const dayYear = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const month = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
export const clock = (isoTime: string) => new Date(isoTime).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
