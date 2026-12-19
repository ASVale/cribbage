import { describe, expect, it } from 'vitest'
import type { GameEvent, SeatInfo } from '../../engine/types'
import { viewFor } from '../../engine/game'
import { EMOTES } from '../../net/validate'
import { moodArt, PEOPLE } from '../kit/people'
import { newGame } from './fixtures'
import { alexPlays, momentsIn } from './Moments'
import { versusMoment } from './talk'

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
  it('at Christmas snows on the winner and drops sprouts on the phone that lost; beans fall for Alex only in the bean hat', () => {
    expect(momentsIn([over(0)], view, [0], true)).toEqual([{ kind: 'win', beans: false, fall: 'snow' }])
    expect(momentsIn([over(1)], view, [0], true)).toEqual([{ kind: 'win', fall: 'sprouts' }])
    // Pass and play: the phone holds the winner, so it snows.
    expect(momentsIn([over(1)], view, [0, 1], true)).toEqual([{ kind: 'win', beans: false, fall: 'snow' }])
    // Somebody only watching gets nothing.
    expect(momentsIn([over(1)], view, [], true)).toEqual([])
    expect(momentsIn([points(29, 'hand')], view, [0], true)).toMatchObject([{ kind: 'perfect', fall: 'snow' }])
    const withAlex = { ...view, seats: [view.seats[0], { ...view.seats[1], avatar: 'preset:alex' }] }
    expect(momentsIn([over(0)], withAlex, [0], true)).toMatchObject([{ kind: 'win', beans: true }])
    // His picture wears a Santa hat, a crown or another hat: no beans. Snow at Christmas, confetti otherwise.
    expect(momentsIn([over(0)], withAlex, [0], true, false)).toEqual([{ kind: 'win', beans: false, fall: 'snow' }])
    expect(momentsIn([over(0)], withAlex, [0], false, false)).toEqual([{ kind: 'win', beans: false }])
    expect(momentsIn([points(29, 'hand')], withAlex, [0], false, false)).toMatchObject([{ kind: 'perfect', beans: false }])
  })
})

describe('moodArt', () => {
  it('has every reaction for every person, and none for other pictures', () => {
    for (const p of PEOPLE) for (const e of EMOTES) expect(moodArt(p.id, e), `${p.id} ${e}`).not.toBeNull()
    expect(moodArt('fox', 'nice')).toBeNull()
  })
})

describe('the screen before the first cut', () => {
  const seat = (id: string, kind: 'human' | 'bot' = 'human'): SeatInfo => ({ id, name: id, avatar: `preset:${id}`, kind })
  const table = (seats: SeatInfo[], id: string) => ({ ...viewFor(newGame(seats.length as 2 | 3), 0), seats, id })
  const games = Array.from({ length: 40 }, (_, i) => `game-${i * 7919}`)

  it('shows all three at a table for three, on every phone, and all three have a line', () => {
    const trio = [seat('rachel'), seat('richard'), seat('helena')]
    for (const g of games) for (const me of [0, 1, 2]) {
      const m = versusMoment(table(trio, g), [me])
      if (m?.kind !== 'versus') throw new Error('nothing shown')
      expect(m.lines.map(l => l.seat).sort()).toEqual([0, 1, 2])
      expect(m.lines.map(l => !!l.text)).toEqual([true, true, true])
      for (const l of m.lines) expect(l.profile).toBe(trio[l.seat])
      // Each phone reads out the other two, never its owner.
      for (const l of m.lines) expect(l.aloud).toBe(l.seat !== me)
    }
  })

  it('somebody at a table for three who is not one of the people stands with the two who speak, without a line', () => {
    const seats = [seat('rachel'), seat('fox'), seat('richard')]
    for (const g of games) for (const me of [0, 1, 2]) {
      const m = versusMoment(table(seats, g), [me])
      if (m?.kind !== 'versus') throw new Error('nothing shown')
      expect(m.lines.map(l => l.seat).sort()).toEqual([0, 1, 2])
      expect(m.lines.map(l => !!l.text)).toEqual([true, true, false])
      expect(m.lines[2]).toMatchObject({ seat: 1, aloud: false })
    }
  })

  it('with two at the table nothing is added: both speak', () => {
    const m = versusMoment(table([seat('rachel'), seat('richard')], 'g'), [0])
    expect(m).toMatchObject({ kind: 'versus', lines: [{ text: expect.stringMatching(/./) }, { text: expect.stringMatching(/./) }] })
    expect(m?.kind === 'versus' && m.lines).toHaveLength(2)
  })

  it('a computer opponent who greets a table of three faces both of the others', () => {
    const m = versusMoment(table([seat('fox'), seat('rachel', 'bot'), seat('owl')], 'g'), [0])
    expect(m).toMatchObject({ kind: 'versus', lines: [{ seat: 1, text: expect.stringMatching(/./) }, { seat: 2, text: '' }, { seat: 0, text: '' }] })
    expect(versusMoment(table([seat('fox'), seat('rachel', 'bot')], 'g'), [0])).toMatchObject({ lines: [{ seat: 1 }, { seat: 0, text: '', aloud: false }] })
  })

  it('is skipped when nobody at the table has anything to say', () => {
    expect(versusMoment(table([seat('fox'), seat('owl'), seat('bear')], 'g'), [0])).toBeNull()
  })
})
