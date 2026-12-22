import { MODELS, PROMPT_VERSION, STEPS, type StepId, type StepOutput } from "../../agents/contracts";
import type { AnswerSource } from "../types";
import { canonical, sha256 } from "./hash";

export interface Answer<S extends StepId> {
  output: StepOutput<S>;
  source: Exclude<AnswerSource, "rules">;
}

/**
 * The one door to an AI model. Implementations: recorded answers, the live server route,
 * headless Claude Code (for recording at no cost) and fakes (for tests). `null` means no
 * answer is available, and the engine carries on with plain rules.
 */
export type Ask = <S extends StepId>(step: S, input: unknown) => Promise<Answer<S> | null>;

/** The same question always has the same key, because the shop itself is repeatable. */
export function answerKey(step: StepId, input: unknown): Promise<string> {
  return sha256(canonical({ step, input, v: PROMPT_VERSION, model: MODELS[STEPS[step].agent] }));
}

/** Tries each source in turn and throws away any answer that does not fit the schema. */
export function firstOf(...sources: Ask[]): Ask {
  return async (step, input) => {
    for (const source of sources) {
      const answer = await source(step, input).catch(() => null);
      if (!answer) continue;
      const parsed = STEPS[step].schema.safeParse(answer.output);
      if (parsed.success) return { ...answer, output: parsed.data as never };
    }
    return null;
  };
}

export type Recordings = Record<string, unknown>;

export function recorded(load: () => Promise<Recordings>): Ask {
  let all: Promise<Recordings> | null = null;
  return async (step, input) => {
    all ??= load();
    const output = (await all)[await answerKey(step, input)];
    return output === undefined ? null : { output: output as never, source: "recorded" };
  };
}
