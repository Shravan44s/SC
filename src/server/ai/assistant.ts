import "server-only";
import { ROLE_INFO, can, isClosed, type Role } from "@/lib/access";
import type { AssistantAnswer } from "@/lib/contracts";
import { isConfigured } from "./azure";
import { searchDocs } from "./docs-search";
import { INTENTS, matchIntents } from "./intents";
import { narrate } from "./narrative";
import { answerWithSql } from "./text-to-sql";

export const MAX_QUESTION = 300;
const HOW = /\bhow (is|are|do|does|did)\b.*\b(work|works|calculated|calculate|computed|worked out|scored|score|checked|measured|decided|protected|kept|stop)\b|\bformula\b|\bwhat does .+ mean\b|\bhow does (this|the platform|it)\b|\bdefin(e|ition)\b/i;
const none: Omit<AssistantAnswer, "answer" | "by"> = { table: null, sql: null, sources: [], href: null };

/** Answers one question with data the role may see. Figures come from the modules or a guarded query, never from the model. */
export async function answer(question: string, role: Role): Promise<AssistantAnswer> {
  if (HOW.test(question)) {
    const found = searchDocs(question);
    if (found.length) {
      const template = found.map((f) => `${f.section}: ${f.text.replace(/\.?$/, ".")}`).join(" ");
      const { text, by } = await narrate("answer", { question, passages: found.map((f) => f.text) }, template);
      return { ...none, answer: text, by, sources: found.map((f) => ({ system: "Platform docs", detail: `${f.doc}, ${f.section}` })).filter((s, i, a) => a.findIndex((x) => x.detail === s.detail) === i) };
    }
  }
  const matches = matchIntents(question), intent = matches[0];
  if (intent && isClosed(intent.permission))
    return { ...none, by: "template", answer: `That question is about ${intent.about}, which is switched off for now. I can answer questions about ${listAbout(role)}.` };
  if (intent && !can(role, intent.permission))
    return { ...none, by: "template", answer: `That question is about ${intent.about}, which the ${ROLE_INFO[role].label} role cannot open. I can answer questions about ${listAbout(role)}.` };
  if (intent) {
    const r = await intent.run(question, role);
    const { text, by } = await narrate("answer", { question, answer: r.text, table: r.table }, r.text);
    return { answer: text, by, table: r.table, sql: null, sources: r.sources, href: r.href };
  }
  const queried = isConfigured() ? await answerWithSql(question, role) : null;
  return queried ?? { ...none, by: "template", answer: `I do not have an answer to that. I can answer questions about ${listAbout(role)}, and explain how a figure is calculated.` };
}
function listAbout(role: Role): string {
  const about = INTENTS.filter((i) => can(role, i.permission)).map((i) => i.about).slice(0, 6);
  return `${about.slice(0, -1).join("; ")}; and ${about[about.length - 1]}`;
}

const WINDOW_MS = 60_000, MAX_PER_WINDOW = 20;
const asked = new Map<string, number[]>();
/** True when this session may ask again. */
export function allowQuestion(session: string, now = Date.now()): boolean {
  for (const [k, times] of asked) if (times.every((t) => now - t >= WINDOW_MS)) asked.delete(k);
  const recent = (asked.get(session) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return false;
  asked.set(session, [...recent, now]);
  return true;
}
