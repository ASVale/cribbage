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

/** A source of whole numbers: `dice(n)` is one of 0 to n - 1, each exactly as likely as any other. */
export type Dice = (n: number) => number

/**
 * Fisher-Yates shuffle of a copy, drawing from `dice`. With dice that are exactly even, every order of the cards
 * is exactly as likely as every other: the first card is any of them, the next any of the rest, and so on.
 */
export function shuffledWith<T>(items: T[], dice: Dice): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = dice(i + 1)
    if (!Number.isInteger(j) || j < 0 || j > i) throw new Error('dice out of range')
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Dice from a source of 32-bit numbers (`fill` is crypto.getRandomValues in the app). A number that would make some
 * faces likelier than others is thrown away and another drawn, so no face is favoured by even one part in a billion.
 */
export function diceFrom(fill: (into: Uint32Array) => unknown): Dice {
  const pool = new Uint32Array(64)
  let at = pool.length
  return n => {
    if (!Number.isInteger(n) || n < 1 || n > 0x10000) throw new Error('dice size')
    // The largest multiple of n that fits in 32 bits: numbers from there up are the uneven remainder.
    const limit = Math.floor(0x100000000 / n) * n
    for (;;) {
      if (at === pool.length) { fill(pool); at = 0 }
      const x = pool[at++]
      if (x < limit) return x % n
    }
  }
}
