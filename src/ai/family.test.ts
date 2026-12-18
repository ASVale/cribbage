import { describe, expect, it } from 'vitest'
import { createGame, reduce, viewFor, waitingFor } from '../engine/game'
import { mulberry32 } from '../engine/rng'
import type { GameConfig, GameState, SeatInfo } from '../engine/types'
import { chooseAction } from './bot'
import { BOSS_ID, FAMILY_IDS, OPPONENTS, beatenIn, opponentOf, opponentSeat, type OpponentId, GUEST_ID } from './family'

function playGame(config: GameConfig, seats: SeatInfo[], seed: number): GameState {
  let state = createGame(config, seats, seed, { now: 0 })
  const random = mulberry32(seed ^ 0x5bd1e995)
  let bad = 0
  for (let step = 0; state.phase !== 'gameOver'; step++) {
    if (step > 20000) throw new Error('game did not finish')
    const s = waitingFor(state)[0]
    const action = chooseAction(viewFor(state, s), seats[s].botLevel ?? 'medium', random)
    const res = reduce(state, s, action!)
    if (!res.ok) throw new Error(`illegal ${JSON.stringify(action)} by ${seats[s].name} in ${state.phase}: ${res.error}`)
    bad += res.state.events.filter(e => e.type === 'badClaim' && e.n > (state.events[state.events.length - 1]?.n ?? 0)).length
    state = res.state
  }
  expect(bad).toBe(0)
  return state
}

const everyone: OpponentId[] = [...FAMILY_IDS, BOSS_ID, GUEST_ID]
const plainBot = (level: 'easy' | 'medium' | 'hard'): SeatInfo => ({ id: `bot-${level}`, name: level, avatar: `preset:bot-${level}`, kind: 'bot', botLevel: level })

describe('the family as opponents', () => {
  it('is recognised only when the computer wears one of their faces', () => {
    for (const id of everyone) {
      const s = opponentSeat(id)
      expect(opponentOf(s)).toBe(OPPONENTS[id])
      expect(s.botLevel).toBe(OPPONENTS[id].style.level)
      expect(s.name.length).toBeLessThanOrEqual(16)
      expect(opponentOf({ ...s, kind: 'human' })).toBeNull()
    }
    expect(opponentOf(plainBot('hard'))).toBeNull()
    expect(opponentOf(undefined)).toBeNull()
  })

  it('plays whole games legally in every scoring mode, each in their own style', () => {
    everyone.forEach((id, i) => {
      const other = everyone[(i + 3) % everyone.length]
      for (const scoring of ['warn', 'lost', 'muggins'] as const) {
        const state = playGame({ players: 2, target: 61, scoring }, [opponentSeat(id), opponentSeat(other)], 31 * i + scoring.length)
        expect(Math.max(...state.scores)).toBe(61)
      }
    })
    const three = playGame({ players: 3, target: 61, scoring: 'muggins' }, [opponentSeat('adam'), opponentSeat('helena'), opponentSeat('richard')], 5)
    expect(three.winner).not.toBeNull()
  })

  it('keeps the gentle one gentle and the last one hard to beat', () => {
    const wins = (a: SeatInfo, b: SeatInfo, games: number) => {
      let n = 0
      for (let g = 0; g < games; g++) {
        // Take turns to sit first, so neither side gets the better of the cut.
        const seats = g % 2 ? [b, a] : [a, b]
        if (seats[playGame({ players: 2, target: 121, scoring: 'muggins' }, seats, 7000 + g).winner!] === a) n++
      }
      return n / games
    }
    const king = wins(opponentSeat(BOSS_ID), plainBot('medium'), 120)
    const jack = wins(opponentSeat('jack'), plainBot('medium'), 120)
    console.log(`The Muggins vs medium: ${(king * 100).toFixed(1)}%, Jack vs medium: ${(jack * 100).toFixed(1)}%`)
    expect(king).toBeGreaterThan(0.5)
    expect(jack).toBeLessThan(0.4)
  })

  it('counts a win over them, not a loss, a person or a daily play-out', () => {
    const base = {
      id: 'g', mode: 'bot' as const, startedAt: 0, endedAt: 1, config: { players: 2 as const, target: 121 as const, scoring: 'warn' as const },
      seats: [{ id: 'me', name: 'Me', avatar: 'preset:rachel', kind: 'human' as const }, opponentSeat('rachel')],
      mySeat: 0, scores: [121, 90], winner: 0, skunks: [0, 0] as (0 | 1 | 2)[], history: [],
    }
    expect(beatenIn(base)).toEqual(['rachel'])
    expect(beatenIn({ ...base, winner: 1 })).toEqual([])
    expect(beatenIn({ ...base, mode: 'daily' })).toEqual([])
    expect(beatenIn({ ...base, seats: [base.seats[0], { ...base.seats[1], kind: 'human' }] })).toEqual([])
  })
})
