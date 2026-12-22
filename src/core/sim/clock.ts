/**
 * A clock the whole shop runs on. Nothing in a world waits for real time: every wait is a
 * timer here, and timers fire strictly in order. The same inputs therefore always give the
 * same outage, on any laptop, at any speed. That is what makes a rebuilt copy comparable
 * with the original.
 */

interface Timer {
  at: number;
  seq: number;
  fire: () => void;
}

/** Yields until every already-queued microtask has run. */
const macrotick: () => Promise<void> = (() => {
  if (typeof setImmediate === "function") return () => new Promise<void>((r) => setImmediate(r));
  const channel = new MessageChannel();
  const waiting: (() => void)[] = [];
  channel.port1.onmessage = () => waiting.shift()?.();
  return () =>
    new Promise<void>((r) => {
      waiting.push(r);
      channel.port2.postMessage(0);
    });
})();

export class Clock {
  now = 0;
  private seq = 0;
  private heap: Timer[] = [];
  private realOps = 0;
  private onIdle: (() => void) | null = null;

  at(time: number, fire: () => void): void {
    this.push({ at: Math.max(time, this.now), seq: this.seq++, fire });
  }

  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => this.at(this.now + ms, resolve));
  }

  /** Wraps work that takes real time (a database call) so the clock holds still until it ends. */
  async real<T>(work: () => Promise<T>): Promise<T> {
    this.realOps++;
    try {
      return await work();
    } finally {
      if (--this.realOps === 0) {
        const wake = this.onIdle;
        this.onIdle = null;
        wake?.();
      }
    }
  }

  /** Fires every timer up to `time`, in order, letting each one's consequences settle first. */
  async runUntil(time: number): Promise<void> {
    await this.settle();
    for (let next = this.heap[0]; next && next.at <= time; next = this.heap[0]) {
      this.pop();
      this.now = next.at;
      next.fire();
      await this.settle();
    }
    this.now = Math.max(this.now, time);
  }

  private async settle(): Promise<void> {
    await macrotick();
    while (this.realOps > 0) {
      await new Promise<void>((r) => (this.onIdle = r));
      await macrotick();
    }
  }

  private before(a: Timer, b: Timer): boolean {
    return a.at < b.at || (a.at === b.at && a.seq < b.seq);
  }

  private push(t: Timer): void {
    const h = this.heap;
    let i = h.push(t) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(t, h[p]!)) break;
      h[i] = h[p]!;
      i = p;
    }
    h[i] = t;
  }

  private pop(): void {
    const h = this.heap;
    const last = h.pop()!;
    if (h.length === 0) return;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && this.before(h[c + 1]!, h[c]!)) c++;
      if (!this.before(h[c]!, last)) break;
      h[i] = h[c]!;
      i = c;
    }
    h[i] = last;
  }
}

/** A first-come, first-served limit on how many things happen at once, on the shop's clock. */
export class Slots {
  inUse = 0;
  private queue: { give: () => void; gone: boolean }[] = [];

  constructor(
    private clock: Clock,
    public size: number,
  ) {}

  /** Resolves true with a slot, or false when none came free in time. */
  take(waitMs = Infinity): Promise<boolean> {
    if (this.inUse < this.size) {
      this.inUse++;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const entry = { give: () => resolve(true), gone: false };
      this.queue.push(entry);
      if (waitMs !== Infinity) {
        this.clock.at(this.clock.now + waitMs, () => {
          if (entry.gone) return;
          entry.gone = true;
          resolve(false);
        });
      }
    });
  }

  release(): void {
    this.inUse--;
    this.drain();
  }

  drain(): void {
    while (this.inUse < this.size) {
      const next = this.queue.shift();
      if (!next) return;
      if (next.gone) continue;
      next.gone = true;
      this.inUse++;
      next.give();
    }
  }
}
