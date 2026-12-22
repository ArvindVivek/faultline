import { createHash } from "node:crypto";
import { LIMITS, STEP_IDS, type StepId } from "@/agents/contracts";
import { answerKey } from "@/core/engine/ask";
import { canonical } from "@/core/engine/hash";
import { askClaude, wasNotBilled, worstCaseUsd } from "@/server/claude";
import { INPUTS } from "@/server/inputs";
import { reserve, saveAnswer, savedAnswer, settle } from "@/server/store";

export const maxDuration = 60;

const refuse = (status: number, reason: string) => Response.json({ reason }, { status });

/**
 * Answers one agent step: from a saved answer when the same question was asked before, otherwise
 * from Claude if the budget allows. Any refusal is safe, because the engine carries on with rules.
 * Callers send evidence in a fixed shape. The instructions live here.
 */
export async function POST(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.get("host"))) return refuse(403, "origin");

  const text = await req.text();
  if (text.length > LIMITS.inputChars + 200) return refuse(413, "too_long");
  let body: { step?: unknown; input?: unknown };
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    return refuse(400, "bad_json");
  }
  if (!body || !STEP_IDS.includes(body.step as StepId) || !INPUTS[body.step as StepId].safeParse(body.input).success) return refuse(400, "bad_step");
  const step = body.step as StepId;
  const input = canonical(body.input);

  const key = await answerKey(step, body.input);
  const saved = await savedAnswer(key);
  if (saved) return Response.json({ output: saved, source: "cached" });
  if (!process.env.ANTHROPIC_API_KEY) return refuse(503, "no_key");

  const visitor = visitorHash(req);
  const held = worstCaseUsd(step, input);
  const allowed = await reserve(visitor, held);
  if (allowed !== "ok") return refuse(429, allowed);

  try {
    const { output, usd } = await askClaude(step, input);
    await settle(visitor, held, usd);
    if (!output) return refuse(502, "no_answer");
    await saveAnswer(key, step, output);
    return Response.json({ output, source: "live" });
  } catch (e) {
    // After a timeout or a lost connection we cannot know whether the call was billed, so the hold stays.
    if (wasNotBilled(e)) await settle(visitor, held, 0);
    console.error("agent step failed", step, e instanceof Error ? e.name : "unknown");
    return refuse(502, "ai_error");
  }
}

/** One-way and salted per day, so the store never holds an address. */
function visitorHash(req: Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${day}:${process.env.SUPABASE_SECRET_KEY ?? ""}:${ip}`).digest("hex").slice(0, 32);
}
