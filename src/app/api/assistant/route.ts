import { createHash } from "node:crypto";
import { z } from "zod";
import { MAX_QUESTION, allowQuestion, answer } from "@/server/ai/assistant";
import { BadRequest, SESSION_COOKIE, withPermission } from "@/server/auth/session";

const body = z.object({ question: z.string().trim().min(2).max(MAX_QUESTION) });

export const POST = withPermission("assistant", async (req, { role }) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new BadRequest(`Ask a question of up to ${MAX_QUESTION} characters.`);
  // Keyed on the session cookie alone, so adding other cookies does not reset the limit.
  const token = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`)) ?? "";
  const session = createHash("sha256").update(token).digest("hex");
  if (!allowQuestion(session)) throw new BadRequest("That is a lot of questions at once. Wait a minute and try again.");
  return answer(parsed.data.question, role);
});
