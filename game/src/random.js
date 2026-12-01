// Emberholm — the only randomness in the game. A small seeded generator, so
// the same seed always grows the same wood, and a screenshot run can replay
// a whole play session exactly. Nothing here reads the clock.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh generator for one named stream, so world gen never depends on call order. */
export function stream(seed, salt) {
  return mulberry32((seed * 2654435761 + salt * 40503) >>> 0);
}

/** Pick an integer in [min, max] from a generator. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one item of an array from a generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
