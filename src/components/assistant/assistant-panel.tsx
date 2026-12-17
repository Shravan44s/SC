"use client";
import { ArrowRight, Loader2, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Sheet, Sources } from "@/components/ui";
import type { Role } from "@/lib/access";
import { call, useApi } from "@/lib/api";
import { stopOn } from "@/lib/features";
import type { AssistantAnswer, SessionView } from "@/lib/contracts";

const SUGGESTED: Record<Role, string[]> = {
  executive: ["What needs attention today?", "Why is Factory A under plan?", "Which farmers does Blend X come from?", "Why is Line 2 waste high?"],
  planner: ["How much leaf does Blend X need next quarter?", "When does foil run out?", "Why is Factory A under plan?", "What old pack material is at risk?"],
  leaf: ["Which leaf should be used first?", "What should we sell?", "Which farmers does LOT-17 come from?", "Which stage loses the most leaf?"],
  factory: ["Why is Line 2 waste high?", "When does foil run out?", "What caused the plan gap?", "How is the lot effect on waste calculated?"],
};
/** Asked instead while the factory is off. */
const NO_FACTORY: Partial<Record<Role, string[]>> = {
  executive: ["What needs attention today?", "Which farmers does Blend X come from?", "Which leaf should be used first?", "Which stage loses the most leaf?"],
  planner: ["How much leaf does Blend X need next quarter?", "Which leaf should be used first?", "What should we sell?", "What needs attention today?"],
};
const suggestedFor = (role: Role) => (stopOn("factory") ? undefined : NO_FACTORY[role]) ?? SUGGESTED[role];
const MAX_QUESTION = 300;
interface Turn { id: number; question: string; result: AssistantAnswer | null; error: string | null }

function Answer({ result, onGo }: { result: AssistantAnswer; onGo: () => void }) {
  const { table } = result;
  return <div className="grid min-w-0 gap-3">
    <p className="whitespace-pre-line text-pretty">{result.answer}</p>
    {table && table.rows.length > 0 && <div role="region" aria-label="Figures behind this answer" tabIndex={0} className="max-h-80 overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm"><thead><tr>{table.columns.map((c) => <th key={c} scope="col" className="sticky top-0 whitespace-nowrap bg-surface-2 px-3 py-2 text-left font-medium text-ink-2">{c.replaceAll("_", " ")}</th>)}</tr></thead>
        <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className="min-w-20 border-t border-line px-3 py-2 align-top">{c ?? <span className="text-ink-3">None</span>}</td>)}</tr>)}</tbody></table></div>}
    {result.href && <Link href={result.href} onClick={onGo} className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline md:min-h-9">Show me<ArrowRight className="size-4" aria-hidden /></Link>}
    {result.sql && <details className="text-sm text-ink-2"><summary className="min-h-9 cursor-pointer py-1.5">Show the query</summary><pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs">{result.sql}</pre></details>}
    {result.sources.length > 0 && <Sources sources={result.sources} />}
    {result.by === "template" && <p className="text-xs text-ink-3">AI not connected for this answer. It is written from the platform&apos;s own figures.</p>}
  </div>;
}

export function AssistantPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const session = useApi<SessionView>(open ? "/api/session" : null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const next = useRef(1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: "end" }); }, [turns]);

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (question.length < 2 || busy) return;
    const id = next.current++;
    const settle = (patch: Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setTurns((all) => [...all, { id, question, result: null, error: null }]);
    setText(""); setBusy(true);
    try { settle({ result: await call<AssistantAnswer>("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) }) }); }
    catch (e) { settle({ error: e instanceof Error ? e.message : "That did not work. Try again." }); }
    finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(text); };
  const suggested = session.data ? suggestedFor(session.data.role) : [];

  return <Sheet open={open} onOpenChange={onOpenChange} title="Ask about the plan" description="Answers use the data your role can see." wide>
    <div className="flex min-h-full flex-col gap-5">
      {turns.length === 0 && <div><h3 className="text-sm font-medium text-ink-2">Try asking</h3>
        <ul className="mt-2 grid gap-2">{suggested.map((q) => <li key={q}><button type="button" onClick={() => void ask(q)} className="min-h-11 w-full rounded-control border border-line px-3 py-2 text-left text-sm font-medium hover:bg-surface-2">{q}</button></li>)}</ul></div>}
      <div role="log" aria-live="polite" aria-label="Conversation" className="grid min-w-0 gap-6">{turns.map((t) => <article key={t.id} className="grid min-w-0 gap-3">
        <p className="w-fit max-w-[90%] justify-self-end break-words rounded-xl bg-accent-soft px-3 py-2"><span className="sr-only">You asked: </span>{t.question}</p>
        {t.result ? <Answer result={t.result} onGo={() => onOpenChange(false)} /> : t.error ? <p className="text-bad">{t.error}</p>
          : <p className="flex items-center gap-2 text-sm text-ink-2"><Loader2 className="size-4 animate-spin" aria-hidden />Checking the data</p>}
      </article>)}</div>
      <form onSubmit={submit} className="sticky -bottom-4 -mx-4 mt-auto flex items-end gap-2 border-t border-line bg-surface px-4 py-3 sm:-bottom-5 sm:-mx-5 sm:px-5">
        <label className="min-w-0 flex-1"><span className="sr-only">Your question</span>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_QUESTION} placeholder="Ask about lots, lines, stock or plans" autoComplete="off" className="min-h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-base placeholder:text-ink-3" /></label>
        <Button type="submit" variant="primary" size="icon" disabled={busy || text.trim().length < 2} aria-label="Send question"><SendHorizontal className="size-5" aria-hidden /></Button>
      </form>
      <div ref={end} />
    </div>
  </Sheet>;
}
