/** Small seeded generator (mulberry32). Same seed, same numbers, everywhere. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable number in 0..1 for a pair of integers, so a request behaves the same in every copy. */
export function chance(a: number, b: number): number {
  return seeded(Math.imul(a + 1, 2654435761) ^ Math.imul(b + 1, 1597334677))();
}
