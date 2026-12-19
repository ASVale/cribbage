import { describe, expect, it } from 'vitest'
import { parseCard } from '../../engine/score'
import { reduce, viewFor } from '../../engine/game'
import { valueOf } from '../../engine/score'
import type { GameState, PlayedCard } from '../../engine/types'
import { naturalPause } from '../../net/session'
import { newGame, playUntil } from './fixtures'
import { at31, justMade31 } from './hold31'

const laid = (cards: string, series: number): PlayedCard[] => cards.split(' ').map((c, i) => ({ card: parseCard(c), seat: i % 2, series }))

describe('a 31 stays on the table for a moment', () => {
  it('knows when the last card made 31 and nothing has been played since', () => {
    const made = laid('KS QH JD AC', 0)
    expect(justMade31({ phase: 'play', series: 1, played: made })).toBe(true)
    // The last card of the deal made it: the hands are being counted.
    expect(justMade31({ phase: 'count', series: 1, played: made })).toBe(true)
    // A card has been played since, the series ended on a go, or the game is over.
    expect(justMade31({ phase: 'play', series: 1, played: [...made, ...laid('4S', 1)] })).toBe(false)
    expect(justMade31({ phase: 'play', series: 1, played: laid('KS QH 9D', 0) })).toBe(false)
    expect(justMade31({ phase: 'gameOver', series: 1, played: made })).toBe(false)
    expect(justMade31({ phase: 'play', series: 0, played: [] })).toBe(false)
  })

  it('in a real game: the view goes back to the finished series, at 31, with nobody able to act', () => {
    const before = playUntil(newGame(2, 'lost', 5), s => s.phase === 'play' && s.turn === 1 && viewFor(s, 0).hand.length > 0
      && viewFor(s, 1).playable.some(c => s.count + valueOf(c) === 31), 5)
    const card = viewFor(before, 1).playable.find(c => before.count + valueOf(c) === 31)!
    const r = reduce(before, 1, { type: 'play', card })
    if (!r.ok) throw new Error(r.error)
    const after: GameState = r.state
    const mine = viewFor(after, 0)
    expect(justMade31(viewFor(before, 0))).toBe(false)
    expect(justMade31(mine)).toBe(true)
    // In the rules the table is already clear and it is my turn.
    expect(mine.count).toBe(0)
    expect(mine.waitingFor).toEqual([0])
    const held = at31(mine)
    expect(held.count).toBe(31)
    expect(held.series).toBe(before.series)
    expect(held.played.filter(x => x.series === held.series).map(x => x.card)).toContain(card)
    expect(held).toMatchObject({ phase: 'play', waitingFor: [], pegAction: null, playable: [], claim: null })
    expect(held.hand).toEqual(mine.hand)
    expect(held.scores).toEqual(mine.scores)
  })

  it('a computer player waits for it too, but only straight after the 31', () => {
    const before = playUntil(newGame(2, 'lost', 5), s => s.phase === 'play' && s.turn === 1 && viewFor(s, 0).hand.length > 0
      && viewFor(s, 1).playable.some(c => s.count + valueOf(c) === 31), 5)
    const card = viewFor(before, 1).playable.find(c => before.count + valueOf(c) === 31)!
    const r = reduce(before, 1, { type: 'play', card })
    if (!r.ok) throw new Error(r.error)
    const next = viewFor(r.state, 0).playable[0]
    const pause = (s: GameState) => Math.min(...Array.from({ length: 40 }, () => naturalPause({ type: 'play', card: next }, s)))
    expect(pause(before)).toBeLessThan(1300)
    expect(pause(r.state)).toBeGreaterThanOrEqual(2300)
    const on = reduce(r.state, 0, { type: 'play', card: next })
    if (!on.ok) throw new Error(on.error)
    expect(pause(on.state)).toBeLessThan(1300)
  })
})
