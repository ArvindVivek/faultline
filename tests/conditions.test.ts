import { expect, it } from "vitest";
import { bankSlowdown, measureConditions } from "../src/core/shop/conditions";

/** Evenly spread answers from a bank that is `factor` times slower, seen through our timeout. */
const seen = (factor: number, timeout: number) =>
  Array.from({ length: 20 }, (_, i) => 120 * factor * (0.8 + (0.4 * (i + 0.5)) / 20)).map((ms) => (ms > timeout ? { ms: timeout, cutOff: true } : { ms, cutOff: false }));

it("reads the slowdown from plain answers", () => {
  expect(Math.abs(bankSlowdown(seen(3, 1500)) - 3)).toBeLessThan(0.2);
});

it("allows for calls our own timeout cut short", () => {
  expect(Math.abs(bankSlowdown(seen(12, 1500)) - 12)).toBeLessThan(0.7);
});

it("never explains calls that all timed out with a bank fast enough to answer some", () => {
  expect(bankSlowdown(seen(20, 1500)) * 120 * 0.8).toBeGreaterThanOrEqual(1500);
});

it("measures a crowd even when its last second is quiet", () => {
  const every = (from: number, to: number, perSec: number) => Array.from({ length: ((to - from) / 1000) * perSec }, (_, i) => ({ id: from + i, at: from + (i * 1000) / perSec }) as never);
  const [spike] = measureConditions([...every(0, 9000, 14), ...every(9000, 13_000, 40), ...every(13_000, 14_000, 10)], [], 14_000);
  expect(spike!.op).toMatchObject({ t: "traffic", factor: expect.closeTo(2.4, 0) });
  expect(spike!.at).toBe(9000);
});
