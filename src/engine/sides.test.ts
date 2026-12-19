import { describe, expect, it } from 'vitest'
import { createGame, reduce, toRecord, viewFor, waitingFor } from './game'
import { dealtTo, partnerOf, sameSide, sideCount, sideOf, sideSeats, throwsOf } from './sides'
import { checkGame, simulate } from './simulate'
import type { GameConfig, GameState, Players, ScoringMode, SeatInfo } from './types'

const seats = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: 'preset:fox', kind: 'bot', botLevel: 'easy' }))
const cfg = (players: Players, pairs = false, scoring: ScoringMode = 'lost'): GameConfig => ({ players, target: 121, scoring, pairs })

/** Cut for deal with distinct cards until somebody deals. */
function dealt(config: GameConfig, seed = 3): GameState {
  let s = createGame(config, seats(config.players), seed, { now: 0 })
  for (let i = 0; s.phase === 'cutForDeal' && i < 200; i++) {
    const seat = waitingFor(s)[0]
    const r = reduce(s, seat, { type: 'cutForDeal', index: (i * 7) % 52 })
    if (r.ok) s = r.state
  }
  expect(s.phase).toBe('discard')
  return s
}

describe('sides', () => {
  it('everyone alone without pairs, and at sizes pairs do not fit', () => {
    for (const p of [2, 3, 4, 5, 6] as const) expect(sideCount({ players: p })).toBe(p)
    for (const p of [2, 3, 5] as const) expect(sideCount({ players: p, pairs: true })).toBe(p)
  })
  it('partners sit opposite', () => {
    expect([0, 1, 2, 3].map(x => sideOf({ players: 4, pairs: true }, x))).toEqual([0, 1, 0, 1])
    expect([0, 1, 2, 3, 4, 5].map(x => sideOf({ players: 6, pairs: true }, x))).toEqual([0, 1, 2, 0, 1, 2])
    expect(partnerOf({ players: 4, pairs: true }, 1)).toBe(3)
    expect(partnerOf({ players: 6, pairs: true }, 5)).toBe(2)
    expect(partnerOf({ players: 4 }, 1)).toBe(null)
    expect(sideSeats({ players: 6, pairs: true }, 1)).toEqual([1, 4])
    expect(sameSide({ players: 4, pairs: true }, 0, 2)).toBe(true)
    expect(sameSide({ players: 4, pairs: true }, 0, 1)).toBe(false)
  })
})

describe('the deal at every size', () => {
  for (const [players, pairs] of [[2, false], [3, false], [4, false], [4, true], [5, false], [6, false], [6, true]] as const) {
    it(`${players} players${pairs ? ' in pairs' : ''}: four cards a hand and four in the crib`, () => {
      const config = cfg(players, pairs)
      let s = dealt(config)
      const d = s.dealer
      const sizes = s.hands.map(h => h.length)
      expect(sizes).toEqual(sizes.map((_, x) => dealtTo(config, d, x)))
      const throwers = sizes.filter((_, x) => throwsOf(config, d, x) > 0).length
      expect(s.crib.length + sizes.reduce((a, x) => a + x - 4, 0)).toBe(4)
      expect(throwers).toBe(Math.min(players, 4))
      // Seats dealt four have nothing to throw and are not waited for.
      expect(waitingFor(s).sort()).toEqual(sizes.map((n, x) => (n > 4 ? x : -1)).filter(x => x >= 0))
      for (const seat of waitingFor(s)) {
        const n = throwsOf(config, d, seat)
        expect(reduce(s, seat, { type: 'discard', cards: s.hands[seat].slice(0, n + 1) }).ok).toBe(false)
        const r = reduce(s, seat, { type: 'discard', cards: s.hands[seat].slice(0, n) })
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
      }
      expect(s.phase).toBe('cutStarter')
      expect(s.crib).toHaveLength(4)
      expect(s.hands.every(h => h.length === 4)).toBe(true)
      expect(new Set([...s.deck, ...s.hands.flat(), ...s.crib]).size).toBe(52)
    })
  }
  it('with five the dealer is dealt four; with six, one more seat', () => {
    expect([0, 1, 2, 3, 4].map(x => dealtTo({ players: 5 }, 2, x))).toEqual([5, 5, 4, 5, 5])
    expect([0, 1, 2, 3, 4, 5].map(x => dealtTo({ players: 6 }, 2, x))).toEqual([5, 4, 4, 5, 5, 5])
    expect([0, 1, 2, 3, 4, 5].map(x => dealtTo({ players: 6, pairs: true }, 2, x))).toEqual([5, 5, 4, 5, 5, 4])
  })
})

describe('whole games', () => {
  for (const [players, pairs] of [[4, false], [4, true], [5, false], [6, false], [6, true]] as const)
    for (const scoring of ['lost', 'warn', 'muggins'] as const)
      it(`${players} players${pairs ? ' in pairs' : ''}, ${scoring}: random games hold together`, () => {
        for (let seed = 1; seed <= 12; seed++) {
          const { s, events } = simulate(players, scoring, seed, seed % 3 ? 121 : 61, undefined, pairs)
          checkGame(s, events)
          const config = s.config
          // Partners finish level, and nobody on the winning side is skunked.
          s.scores.forEach((x, i) => expect(x).toBe(s.scores[sideOf(config, i)]))
          const rec = toRecord(s, 'bot', 0, 1)
          rec.skunks.forEach((k, i) => sameSide(config, i, s.winner!) && expect(k).toBe(0))
          expect(viewFor(s, players - 1).scores).toEqual(s.scores)
        }
      })
  it('in pairs nobody takes muggins from their partner', () => {
    let seen = 0
    for (let seed = 1; seed <= 6; seed++)
      simulate(4, 'muggins', seed, 121, s => {
        if (s.phase !== 'muggins') return
        seen++
        expect(s.claim!.pending).not.toContain(partnerOf(s.config, s.claim!.seat))
        expect(s.claim!.pending.length).toBeLessThanOrEqual(2)
      }, true)
    expect(seen).toBeGreaterThan(0)
  })
  it('points pegged by one partner move both', () => {
    const { events, s } = simulate(4, 'lost', 5, 61, undefined, true)
    const e = events.find(x => x.type === 'points')!
    expect(e.type === 'points' && e.to - e.from).toBeGreaterThan(0)
    expect(s.scores[0]).toBe(s.scores[2])
    expect(s.scores[1]).toBe(s.scores[3])
  })
})
