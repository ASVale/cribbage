import { describe, expect, it } from 'vitest'
import { parseCard, parseCards } from '../../engine/score'
import type { DealRecord } from '../../engine/types'
import { bestHandOf } from './handOfGame'

const counted = { available: 0, taken: 0 }

/** A deal from text: per seat the dealt cards and the thrown cards. */
function deal(o: { dealer?: number; dealt: string[]; thrown: string[]; starter: string | null; extra?: string; crib?: boolean; uncounted?: number[] }): DealRecord {
  const n = o.dealt.length
  const cards = (t: string) => (t ? parseCards(t) : [])
  return {
    dealer: o.dealer ?? 0,
    dealt: o.dealt.map(cards),
    thrown: o.thrown.map(cards),
    cribExtra: o.extra ? parseCard(o.extra) : null,
    starter: o.starter ? parseCard(o.starter) : null,
    pegged: Array(n).fill(0),
    pegMissed: Array(n).fill(0),
    heels: false,
    hands: Array.from({ length: n }, (_, s) => (o.uncounted?.includes(s) ? null : counted)),
    crib: o.crib === false ? null : counted,
    muggins: Array(n).fill(0),
    scoresAfter: Array(n).fill(0),
  }
}

describe('bestHandOf', () => {
  it('picks the biggest hand in the game', () => {
    const history = [
      deal({ dealt: ['AS 2H 3C 9D KS QH', '4S 6H 8C 10D JS KC'], thrown: ['KS QH', 'JS KC'], starter: '7D' }),
      deal({ dealer: 1, dealt: ['5H 5S 5D JC 2S 3S', 'AH 2D 4C 6S 8H 10C'], thrown: ['2S 3S', '8H 10C'], starter: '5C' }),
    ]
    const best = bestHandOf(history)!
    expect(best).toMatchObject({ dealNo: 2, seat: 0, item: 'hand', points: 29 })
    expect(best.cards).toEqual(parseCards('5H 5S 5D JC'))
    expect(best.starter).toBe(parseCard('5C'))
    expect(best.combos.reduce((n, c) => n + c.points, 0)).toBe(29)
  })

  it('builds the crib from every thrown card and the extra card in a 3-player deal', () => {
    const history = [
      deal({
        dealer: 2,
        dealt: ['AS 2S 9H KC QD', '3H 8D 9C KD JH', '4C 6D 7S 10H JD'],
        thrown: ['5H', '5S', '5D'],
        extra: 'JC',
        starter: '5C',
      }),
    ]
    const best = bestHandOf(history)!
    expect(best).toMatchObject({ dealNo: 1, seat: 2, item: 'crib', points: 29 })
    expect([...best.cards].sort()).toEqual(parseCards('5H 5S 5D JC').sort())
  })

  it('skips hands and cribs whose cards are not all known', () => {
    // Old saved game: only seat 1's cards kept. Seat 0's 29 is unknown, and so is the crib.
    const history = [
      deal({ dealt: ['', '2H 3D 4C 9S KD QC'], thrown: ['', 'KD QC'], starter: '9H' }),
    ]
    const best = bestHandOf(history)!
    expect(best).toMatchObject({ seat: 1, item: 'hand' })
    expect(best.cards).toEqual(parseCards('2H 3D 4C 9S'))
  })

  it('skips deals with no starter and hands that were never counted', () => {
    expect(bestHandOf([deal({ dealt: ['5H 5S 5D JC 2S 3S', 'AH 2D 4C 6S 8H 10C'], thrown: ['2S 3S', '8H 10C'], starter: null })])).toBeNull()
    const best = bestHandOf([
      deal({ dealt: ['5H 5S 5D JC 2S 3S', '2H 3D 4C 9S KD QC'], thrown: ['2S 3S', 'KD QC'], starter: '9H', uncounted: [0], crib: false }),
    ])!
    expect(best).toMatchObject({ seat: 1, item: 'hand' })
  })

  it('prefers a hand over a crib on a tie, then the earlier deal', () => {
    // Deal 1: the crib 5S 10H 5D JC with starter KS is 14. Deal 2: seat 1's hand 5C 5H 10D JD with starter KS is 14 too.
    const cribFirst = [
      deal({ dealt: ['AH 2H 3H 7C 5S 10H', '4C 6D 8S 9D 5D JC'], thrown: ['5S 10H', '5D JC'], starter: 'KS' }),
      deal({ dealt: ['AD 2D 3D 7C 8C 9C', '5C 5H 10D JD 2C 4S'], thrown: ['8C 9C', '2C 4S'], starter: 'KS' }),
    ]
    expect(bestHandOf(cribFirst.slice(0, 1))).toMatchObject({ points: 14, item: 'crib' })
    expect(bestHandOf(cribFirst)).toMatchObject({ points: 14, item: 'hand', dealNo: 2, seat: 1 })

    const twoHands = [
      deal({ dealt: ['AD 2D 3D 7C 8C 9C', '5C 5H 10D JD 2C 4S'], thrown: ['8C 9C', '2C 4S'], starter: 'KS', crib: false }),
      deal({ dealt: ['5C 5H 10D JD 2C 4S', 'AD 2D 3D 7C 8C 9C'], thrown: ['2C 4S', '8C 9C'], starter: 'KS', crib: false }),
    ]
    expect(bestHandOf(twoHands)).toMatchObject({ points: 14, dealNo: 1, seat: 1 })
  })

  it('returns null when nothing is known or the best is 0', () => {
    expect(bestHandOf([])).toBeNull()
    expect(bestHandOf([deal({ dealt: ['', ''], thrown: ['', ''], starter: '5C' })])).toBeNull()
    // Both hands score nothing; the crib was never counted.
    expect(bestHandOf([
      deal({ dealt: ['2S 4H 6C 8D QS KD', 'AS 3H 9C KD 7S 8S'], thrown: ['QS KD', '7S 8S'], starter: 'QH', crib: false }),
    ])).toBeNull()
  })
})
