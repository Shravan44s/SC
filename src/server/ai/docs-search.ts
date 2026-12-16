import "server-only";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** Word search over the project docs, for questions about how the platform works. */
interface Passage { doc: string; section: string; text: string; words: Set<string> }
/** The reference review describes other systems and their accounts, so it is not shown to app users. */
const PRIVATE = new Set(["01-reference-review.md"]);
const STOP = new Set("a an and are as at be by can do does for from how i in into is it its me my of on or our that the their this to us was we what when which who why will with you your work works mean".split(" "));
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "");
export const words = (s: string) => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);

let passages: Passage[] | null = null;
function load(): Passage[] {
  if (passages) return passages;
  const out: Passage[] = [];
  const dir = path.join(process.cwd(), "docs");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md") && !PRIVATE.has(f))) {
    const body = readFileSync(path.join(dir, file), "utf8").replace(/```[\s\S]*?```/g, "");
    const doc = /^# (.+)$/m.exec(body)?.[1] ?? file;
    let section = doc;
    for (const block of body.split(/\n\s*\n|\n(?=#)/)) {
      const heading = /^#+ (.+)$/.exec(block.trim().split("\n")[0] ?? "");
      if (heading) section = heading[1]!;
      const lines = block.trim().split("\n").filter((l) => l && !l.startsWith("#"));
      const isTable = lines[0]?.startsWith("|");
      const texts = isTable ? lines.slice(2).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()).filter(Boolean).join(": ")) : lines.length ? [lines.join(" ")] : [];
      for (const raw of texts) { const text = raw.replace(/[`*]/g, "").replace(/\s+/g, " "); out.push({ doc, section, text, words: new Set(words(`${section} ${text}`)) }); }
    }
  }
  return (passages = out);
}
export function searchDocs(question: string): { section: string; doc: string; text: string }[] {
  const all = load(), asked = [...new Set(words(question))];
  const weight = (w: string) => { const n = all.filter((p) => p.words.has(w)).length; return n ? Math.log(1 + all.length / n) : 0; };
  // The Calculations section holds the rules themselves, so it outranks passing mentions elsewhere.
  const scored = all.map((p) => ({ p, score: asked.reduce((s, w) => s + (p.words.has(w) ? weight(w) : 0), 0) * (p.section === "Calculations" ? 1.5 : 1), hits: asked.filter((w) => p.words.has(w)).length }))
    .filter((s) => s.hits >= Math.min(2, asked.length) && s.hits > 0).sort((a, b) => b.score - a.score);
  const best = scored[0];
  return best ? scored.filter((s) => s.score >= best.score * 0.8).slice(0, 2).map(({ p }) => ({ section: p.section, doc: p.doc, text: p.text })) : [];
}
