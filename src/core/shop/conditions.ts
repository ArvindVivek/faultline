import type { ChangeOp, RequestRecord, ShopRequest } from "../types";
import { NORMAL_RATE } from "./traffic";

/** The bank's usual answer time, learned from healthy traffic. */
const NORMAL_BANK_MS = 120;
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
    const at = firstJump(tape.map((r) => r.at), now, NORMAL_RATE * NOTICEABLE);
    const during = tape.filter((r) => r.at >= at).length / ((now - at) / 1000);
    out.push({ at, op: { t: "traffic", factor: round(during / NORMAL_RATE) } });
  }

  // A call cut off by our own timeout still proves the bank took at least that long.
  const calls = records.flatMap((r) => r.spans.filter((s) => s.node === "bank")).sort((a, b) => a.start - b.start);
  const answered = calls.filter((c) => !c.error);
  const last = calls.slice(-8);
  const slowest = median(last.map((c) => c.ms)) / NORMAL_BANK_MS;
  const slowAnswers = answered.filter((c) => c.ms > NORMAL_BANK_MS * NOTICEABLE);
  if (last.length >= 4 && (slowest >= NOTICEABLE || slowAnswers.length >= 3)) {
    const evidence = slowAnswers.length >= 2 ? slowAnswers : last;
    const first = calls.find((c) => c.ms > NORMAL_BANK_MS * NOTICEABLE);
    // The largest answer we saw is the best single guide: shorter ones may be survivors of the timeout.
    const top = Math.max(...evidence.map((c) => c.ms)) / (NORMAL_BANK_MS * 1.2);
    out.push({ at: Math.floor((first?.start ?? now) - 200), op: { t: "bank", factor: round(Math.max(top, slowest)) } });
  }
  return out;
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
