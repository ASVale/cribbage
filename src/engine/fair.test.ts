import { describe, expect, it } from 'vitest'
import { createGame, reduce, waitingFor } from './game'
import { diceFrom, shuffledWith, type Dice } from './rng'
import type { GameState, SeatInfo } from './types'

/**
 * What decides the cards. The large statistical runs are scripts/fairness.ts and docs/FAIRNESS.md; these are the
 * parts that can be shown exactly.
 */
const person = (id: string): SeatInfo => ({ id, name: id, avatar: 'preset:fox', kind: 'human' })
const computer = (avatar: string): SeatInfo => ({ id: avatar, name: avatar, avatar: `preset:${avatar}`, kind: 'bot', botLevel: 'hard' })
/** Dice from a list of 32-bit numbers, handed out in order. */
const scripted = (values: number[]) => {
  let at = 0
  return diceFrom(into => { for (let i = 0; i < into.length; i++) into[i] = values[at++ % values.length] })
}

describe('dice', () => {
  it('throw away exactly the numbers that would favour some faces', () => {
    for (let n = 1; n <= 52; n++) {
      // The even part is the largest multiple of n that fits in 32 bits.
      const limit = Math.floor(0x100000000 / n) * n
      expect(limit % n).toBe(0)
      expect(scripted([limit - 1])(n)).toBe((limit - 1) % n)
      // The first number at or past the limit is skipped, and the next one used.
      if (limit < 0x100000000) expect(scripted([limit, 0xffffffff, 5])(n)).toBe(5 % n)
    }
    // Each face of a three-sided die gets exactly the same count of 32-bit numbers: 1,431,655,765.
    expect(Math.floor(0x100000000 / 3)).toBe(1431655765)
    expect(() => scripted([1])(0)).toThrow()
    expect(() => scripted([1])(2.5)).toThrow()
  })

  it('turn every equally likely run of throws into a different order: no order can be favoured', () => {
    // Four cards: 4 x 3 x 2 = 24 possible runs of throws, and 24 possible orders. Each run must give its own order.
    const orders = new Set<string>()
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) {
      const throws = [a, b, c]
      let at = 0
      orders.add(shuffledWith(['A', 'B', 'C', 'D'], () => throws[at++]).join(''))
    }
    expect(orders.size).toBe(24)
    // The same rule deals 52 cards: 52 x 51 x ... x 2 runs of throws, one for each order of the pack.
    const pack = shuffledWith(Array.from({ length: 52 }, (_, i) => i), diceFrom(into => crypto.getRandomValues(into)))
    expect([...pack].sort((x, y) => x - y)).toEqual(Array.from({ length: 52 }, (_, i) => i))
    expect(() => shuffledWith([1, 2, 3], () => 7)).toThrow()
  })

  it('from the secure source land evenly (200,000 throws of a 52-sided die)', () => {
    const dice = diceFrom(into => crypto.getRandomValues(into))
    const seen = new Array(52).fill(0)
    const throws = 200_000
    for (let i = 0; i < throws; i++) seen[dice(52)]++
    const chi = seen.reduce((x, n) => x + (n - throws / 52) ** 2 / (throws / 52), 0)
    // Truly even dice pass this all but about once in a million runs.
    expect(chi).toBeLessThan(115)
  })
})

describe('what decides the cards', () => {
  /** Plays to the first deal, both cutting where told. */
  function firstDeal(seats: SeatInfo[], seed: number, dice: Dice, start?: number[]): GameState {
    let s = createGame({ players: 2, target: 121, scoring: 'warn' }, seats, seed, { now: 0, dice, start })
    for (let guard = 0; s.phase === 'cutForDeal' && guard < 50; guard++) {
      const seat = waitingFor(s)[0]
      const res = reduce(s, seat, { type: 'cutForDeal', index: seat * 30 + guard }, dice)
      if (!res.ok) throw new Error(res.error)
      s = res.state
    }
    return s
  }

  it('is the dice and nothing else: not the seed, who is playing, or the score', () => {
    // The same throws every time, whatever else changes.
    const fixed = () => { let x = 12345; return ((n: number) => (x = (x * 1103515245 + 12345) >>> 0) % n) as Dice }
    const base = firstDeal([person('a'), person('b')], 1, fixed())
    expect(base.phase).toBe('discard')
    const same = (s: GameState) => {
      expect(s.hands).toEqual(base.hands)
      expect(s.deck).toEqual(base.deck)
    }
    same(firstDeal([person('a'), person('b')], 987654321, fixed()))
    same(firstDeal([person('me'), computer('bot-easy')], 42, fixed()))
    same(firstDeal([person('me'), computer('themuggins')], 42, fixed()))
    same(firstDeal([person('me'), computer('themuggins')], 7, fixed(), [0, 20]))
    same(firstDeal([person('me'), computer('jack')], 7, fixed(), [30, 0]))
    // And different throws give different cards from the same seed.
    const other = () => { let x = 999; return ((n: number) => (x = (x * 1103515245 + 12345) >>> 0) % n) as Dice }
    expect(firstDeal([person('a'), person('b')], 1, other()).hands).not.toEqual(base.hands)
  })

  it('throws the dice afresh for every shuffle, 51 throws for 52 cards', () => {
    let throws = 0
    const real = diceFrom(into => crypto.getRandomValues(into))
    const counting: Dice = n => { throws++; return real(n) }
    let s = createGame({ players: 2, target: 121, scoring: 'warn' }, [person('a'), person('b')], 5, { now: 0, dice: counting })
    expect(throws).toBe(51)
    const rngAtStart = s.rng
    // Cut until there is a dealer: each tie reshuffles, then the deal shuffles again.
    let shuffles = 1
    while (s.phase === 'cutForDeal') {
      const seat = waitingFor(s)[0]
      const before = throws
      const res = reduce(s, seat, { type: 'cutForDeal', index: seat * 7 }, counting)
      if (!res.ok) throw new Error(res.error)
      s = res.state
      if (throws !== before) shuffles++
    }
    expect(throws).toBe(51 * shuffles)
    expect(shuffles).toBeGreaterThanOrEqual(2)
    // The repeatable generator is never touched when real dice are used.
    expect(s.rng).toBe(rngAtStart)
    expect(new Set([...s.hands.flat(), ...s.deck]).size).toBe(52)
  })

  it('without dice, tests and tools still replay the same game from the same seed', () => {
    const play = (seed: number) => {
      let s = createGame({ players: 2, target: 121, scoring: 'warn' }, [person('a'), person('b')], seed, { now: 0 })
      while (s.phase === 'cutForDeal') {
        const seat = waitingFor(s)[0]
        const res = reduce(s, seat, { type: 'cutForDeal', index: seat * 7 })
        if (!res.ok) throw new Error(res.error)
        s = res.state
      }
      return s.hands
    }
    expect(play(77)).toEqual(play(77))
    expect(play(77)).not.toEqual(play(78))
  })
})
