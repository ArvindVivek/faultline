import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODELS, STEPS, type StepId } from "@/agents/contracts";
import { PROMPTS } from "@/agents/prompts";

/** Dollars per million tokens, from Anthropic's price list in December 2026. */
const PRICE = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-opus-5-6": { in: 4, out: 20 },
} as const;

/** Covers thinking as well as the answer. Answers are a few short sentences. */
const MAX_TOKENS = { "claude-haiku-5-5": 4000, "claude-opus-5-6": 3000 } as const;

/** Words are near 4 characters a token, so 2.5 is generous. Digits, symbols and other scripts count one token per byte. */
const mostTokens = (text: string) => {
  const words = text.replace(/[^A-Za-z ]/g, "").length;
  return words / 2.5 + (Buffer.byteLength(text) - words);
};

export function worstCaseUsd(step: StepId, input: string): number {
  const model = MODELS[STEPS[step].agent];
  const tokensIn = mostTokens(input) + mostTokens(PROMPTS[step]) + 1000;
  return (tokensIn * PRICE[model].in + MAX_TOKENS[model] * PRICE[model].out) / 1e6;
}

export interface Asked {
  output: unknown; // null when Claude declined or the answer did not fit
  usd: number;
}

export async function askClaude(step: StepId, input: string): Promise<Asked> {
  const model = MODELS[STEPS[step].agent];
  // No automatic retry: a retry after a timeout could be billed twice, and only one call was set aside.
  const client = new Anthropic({ timeout: 40_000, maxRetries: 0 });
  const res = await client.messages.create({
    model,
    max_tokens: MAX_TOKENS[model],
    system: PROMPTS[step],
    messages: [{ role: "user", content: input }],
    output_config: { effort: "low", format: zodOutputFormat(STEPS[step].schema) },
  });
  const usd = (res.usage.input_tokens * PRICE[model].in + res.usage.output_tokens * PRICE[model].out) / 1e6;
  if (res.stop_reason !== "end_turn") return { output: null, usd };
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = STEPS[step].schema.safeParse(safeJson(text));
  return { output: parsed.success ? parsed.data : null, usd };
}

/** The API answered with a refusal to run the call: bad request, rate limit or overload. */
export const wasNotBilled = (e: unknown): boolean => e instanceof Anthropic.APIError && typeof e.status === "number" && e.status >= 400;

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
