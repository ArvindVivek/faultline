/** Asks the same models the app uses through headless Claude Code, so recording costs nothing. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { z } from "zod";
import { MODELS, STEPS } from "../src/agents/contracts";
import { PROMPTS } from "../src/agents/prompts";
import { answerKey, type Ask, type Recordings } from "../src/core/engine/ask";
import { canonical } from "../src/core/engine/hash";

const cwd = `${tmpdir()}/faultline-recording`;
mkdirSync(cwd, { recursive: true });
let running = 0;
const queue: (() => void)[] = [];
const AT_ONCE = 3;
export let calls = 0;

export async function claude(model: string, system: string, input: string, schema: object): Promise<unknown> {
  if (running >= AT_ONCE) await new Promise<void>((r) => queue.push(r));
  running++;
  calls++;
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const p = spawn(
        "claude",
        ["-p", "--model", model, "--effort", "low", "--system-prompt", system, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--output-format", "json", "--json-schema", JSON.stringify(schema)],
        { cwd, stdio: ["pipe", "pipe", "pipe"], timeout: 120_000 },
      );
      let out = "";
      let err = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (err += d));
      p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`claude exited ${code}: ${(err || out).slice(0, 300)}`))));
      p.stdin.end(input);
    });
    const events = [JSON.parse(text)].flat() as { type: string; structured_output?: unknown; result?: string }[];
    const reply = events.findLast((e) => e.type === "result");
    if (reply?.structured_output === undefined) throw new Error(`no structured output: ${reply?.result?.slice(0, 200)}`);
    return reply.structured_output;
  } finally {
    running--;
    queue.shift()?.();
  }
}

/** Answers from the file when it can, asks Claude when it cannot, and saves every new answer. */
export function recordingAsk(file: URL): Ask {
  const saved: Recordings = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Recordings) : {};
  return async (step, input) => {
    const key = await answerKey(step, input);
    if (saved[key] === undefined) {
      const { agent, schema } = STEPS[step];
      const output = await claude(MODELS[agent], PROMPTS[step], canonical(input), { ...z.toJSONSchema(schema), $schema: undefined }).catch((e: Error) => {
        console.error(step, e.message);
        return undefined;
      });
      if (output === undefined) return null;
      saved[key] = output;
      const sorted = Object.fromEntries(Object.entries(saved).sort(([a], [b]) => (a < b ? -1 : 1)));
      writeFileSync(file, `${JSON.stringify(sorted, null, 1)}\n`);
    }
    return { output: saved[key] as never, source: "recorded" };
  };
}
