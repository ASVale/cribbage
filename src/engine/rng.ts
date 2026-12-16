/** Seeded random numbers (mulberry32). The generator state is one 32-bit integer, so it fits in GameState.rng. */

/** One step: a number in [0, 1) and the next state. */
export function nextRandom(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

/** A stateful generator, for bots and tools. */
export function mulberry32(seed: number): () => number {
  let s = seed | 0
  return () => {
    const [x, next] = nextRandom(s)
    s = next
    return x
  }
}

/** Fisher-Yates shuffle of a copy. Returns the shuffled cards and the next generator state. */
export function shuffled<T>(items: T[], state: number): [T[], number] {
  const out = [...items]
  let s = state | 0
  for (let i = out.length - 1; i > 0; i--) {
    const [x, next] = nextRandom(s)
    s = next
    const j = Math.floor(x * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return [out, s]
}
