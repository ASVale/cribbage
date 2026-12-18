import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../engine/types'
import { viewFor } from '../../engine/game'
import { EMOTES } from '../../net/validate'
import { moodArt, PEOPLE } from '../kit/people'
import { newGame } from './fixtures'
import { alexPlays, momentsIn } from './Moments'

const view = viewFor(newGame(2), 0)
const points = (n: number, reason: 'hand' | 'crib' | 'peg' | 'muggins', seat = 0): GameEvent =>
  ({ n: 1, type: 'points', seat, points: n, from: 0, to: n, reason })
const over = (winner: number): GameEvent => ({ n: 2, type: 'gameOver', winner })

describe('momentsIn', () => {
  it('celebrates hands and cribs of 20 or more, by either player, and 29 as the perfect hand', () => {
    expect(momentsIn([points(19, 'hand')], view, [0])).toEqual([])
    expect(momentsIn([points(20, 'hand')], view, [0])).toMatchObject([{ kind: 'hand', points: 20, whose: 'Your hand' }])
    expect(momentsIn([points(24, 'crib', 1)], view, [0])).toMatchObject([{ kind: 'hand', points: 24, seat: 1, whose: "Sam's crib" }])
    expect(momentsIn([points(29, 'hand')], view, [0])).toMatchObject([{ kind: 'perfect' }])
  })
  it('ignores pegging and muggins', () => {
    expect(momentsIn([points(24, 'peg'), points(24, 'muggins')], view, [0])).toEqual([])
  })
  it('rains only on a phone that won, after the hand that won it', () => {
    expect(momentsIn([over(1)], view, [0])).toEqual([])
    expect(momentsIn([points(24, 'hand'), over(0)], view, [0]).map(m => m.kind)).toEqual(['hand', 'win'])
    expect(momentsIn([over(1)], view, [0, 1]).map(m => m.kind)).toEqual(['win'])
  })
  it('drops baked beans only when Alex is at the table, by face or by name', () => {
    expect(momentsIn([over(0)], view, [0])).toEqual([{ kind: 'win', beans: false }])
    const withFace = { ...view, seats: [view.seats[0], { ...view.seats[1], avatar: 'preset:alex' }] }
    expect(momentsIn([over(0)], withFace, [0])).toEqual([{ kind: 'win', beans: true }])
    expect(momentsIn([points(29, 'hand')], withFace, [0])).toMatchObject([{ kind: 'perfect', beans: true }])
    expect(momentsIn([points(29, 'hand')], view, [0])).toMatchObject([{ kind: 'perfect', beans: false }])
    expect(alexPlays([{ name: 'Bob' }, { name: ' alex ' }])).toBe(true)
    expect(alexPlays([{ name: 'Alexander', avatar: 'preset:fox' }])).toBe(false)
  })
  it('at Christmas snows on the winner and drops sprouts on the phone that lost, and beans still fall for Alex', () => {
    expect(momentsIn([over(0)], view, [0], true)).toEqual([{ kind: 'win', beans: false, fall: 'snow' }])
    expect(momentsIn([over(1)], view, [0], true)).toEqual([{ kind: 'win', fall: 'sprouts' }])
    // Pass and play: the phone holds the winner, so it snows.
    expect(momentsIn([over(1)], view, [0, 1], true)).toEqual([{ kind: 'win', beans: false, fall: 'snow' }])
    // Somebody only watching gets nothing.
    expect(momentsIn([over(1)], view, [], true)).toEqual([])
    expect(momentsIn([points(29, 'hand')], view, [0], true)).toMatchObject([{ kind: 'perfect', fall: 'snow' }])
    const withAlex = { ...view, seats: [view.seats[0], { ...view.seats[1], avatar: 'preset:alex' }] }
    expect(momentsIn([over(0)], withAlex, [0], true)).toMatchObject([{ kind: 'win', beans: true }])
  })
})

describe('moodArt', () => {
  it('has every reaction for every person, and none for other pictures', () => {
    for (const p of PEOPLE) for (const e of EMOTES) expect(moodArt(p.id, e), `${p.id} ${e}`).not.toBeNull()
    expect(moodArt('fox', 'nice')).toBeNull()
  })
})
