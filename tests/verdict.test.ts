import { describe, expect, it } from "vitest";
import { decideCause } from "../src/core/verdict";
import type { Evidence, RunResult } from "../src/core/types";

const run = (failed: boolean, midFailed = false) => ({ failed, midFailed }) as RunResult;
const good: Evidence = {
  rebuildMatches: true,
  suspects: ["c1"],
  fixed: [run(false), run(false), run(false)],
  isolation: [run(true), run(true), run(true)],
  putback: [run(true), run(true), run(true)],
  unrelated: [run(true), run(true), run(true)],
  counter: [run(true)],
};

describe("decideCause", () => {
  it("proves a cause only when every kind of evidence agrees", () => {
    expect(decideCause(good)).toMatchObject({ status: "proven", cause: ["c1"] });
  });
  it.each<[string, Partial<Evidence>, string]>([
    ["the copy does not fail like the live shop", { rebuildMatches: false }, "not_proven"],
    ["the shop fails without the suspect and the suspect is harmless", { fixed: [run(true)], isolation: [run(false)] }, "ruled_out"],
    ["the suspect does harm but is not the whole story", { fixed: [run(true)], isolation: [run(true)] }, "not_proven"],
    ["one of three runs disagrees", { fixed: [run(false), run(false), run(true)], isolation: [run(false)] }, "ruled_out"],
    ["the suspect is harmless alone", { isolation: [run(true), run(false), run(true)] }, "not_proven"],
    ["putting it back changes nothing", { putback: [run(false)] }, "not_proven"],
    ["the copy was already failing before it was put back", { putback: [run(true, true)] }, "not_proven"],
    ["any restart fixes it", { unrelated: [run(true), run(false), run(true)] }, "not_proven"],
    ["the Skeptic's test makes the failure vanish", { counter: [run(false)] }, "not_proven"],
    ["the without-it runs are missing", { fixed: [] }, "not_proven"],
    ["the on-its-own runs are missing", { isolation: [] }, "not_proven"],
    ["the put-back runs are missing", { putback: [] }, "not_proven"],
    ["the unrelated runs are missing", { unrelated: [] }, "not_proven"],
  ])("refuses when %s", (_, change, status) => {
    expect(decideCause({ ...good, ...change }).status).toBe(status);
  });
});
