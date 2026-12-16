import "server-only";

/**
 * Azure OpenAI chat completions over REST. Adapted from factory-twin/lib/azureOpenAI.ts.
 * Keys, prompts and answers are never logged, and error messages carry the HTTP status only.
 */
export interface ChatMessage { role: "system" | "user"; content: string }
const NAMES = ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DEPLOYMENT", "AZURE_OPENAI_API_VERSION"] as const;
export const isConfigured = () => NAMES.every((n) => !!process.env[n]);

export async function chatJson(messages: ChatMessage[], maxTokens = 3000): Promise<unknown> {
  if (!isConfigured()) throw new Error("Azure OpenAI is not configured.");
  const [endpoint, key, deployment, version] = NAMES.map((n) => process.env[n]!) as [string, string, string, string];
  const url = new URL(`/openai/deployments/${encodeURIComponent(deployment)}/chat/completions`, endpoint);
  if (url.protocol !== "https:") throw new Error("Azure OpenAI must be reached over HTTPS.");
  url.searchParams.set("api-version", version);
  const res = await fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(45_000),
    headers: { "Content-Type": "application/json", "api-key": key },
    // Reasoning models spend this budget on hidden reasoning first, so it covers more than the reply.
    body: JSON.stringify({ messages, max_completion_tokens: maxTokens, response_format: { type: "json_object" } }),
  });
  if (!res.ok) throw new Error(`Azure OpenAI returned HTTP ${res.status}.`);
  const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("Azure OpenAI returned no content.");
  return JSON.parse(content);
}
