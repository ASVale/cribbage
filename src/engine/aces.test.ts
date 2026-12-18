import { describe, expect, it } from 'vitest'
import { rankThrows, scoreHand } from '../ai/discard'
import { createGame, reduce } from './game'
import { handCombos, parseCard, parseCards, pegCombos, rankOf, sumPoints, valueOf } from './score'
import type { SeatInfo } from './types'

const seats: SeatInfo[] = [0, 1].map(i => ({ id: `p${i}`, name: `P${i}`, avatar: 'preset:fox', kind: 'human' as const }))
const kinds = (text: string, starter: string) => handCombos(parseCards(text), parseCard(starter), false).map(c => c.kind)

// Aces are low everywhere: they count 1, sit below the two, and never join a king.
describe('aces are low', () => {
  it('an ace counts 1 towards fifteen and thirty-one', () => {
    expect(valueOf(parseCard('AS'))).toBe(1)
    expect(kinds('AS 4H KD 9C', '2D')).toContain('fifteen')                  // ace, four, king
    expect(pegCombos(parseCards('KS QH JD AC'), null).map(c => c.kind)).toEqual(['thirtyone'])
  })

  it('ace, two, three is a run in the hand and in the play', () => {
    expect(kinds('AS 2H 3D 9C', 'KD')).toContain('run')
    expect(pegCombos(parseCards('3S AH 2D'), null).some(c => c.kind === 'run' && c.points === 3)).toBe(true)
  })

  it('queen, king, ace is not a run, in the hand or in the play', () => {
    expect(kinds('QS KH AD 7C', '7D')).not.toContain('run')
    expect(pegCombos(parseCards('QS KH AD'), null).some(c => c.kind === 'run')).toBe(false)
    // The quick scorer the daily hand uses agrees with the full one.
    for (const [hand, starter] of [['QS KH AD 7C', '7D'], ['AS 2H 3D 9C', 'KD'], ['JS QH KD AC', '2D']]) {
      expect(scoreHand(parseCards(hand), parseCard(starter), false)).toBe(sumPoints(handCombos(parseCards(hand), parseCard(starter), false)))
    }
  })

  it('an ace is the lowest cut, so whoever cuts it deals', () => {
    for (const aceSeat of [0, 1]) {
      const s = createGame({ players: 2, target: 121, scoring: 'lost' }, seats, 42, { now: 0 })
      const ace = s.deck.findIndex(c => rankOf(c) === 0), king = s.deck.findIndex(c => rankOf(c) === 12)
      const first = reduce(s, aceSeat, { type: 'cutForDeal', index: ace })
      if (!first.ok) throw new Error(first.error)
      const second = reduce(first.state, 1 - aceSeat, { type: 'cutForDeal', index: king })
      if (!second.ok) throw new Error(second.error)
      expect(second.state.dealer).toBe(aceSeat)
    }
  })

  it('the daily hand of 18 December 2026 rates its aces as a pair, not as high cards', () => {
    const dealt = parseCards('AH AC 4D 6S JD KH')
    const best = rankThrows(dealt, true, 2)[0]
    expect(best.kept).toEqual(parseCards('AH AC 4D KH'))
    // Lowest: a pair and two fifteens (king, four, ace twice). Highest: a 10 or a 4 cut.
    expect([best.handMin, best.handMax]).toEqual([6, 12])
  })
})
