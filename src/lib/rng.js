// Deterministic randomness, so layouts and game rolls are reproducible.

/** mulberry32: small, fast seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a hash of a string, mapped to [0, 1). */
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Picks a value from [[value, weight], ...] proportionally to weight. */
export function weightedPick(rng, weights) {
  let total = 0;
  for (const [, w] of weights) total += w;
  let r = rng() * total;
  for (const [v, w] of weights) if ((r -= w) < 0) return v;
  return weights.at(-1)[0];
}
