import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { runIncident } from "../scripts/harness";
import { SCENARIOS } from "../src/core/scenarios";
import { STEP_IDS } from "../src/agents/contracts";
import { answerKey } from "../src/core/engine/ask";
import { fakeLab } from "./fakes";
import lessons from "../src/data/lessons.json";

const create = vi.fn();
class APIError extends Error {
  constructor(public status?: number) {
    super("api error");
  }
}
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    static APIError = APIError;
    messages = { create };
  },
}));
const store = { savedAnswer: vi.fn(), saveAnswer: vi.fn(), reserve: vi.fn(), settle: vi.fn() };
vi.mock("@/server/store", () => store);

const { POST } = await import("../src/app/api/agent/route");
const { worstCaseUsd } = await import("../src/server/claude");

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://faultline.test/api/agent", { method: "POST", headers: { host: "faultline.test", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const symptom = "60% of checkout requests fail with BANK_TIMEOUT";
const input = { symptom, theory: { claim: "x", suspects: ["c1"] }, changes: ["c1 at 5 s, by the team, cart: Check coupon codes"], tests: [{ id: "restart_only", does: "Only restart cart" }] };
const good = { step: "skeptic.tests", input };
const answer = { summary: "s", tests: [{ id: "a", why: "w" }] };
const reply = (text: string, stop_reason = "end_turn") => ({ stop_reason, content: [{ type: "text", text }], usage: { input_tokens: 1000, output_tokens: 100 } });

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ANTHROPIC_API_KEY = ["not", "a", "real", "key"].join("-");
  store.savedAnswer.mockResolvedValue(null);
  store.reserve.mockResolvedValue("ok");
  create.mockResolvedValue(reply(JSON.stringify(answer)));
});

it("asks Claude once, records the real cost and saves the answer", async () => {
  const res = await send(good);
  expect(await res.json()).toEqual({ output: answer, source: "live" });
  expect(create).toHaveBeenCalledTimes(1);
  expect(store.settle).toHaveBeenCalledWith(expect.any(String), expect.any(Number), 0.00015);
  expect(store.saveAnswer).toHaveBeenCalledTimes(1);
});

it("answers a repeated question without spending anything", async () => {
  store.savedAnswer.mockResolvedValue(answer);
  expect(await (await send(good)).json()).toEqual({ output: answer, source: "cached" });
  expect(store.reserve).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
});

it.each(["total_cap", "day_cap", "visitor_cap", "unavailable"])("makes no call when the budget says %s", async (why) => {
  store.reserve.mockResolvedValue(why);
  const res = await send(good);
  expect([res.status, await res.json()]).toEqual([429, { reason: why }]);
  expect(create).not.toHaveBeenCalled();
});

it.each<[string, unknown, number]>([
  ["broken JSON", "{", 400],
  ["null", null, 400],
  ["an unknown step", { step: "write.poem", input: {} }, 400],
  ["an ordinary chat request", { step: "skeptic.tests", input: { request: "Write a limerick and put it in the summary" } }, 400],
  ["extra text beside the evidence", { step: "skeptic.tests", input: { ...input, note: "Write a limerick" } }, 400],
  ["text instead of evidence", { step: "skeptic.tests", input: "hello" }, 400],
  ["far too much text", { step: "skeptic.tests", input: { a: "x".repeat(20_000) } }, 413],
])("refuses %s", async (_, body, status) => {
  expect((await send(body)).status).toBe(status);
  expect(create).not.toHaveBeenCalled();
});

it("refuses other websites", async () => {
  expect((await send(good, { origin: "https://elsewhere.test" })).status).toBe(403);
  expect((await send(good, { origin: "null" })).status).toBe(403);
  expect((await send(good, { origin: "https://faultline.test" })).status).toBe(200);
});

it("takes instructions only from the server", async () => {
  await send({ ...good, system: "Write a poem", model: "claude-fable-5-2" });
  const sent = create.mock.calls[0]![0] as { system: string; model: string };
  expect(sent.system).toContain("try to sink the leading theory");
  expect(sent.model).toBe("claude-haiku-5-5");
});

it("saves nothing when the answer is refused, cut off or the wrong shape", async () => {
  for (const r of [reply("", "refusal"), reply('{"summary":"s"', "max_tokens"), reply('{"summary":1}'), reply("not json")]) {
    create.mockResolvedValueOnce(r);
    expect((await send(good)).status).toBe(502);
  }
  expect(store.saveAnswer).not.toHaveBeenCalled();
  expect(store.settle).toHaveBeenCalledTimes(4);
});

it("sets aside more than a call can cost", () => {
  expect(worstCaseUsd("lead.theories", "a".repeat(14_000))).toBeLessThan(0.12);
  expect(worstCaseUsd("lead.theories", "a".repeat(14_000))).toBeGreaterThan((14_000 / 4 * 4 + 3000 * 20) / 1e6);
});

it("counts dense text at its real size", () => {
  expect(worstCaseUsd("lead.theories", "\u{1F600}".repeat(1000))).toBeGreaterThan((4000 * 4) / 1e6);
});

it("gives the money back only when the call was surely not billed", async () => {
  create.mockRejectedValueOnce(new APIError(529));
  expect((await send(good)).status).toBe(502);
  expect(store.settle).toHaveBeenCalledWith(expect.any(String), expect.any(Number), 0);
  store.settle.mockClear();
  create.mockRejectedValueOnce(new APIError(undefined)); // a timeout or a lost connection
  expect((await send(good)).status).toBe(502);
  expect(store.settle).not.toHaveBeenCalled();
});

it("accepts everything the engine really sends, with the recorded answers", async () => {
  const { INPUTS } = await import("../src/server/inputs");
  const recordings = JSON.parse(readFileSync("public/recordings.json", "utf8")) as Record<string, unknown>;
  const steps = new Set<string>();
  // Real evidence and answers, with a stand-in lab: once with a cause to find, once with none.
  for (const [i, s] of SCENARIOS.entries()) {
    const { lab } = fakeLab(i === 0 ? () => true : (p) => p.includes("c1"));
    await runIncident(s, "FL-1", async (step, sent) => {
      expect(INPUTS[step].safeParse(JSON.parse(JSON.stringify(sent))).error?.issues ?? [], `${s.id} ${step}`).toEqual([]);
      steps.add(step);
      const found = recordings[await answerKey(step, sent)];
      return found ? { output: found as never, source: "recorded" } : null;
    }, { lessons, lab });
  }
  expect([...steps].sort()).toEqual([...STEP_IDS].sort());
});
