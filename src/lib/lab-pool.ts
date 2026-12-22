import type { IncidentFacts, RunResult, RunSpec } from "@/core/types";
import type { FromLab, LabCall, LabReply, ToLab } from "@/workers/messages";

/** Postgres holds on to memory, so a bench is replaced with a new one after this many experiments. */
const RUNS_PER_BENCH = 12;
/** If one experiment takes this long, its bench is stuck: replace it and try once more. */
const STUCK_MS = 90_000;

interface Job {
  facts: IncidentFacts;
  spec: RunSpec;
  tries: number;
  ok: (r: RunResult) => void;
  no: (e: Error) => void;
}
interface Bench {
  worker: Worker;
  factsFor: string | null;
  job: Job | null;
  used: number;
  timer: ReturnType<typeof setTimeout> | null;
}

/** How many copies this device can comfortably run at once. Each needs about 200 MB. */
export function benchCount(): number {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const phone = matchMedia("(pointer: coarse)").matches;
  if (phone || memory <= 4) return 1;
  return Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
}

/** Runs experiments on several benches at once and hands results back to whoever asked. */
export class LabPool {
  private benches: Bench[] = [];
  private queue: Job[] = [];
  private closed = false;

  constructor(private size: number) {}

  run(facts: IncidentFacts, spec: RunSpec): Promise<RunResult> {
    return new Promise((ok, no) => {
      this.queue.push({ facts, spec, tries: 0, ok, no });
      this.fill();
    });
  }

  /** Lets an engine worker ask for experiments directly. */
  serve(port: MessagePort): void {
    port.onmessage = (e: MessageEvent<LabCall>) => {
      const { id, facts, spec } = e.data;
      this.run(facts, spec).then(
        (result) => port.postMessage({ id, result } satisfies LabReply),
        (err) => port.postMessage({ id, error: String(err) } satisfies LabReply),
      );
    };
  }

  close(): void {
    this.closed = true;
    this.queue = [];
    for (const b of this.benches) this.retire(b);
    this.benches = [];
  }

  private fill(): void {
    while (!this.closed && this.queue.length > 0) {
      let bench = this.benches.find((b) => !b.job);
      if (!bench) {
        if (this.benches.length >= this.size) return;
        bench = this.open();
      }
      this.give(bench, this.queue.shift()!);
    }
  }

  private open(): Bench {
    const bench: Bench = { worker: new Worker("/engine/lab.worker.js", { type: "module" }), factsFor: null, job: null, used: 0, timer: null };
    bench.worker.onmessage = (e: MessageEvent<FromLab>) => {
      const m = e.data;
      if (m.type === "ready") return;
      if (m.type === "done") this.finish(bench, m.result);
      else this.fail(bench, m.message);
    };
    bench.worker.onerror = (e) => this.fail(bench, e.message);
    this.benches.push(bench);
    return bench;
  }

  private give(bench: Bench, job: Job): void {
    bench.job = job;
    bench.used++;
    if (bench.factsFor !== job.facts.id) {
      bench.factsFor = job.facts.id;
      bench.worker.postMessage({ type: "facts", facts: job.facts } satisfies ToLab);
    }
    bench.worker.postMessage({ type: "run", id: bench.used, spec: job.spec } satisfies ToLab);
    bench.timer = setTimeout(() => this.fail(bench, "took too long"), STUCK_MS);
  }

  private finish(bench: Bench, result: RunResult): void {
    const job = bench.job;
    this.free(bench, bench.used >= RUNS_PER_BENCH);
    job?.ok(result);
    this.fill();
  }

  private fail(bench: Bench, message: string): void {
    const job = bench.job;
    this.free(bench, true);
    if (job && job.tries < 1) this.queue.unshift({ ...job, tries: job.tries + 1 });
    else job?.no(new Error(message));
    this.fill();
  }

  private free(bench: Bench, retire: boolean): void {
    if (bench.timer) clearTimeout(bench.timer);
    bench.timer = null;
    bench.job = null;
    if (!retire) return;
    this.retire(bench);
    this.benches = this.benches.filter((b) => b !== bench);
  }

  private retire(bench: Bench): void {
    if (bench.timer) clearTimeout(bench.timer);
    bench.worker.onmessage = null;
    bench.worker.onerror = null;
    bench.worker.terminate();
  }
}
