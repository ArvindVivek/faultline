import { expect, it } from "vitest";
import { bankSlowdown } from "../src/core/shop/conditions";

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
