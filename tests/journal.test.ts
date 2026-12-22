import { expect, it } from "vitest";
import { canonical } from "../src/core/engine/hash";
import { Journal, verifyChain } from "../src/core/engine/journal";
import { play, store } from "./fakes";

it("writes a step once, however often it is repeated", async () => {
  const s = store();
  const j = await Journal.open("FL-1", s);
  const event = { type: "learned", key: "learned", note: "a" } as const;
  await Promise.all([j.write(event), j.write(event), j.write({ ...event, note: "b" })]);
  expect(s.rows).toHaveLength(1);
});

it("shows any later edit, deletion or reordering", async () => {
  const s = store();
  await play({}, s);
  expect(await verifyChain(s.rows)).toMatchObject({ ok: true, brokenAt: null });

  const edited = structuredClone(s.rows);
  const verdict = edited.find((r) => r.event.type === "verdict")!;
  if (verdict.event.type === "verdict") verdict.event.verdict = { status: "proven", cause: ["c2"], reason: "edited" };
  expect(await verifyChain(edited)).toMatchObject({ ok: false, brokenAt: verdict.seq });

  expect((await verifyChain(s.rows.filter((_, i) => i !== 5))).brokenAt).toBe(5);
  const swapped = [...s.rows];
  [swapped[3], swapped[4]] = [swapped[4]!, swapped[3]!];
  expect((await verifyChain(swapped)).ok).toBe(false);
});

it("gives equal content equal text whatever the key order", () => {
  expect(canonical({ b: 1, a: [{ d: 2, c: undefined }] })).toBe(canonical({ a: [{ d: 2 }], b: 1 }));
});
