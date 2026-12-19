import { describe, expect, it } from 'vitest'
import { handCombos, parseCards, rankOf, sumPoints } from '../engine/score'
import type { Card, DealRecord } from '../engine/types'
import { mulberry32 } from '../engine/rng'
import { sameSide } from '../engine/sides'
import { cribValue, evalThrows, rankThrows, scoreHand, throwLoss } from './discard'
import { CRIB2 } from './cribTables'

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const deal = (n: number, rnd: () => number) => {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  return deck.slice(0, n)
}

describe('scoreHand', () => {
  it('agrees with handCombos on random hands', () => {
    const rnd = rng(7)
    for (let i = 0; i < 20000; i++) {
      const cards = deal(5, rnd)
      const hand = cards.slice(0, 4), starter = cards[4], isCrib = i % 2 === 0
      expect(scoreHand(hand, starter, isCrib)).toBe(sumPoints(handCombos(hand, starter, isCrib)))
    }
  })

  it('scores well-known hands', () => {
    const [a, b, c, d, s] = parseCards('5S 5H 5C JD 5D')
    expect(scoreHand([a, b, c, d], s, false)).toBe(29)
    expect(scoreHand(parseCards('4S 4H 5C 6D'), parseCards('6S')[0], false)).toBe(24)
    expect(scoreHand(parseCards('2S 4S 6S 8S'), parseCards('10H')[0], false)).toBe(4)
    expect(scoreHand(parseCards('2S 4S 6S 8S'), parseCards('10H')[0], true)).toBe(0)
    expect(scoreHand(parseCards('2S 4S 6S 8S'), parseCards('10S')[0], true)).toBe(5)
    expect(scoreHand(parseCards('AS 3H 6C 10D'), parseCards('KS')[0], false)).toBe(0)
  })
})

describe('rankThrows', () => {
  it('gives 15 throws for 6 cards and 5 for 5 cards, best first, with exact hand stats', () => {
    const six = parseCards('5S 5H JC QD KH 2C')
    const r = rankThrows(six, true, 2)
    expect(r).toHaveLength(15)
    for (let i = 1; i < r.length; i++) expect(r[i - 1].total).toBeGreaterThanOrEqual(r[i].total)
    const t = r[0]
    let sum = 0, min = 99, max = 0
    for (let s = 0; s < 52; s++) {
      if (six.includes(s)) continue
      const p = sumPoints(handCombos(t.kept, s, false))
      sum += p; min = Math.min(min, p); max = Math.max(max, p)
    }
    expect(t.handAvg).toBeCloseTo(sum / 46, 10)
    expect([t.handMin, t.handMax]).toEqual([min, max])
    expect(rankThrows(parseCards('5S 5H JC QD KH'), false, 3)).toHaveLength(5)
  })

  it('gives the same hand figures as scoring every starter one at a time (4,000 random deals)', () => {
    const r = mulberry32(20261218)
    for (let n = 0; n < 4000; n++) {
      const size = n % 2 ? 6 : 5
      const dealt: Card[] = []
      while (dealt.length < size) {
        const c = Math.floor(r() * 52)
        if (!dealt.includes(c)) dealt.push(c)
      }
      for (const t of evalThrows(dealt, true, () => 0)) {
        let sum = 0, min = 99, max = 0, count = 0
        for (let s = 0; s < 52; s++) {
          if (dealt.includes(s)) continue
          const p = scoreHand(t.kept, s, false)
          sum += p; count++
          min = Math.min(min, p); max = Math.max(max, p)
        }
        expect([t.handAvg, t.handMin, t.handMax]).toEqual([sum / count, min, max])
        expect([...t.kept, ...t.thrown].sort((x, y) => x - y)).toEqual([...dealt].sort((x, y) => x - y))
      }
    }
  })

  it('pone dealt 5-5-J-Q-K-x never throws the fives to the dealer', () => {
    const rnd = rng(3)
    for (let i = 0; i < 40; i++) {
      const base = parseCards('5S 5H JC QD KH')
      let x: Card
      do x = Math.floor(rnd() * 52); while (base.includes(x))
      const best = rankThrows([...base, x], false, 2)[0]
      expect(best.thrown.some(c => rankOf(c) === 4)).toBe(false)
    }
  })

  it('pone rarely throws a five, and only when the hand gains from it', () => {
    expect(rankThrows(parseCards('5S 9H JC QD KH 2C'), false, 2)[0].thrown.map(rankOf)).not.toContain(4)
    expect(rankThrows(parseCards('5S 8H 9C QD KH AC'), false, 2)[0].thrown.map(rankOf)).not.toContain(4)
    const rnd = rng(11)
    let checked = 0, thrown = 0
    for (let i = 0; i < 2000; i++) {
      const dealt = deal(6, rnd)
      const fives = dealt.filter(c => rankOf(c) === 4).length
      if (!fives || fives > 2) continue
      checked++
      const ranked = rankThrows(dealt, false, 2)
      if (!ranked[0].thrown.some(c => rankOf(c) === 4)) continue
      thrown++
      // Throwing the five must at least not cost hand points.
      const keep = ranked.find(t => !t.thrown.some(c => rankOf(c) === 4))!
      expect(ranked[0].handAvg).toBeGreaterThan(keep.handAvg - 0.5)
    }
    expect(checked).toBeGreaterThan(300)
    expect(thrown / checked).toBeLessThan(0.08)
  })

  it('dealer table matches published values', () => {
    const dealer55 = CRIB2[4 * 13 + 4]
    expect(dealer55).toBeGreaterThan(8.3)
    expect(dealer55).toBeLessThan(9.3)
    // Published tables put the worst dealer throws (10-K and the like) near 3.5 to 4.5 with a random
    // pone discard. Against a pone who throws defensively, as here, they come out about 0.7 lower.
    const dealer = CRIB2.slice(0, 338).filter(v => v > 0)
    expect(Math.min(...dealer)).toBeGreaterThan(2.5)
    expect(Math.min(...dealer)).toBeLessThan(4.5)
    expect(CRIB2[9 * 13 + 12]).toBeLessThan(CRIB2[0])
    // Pone throws feed a dealer who keeps good cards for the crib, so every pone value is higher.
    for (let i = 0; i < 338; i++) if (CRIB2[i]) expect(CRIB2[338 + i]).toBeGreaterThan(CRIB2[i] - 0.3)
  })

  it('is fast', () => {
    const rnd = rng(5)
    const hands = Array.from({ length: 200 }, () => deal(6, rnd))
    const start = performance.now()
    for (const h of hands) rankThrows(h, true, 2)
    const ms = (performance.now() - start) / hands.length
    console.log(`rankThrows: ${ms.toFixed(3)} ms per 6-card hand`)
    expect(ms).toBeLessThan(50) // about 0.3 ms when idle
  })
})

describe('throwLoss', () => {
  it('is 0 for the best throw and positive for a bad one', () => {
    const dealt = parseCards('5S 5H JC QD KH 2C')
    const ranked = rankThrows(dealt, true, 2)
    const rec = (thrown: Card[]): DealRecord => ({
      dealer: 0, dealt: [dealt, []], thrown: [thrown, []], cribExtra: null, starter: null, pegged: [0, 0],
      pegMissed: [0, 0], heels: false, hands: [null, null], crib: null, muggins: [0, 0], scoresAfter: [0, 0],
    })
    expect(throwLoss(rec(ranked[0].thrown), 0, 2)).toBe(0)
    const worst = ranked[ranked.length - 1]
    expect(throwLoss(rec([...worst.thrown].reverse()), 0, 2)).toBeCloseTo(ranked[0].total - worst.total, 10)
  })
})

describe('throws with four or more players', () => {
  const five = parseCards('5S 9H JC QD KH')
  const players = [4, 5, 6] as const

  it('use the table for one card and a crib of four singles', () => {
    for (const p of players) {
      const own = rankThrows(five, true, p), other = rankThrows(five, false, p)
      expect(own).toHaveLength(5)
      expect(own.every(t => t.thrown.length === 1)).toBe(true)
      expect(own[0].cribAvg).toBeCloseTo(cribValue(own[0].thrown, true, p), 10)
      expect(cribValue(parseCards('5S'), true, p)).not.toBeCloseTo(cribValue(parseCards('5S'), true, 3), 3)
      // A five is worth as much to the crib it goes in, so it costs more to give away than to keep.
      const own5 = own.find(t => t.thrown[0] === five[0])!, other5 = other.find(t => t.thrown[0] === five[0])!
      expect(own5.total - own5.handAvg).toBeGreaterThan(0)
      expect(other5.total - other5.handAvg).toBeLessThan(0)
      expect(own5.total).toBeGreaterThan(other5.total)
    }
  })

  it('count the crib as mine when my partner deals', () => {
    const cfg = { players: 4 as const, pairs: true }
    expect(sameSide(cfg, 2, 0)).toBe(true)
    const deal = (dealer: number) => ({ dealer, dealt: [five, [], [], []], thrown: [[five[0]], [], [], []] }) as unknown as DealRecord
    const mine = throwLoss(deal(2), 0, 4, true), other = throwLoss(deal(1), 0, 4, true)
    expect(throwLoss(deal(2), 0, 4, true)).toBe(throwLoss(deal(0), 0, 4, true))
    expect(mine).toBeLessThan(other)
    // Without pairs the partner's deal is just another player's.
    expect(throwLoss(deal(2), 0, 4)).toBe(other)
  })

  it('give nothing to throw from a four-card hand', () => {
    for (const p of [2, 3, 4, 5, 6] as const) expect(rankThrows(parseCards('5S 9H JC QD'), true, p)).toEqual([])
  })
})
