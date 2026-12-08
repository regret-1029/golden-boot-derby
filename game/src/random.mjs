// random.mjs — seeded deterministic RNG (mulberry32) for Golden Boot Derby.
// Every random choice in a match flows through one of these streams so the
// same seed + inputs always replay the same match, in the browser and in Node.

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

// Roll a value in [min, max) from a stream.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one element of an array from a stream.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// A stable 0..1 hash of two integers, used for the crowd dots and the
// pitch texture so the render never depends on Math.random.
export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
