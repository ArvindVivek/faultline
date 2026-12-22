import type { ChangeOp, RequestRecord, ShopRequest } from "../types";
import { NORMAL_RATE } from "./traffic";

/** The bank's usual answer time, learned from healthy traffic. */
const NORMAL_BANK_MS = 120;
/** In healthy traffic an answer takes up to 20% more or less than usual. */
const SPREAD = 0.2;
const NOTICEABLE = 1.8;

/**
 * Works out from telemetry alone whether the outside world changed. Nobody deploys a traffic
 * spike or a slow bank, so they never appear in the change log. They still have to be suspects.
 */
export function measureConditions(tape: ShopRequest[], records: RequestRecord[], now: number): { at: number; op: ChangeOp }[] {
  const out: { at: number; op: ChangeOp }[] = [];

  const recent = tape.filter((r) => r.at > now - 5000).length / 5;
  const factor = recent / NORMAL_RATE;
  if (factor >= NOTICEABLE) {
    // A quiet last second can hide where the crowd began. The five busy seconds are then the best answer.
    const jump = firstJump(tape.map((r) => r.at), now, NORMAL_RATE * NOTICEABLE);
    const at = jump < now ? jump : now - 5000;
    const during = tape.filter((r) => r.at >= at).length / ((now - at) / 1000);
    out.push({ at, op: { t: "traffic", factor: round(during / NORMAL_RATE) } });
  }

  const calls = records.flatMap((r) => r.spans.filter((s) => s.node === "bank")).sort((a, b) => a.start - b.start);
  const last = calls.slice(-8);
  const slowAnswers = calls.filter((c) => !c.error && c.ms > NORMAL_BANK_MS * NOTICEABLE);
  if (last.length >= 4 && (median(last.map((c) => c.ms)) >= NORMAL_BANK_MS * NOTICEABLE || slowAnswers.length >= 3)) {
    const first = calls.find((c) => c.ms > NORMAL_BANK_MS * NOTICEABLE)!;
    const since = calls.filter((c) => c.start >= first.start);
    out.push({ at: Math.floor(first.start - 200), op: { t: "bank", factor: bankSlowdown(since.map((c) => ({ ms: c.ms, cutOff: !!c.error }))) } });
  }
  return out;
}

/**
 * How many times slower than usual the bank is, as the value that best explains every call seen.
 * A call cut off by our own timeout only says "at least this long". Reading it as the answer time
 * would make the rebuilt bank too fast, and calls that failed live would succeed in the copy.
 */
export function bankSlowdown(calls: { ms: number; cutOff: boolean }[]): number {
  let best = 1;
  let bestScore = -Infinity;
  for (let tenths = 10; tenths <= 400; tenths++) {
    const usual = (NORMAL_BANK_MS * tenths) / 10;
    const [low, high] = [usual * (1 - SPREAD), usual * (1 + SPREAD)];
    let score = 0;
    for (const c of calls) {
      const chance = c.cutOff ? Math.min(1, Math.max(0, (high - c.ms) / (high - low))) : c.ms >= low - 1 && c.ms <= high + 1 ? 1 / (high - low) : 0;
      score += Math.log(Math.max(chance, 1e-9));
    }
    if (score > bestScore + 1e-9) [best, bestScore] = [tenths / 10, score];
  }
  return best;
}

/** First second from which arrivals stay above `perSec`. */
function firstJump(times: number[], now: number, perSec: number): number {
  let start = now;
  for (let t = Math.floor(now / 1000) * 1000 - 1000; t >= 0; t -= 1000) {
    const n = times.filter((x) => x >= t && x < t + 1000).length;
    if (n < perSec) break;
    start = t;
  }
  return start;
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

const round = (n: number) => Math.round(n * 10) / 10;
