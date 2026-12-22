import { beforeEach, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
  },
}));
const store = { savedAnswer: vi.fn(), saveAnswer: vi.fn(), reserve: vi.fn(), settle: vi.fn() };
vi.mock("@/server/store", () => store);

const { POST } = await import("../src/app/api/agent/route");
const { worstCaseUsd } = await import("../src/server/claude");

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://faultline.test/api/agent", { method: "POST", headers: { host: "faultline.test", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const good = { step: "skeptic.tests", input: { tests: [{ id: "a" }] } };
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
  expect(store.settle).toHaveBeenCalledWith(expect.any(Number), 0.00015);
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
  ["text instead of evidence", { step: "skeptic.tests", input: "hello" }, 400],
  ["far too much text", { step: "skeptic.tests", input: { a: "x".repeat(20_000) } }, 413],
])("refuses %s", async (_, body, status) => {
  expect((await send(body)).status).toBe(status);
  expect(create).not.toHaveBeenCalled();
});

it("refuses other websites", async () => {
  expect((await send(good, { origin: "https://elsewhere.test" })).status).toBe(403);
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
  expect(worstCaseUsd("lead.theories", 14_000)).toBeLessThan(0.12);
  expect(worstCaseUsd("lead.theories", 14_000)).toBeGreaterThan((14_000 / 4 * 4 + 3000 * 20) / 1e6);
});
