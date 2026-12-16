/**
 * Checks model text against the facts it was given. Every number, date and record id in the text must
 * appear in the facts, allowing rounding to the precision shown and kg/MT conversion. This cannot tell
 * whether a correct figure is attached to the wrong noun, so facts are kept small and labelled.
 */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000, half: 0.5 };
const pad = (n: number | string) => String(n).padStart(2, "0");
const ID = /\b[A-Z]{1,4}(?:-[A-Z0-9]+)+\b/g;
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";

interface Scan { dates: string[]; ids: string[]; numbers: { value: number; decimals: number }[]; words: number[] }
/** Dates become MM-DD or YYYY-MM-DD, and are removed before plain numbers are read. */
function scan(input: string): Scan {
  const dates: string[] = [], ids: string[] = [];
  const date = (y: string | undefined, m: number | string, d: string) => { dates.push(`${y ? `${y}-` : ""}${pad(m)}-${pad(d)}`); return " "; };
  const monthNo = (m: string) => MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1;
  const rest = input.replace(/(\d{4})-(\d{2})-(\d{2})(?:T[\d:.]+Z?)?/g, (_, y, m, d) => date(y, m, d))
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}\\b\\.?(?:,?\\s+(\\d{4}))?`, "gi"), (_, d, m, y) => date(y, monthNo(m), d))
    .replace(new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, "gi"), (_, m, d, y) => date(y, monthNo(m), d))
    .replace(ID, (id) => { ids.push(id); return " "; });
  const numbers = (rest.match(NUMBER) ?? []).map((n) => ({ value: Number(n.replaceAll(",", "")), decimals: n.split(".")[1]?.length ?? 0 }));
  const words = (rest.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => (Object.hasOwn(WORDS, w) ? [WORDS[w]!] : []));
  return { dates, ids, numbers, words };
}

interface Known { values: number[]; counts: Set<number>; dates: Set<string>; ids: Set<string> }
function collect(facts: unknown, known: Known): Known {
  if (typeof facts === "number" && Number.isFinite(facts)) known.values.push(Math.abs(facts));
  else if (typeof facts === "string") {
    const s = scan(facts);
    s.numbers.forEach((n) => known.values.push(n.value));
    s.words.forEach((n) => known.counts.add(n));
    s.ids.forEach((i) => known.ids.add(i));
    s.dates.forEach((d) => { known.dates.add(d); known.dates.add(d.slice(-5)); if (d.length > 5) known.values.push(Number(d.slice(0, 4))); });
  } else if (Array.isArray(facts)) { known.counts.add(facts.length); facts.forEach((f) => collect(f, known)); }
  else if (facts && typeof facts === "object") Object.values(facts).forEach((f) => collect(f, known));
  return known;
}
/** The rounding a reader would expect: 18,000 kg may be written 18, 34.96 as 35.0 or 35. */
function matches(written: { value: number; decimals: number }, fact: number): boolean {
  const at = (v: number) => Math.abs(v - written.value) <= 0.5 * 10 ** -written.decimals + 1e-9;
  return at(fact) || (fact >= 100 && at(fact / 1000)) || Math.abs(fact * 1000 - written.value) < 0.5;
}
export interface GroundingResult { ok: boolean; unknown: string[] }
export function checkGrounding(text: string, facts: unknown): GroundingResult {
  const known = collect(facts, { values: [], counts: new Set(), dates: new Set(), ids: new Set() });
  const said = scan(text);
  const unknown = [
    ...said.numbers.filter((n) => !known.values.some((v) => matches(n, v))).map((n) => String(n.value)),
    ...said.words.filter((n) => !known.counts.has(n) && !known.values.includes(n)).map(String),
    ...said.dates.filter((d) => !known.dates.has(d)), ...said.ids.filter((i) => !known.ids.has(i)),
  ];
  return { ok: unknown.length === 0, unknown };
}
