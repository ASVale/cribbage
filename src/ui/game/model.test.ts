import { describe, expect, it } from 'vitest'
import { viewFor } from '../../engine/game'
import type { GameState } from '../../engine/types'
import { newGame, playUntil } from './fixtures'
import { afterCount, countAt, countSteps } from './model'

const counting = (players: 2 | 3, stop: (s: GameState) => boolean, seed: number) => {
  const s = playUntil(newGame(players, 'lost', seed), x => x.phase === 'count' && stop(x), seed)
  expect(s.phase).toBe('count')
  return s
}

describe('the order of the count', () => {
  it('two players: the other hand, the dealer\'s hand, then the dealer\'s crib', () => {
    const s = counting(2, x => x.claim!.item === 'crib' && x.dealer === 0, 9)
    const v = viewFor(s, 0)
    expect(countSteps(v)).toEqual([{ seat: 1, item: 'hand' }, { seat: 0, item: 'hand' }, { seat: 0, item: 'crib' }])
    expect(countAt(v)).toBe(2)
    expect(afterCount(v, 0)).toBe('Next deal')
  })
  it('three players: round the table from the dealer\'s left, and the button names what comes next', () => {
    const s = counting(3, x => x.dealer === 1 && x.claim!.seat === 2, 4)
    expect(countSteps(viewFor(s, 0))).toEqual([{ seat: 2, item: 'hand' }, { seat: 0, item: 'hand' }, { seat: 1, item: 'hand' }, { seat: 1, item: 'crib' }])
    expect(countAt(viewFor(s, 0))).toBe(0)
    expect(afterCount(viewFor(s, 0), 0)).toBe('Next: your hand')
    expect(afterCount(viewFor(s, 1), 1)).toBe(`Next: ${s.seats[0].name}'s hand`)
  })
  it('the dealer is told the crib is next, by whoever is looking', () => {
    const s = counting(2, x => x.claim!.item === 'hand' && x.claim!.seat === x.dealer && x.dealer === 0, 9)
    expect(afterCount(viewFor(s, 0), 0)).toBe('Next: your crib')
    expect(afterCount(viewFor(s, 1), 1)).toBe(`Next: ${s.seats[0].name}'s crib`)
  })
  it('outside the count there is no step', () => {
    expect(countAt(viewFor(newGame(2), 0))).toBe(-1)
  })
})
