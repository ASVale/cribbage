import { describe, expect, it } from 'vitest'
import { createGame, reduce, viewFor, waitingFor } from '../engine/game'
import { mulberry32 } from '../engine/rng'
import type { GameConfig, GameState, SeatInfo } from '../engine/types'
import { chooseAction } from './bot'
import { BOSS_ID, FAMILY_IDS, GUEST_ID, HEAD_START, LADDER, OPPONENTS, beatenIn, headStart, opponentOf, opponentSeat, type OpponentId } from './family'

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

  it('is a ladder: youngest first, slipping less at every step, and nobody on it is easy', () => {
    expect([...LADDER]).toEqual(['jack', 'adam', 'simon', 'rachel', 'helena', 'richard'])
    expect(LADDER).not.toContain('alex')
    const styles = [...LADDER, BOSS_ID].map(id => OPPONENTS[id as OpponentId].style)
    for (const st of styles) expect(st.deep).toBe(true)
    // The one dial: each step slips less than the one before, down to never.
    LADDER.forEach((_, i) => {
      if (!i) return
      expect(styles[i].hasty ?? 0).toBeLessThan(styles[i - 1].hasty ?? 0)
      expect(styles[i].loose ?? 0).toBeLessThan(styles[i - 1].loose ?? 0)
      expect(styles[i].mug!).toBeGreaterThanOrEqual(styles[i - 1].mug!)
    })
    for (const id of ['richard', BOSS_ID] as const) expect([OPPONENTS[id].style.hasty, OPPONENTS[id].style.loose, OPPONENTS[id].style.mug]).toEqual([undefined, undefined, 1])

    // The order itself is measured over thousands of games by scripts/ladder.ts. Here: the first step is no pushover.
    const wins = (a: SeatInfo, b: SeatInfo, games: number) => {
      let n = 0
      for (let g = 0; g < games; g++) {
        // Take turns to sit first, so neither side gets the better of the cut.
        const seats = g % 2 ? [b, a] : [a, b]
        if (seats[playGame({ players: 2, target: 121, scoring: 'warn' }, seats, 7000 + g).winner!] === a) n++
      }
      return n / games
    }
    const jack = wins(opponentSeat('jack'), plainBot('easy'), 100)
    console.log(`Jack vs the easy computer player: ${(jack * 100).toFixed(1)}%`)
    expect(jack).toBeGreaterThan(0.62)
  }, 60_000)

  it('gives the last opponent a head start in a game for two, and nobody else', () => {
    const me: SeatInfo = { id: 'me', name: 'Me', avatar: 'preset:themuggins', kind: 'human' }
    expect(headStart([me, opponentSeat(BOSS_ID)])).toEqual([0, HEAD_START])
    expect(headStart([opponentSeat(BOSS_ID), me])).toEqual([HEAD_START, 0])
    // A person wearing his picture gets nothing, and neither does anyone on the ladder or the visitor.
    for (const id of [...LADDER, GUEST_ID, 'alex'] as OpponentId[]) expect(headStart([me, opponentSeat(id)])).toEqual([0, 0])
    expect(headStart([me, opponentSeat(BOSS_ID), opponentSeat('jack')])).toEqual([0, 0, 0])
    expect(HEAD_START).toBeGreaterThanOrEqual(10)
    expect(HEAD_START).toBeLessThanOrEqual(30)

    const state = createGame({ players: 2, target: 121, scoring: 'muggins' }, [me, opponentSeat(BOSS_ID)], 3, { now: 0, start: headStart([me, opponentSeat(BOSS_ID)]) })
    expect(state.scores).toEqual([0, HEAD_START])
    expect(viewFor(state, 0).scores).toEqual([0, HEAD_START])
    // Never enough to skunk before a card is played: at most a quarter of the game, whatever is asked for.
    expect(createGame({ players: 2, target: 61, scoring: 'warn' }, [me, opponentSeat(BOSS_ID)], 3, { start: [500, -4] }).scores).toEqual([15, 0])
    expect(createGame({ players: 2, target: 121, scoring: 'warn' }, [me, opponentSeat('jack')], 3).scores).toEqual([0, 0])
  })

  it('with a head start the game still ends at the target, with the lead counted', () => {
    const seats = [plainBot('hard'), opponentSeat(BOSS_ID)]
    let state = createGame({ players: 2, target: 121, scoring: 'muggins' }, seats, 11, { now: 0, start: headStart(seats) })
    const random = mulberry32(99)
    while (state.phase !== 'gameOver') {
      const s = waitingFor(state)[0]
      const res = reduce(state, s, chooseAction(viewFor(state, s), 'hard', random)!)
      if (!res.ok) throw new Error(res.error)
      state = res.state
    }
    expect(Math.max(...state.scores)).toBe(121)
    // Everything the last opponent pegged, plus the lead, is his score (or more, if he went out mid-count).
    const pegged = state.history.reduce((n, d) => n + d.pegged[1] + d.muggins[1] + (d.hands[1]?.taken ?? 0) + (d.heels && d.dealer === 1 ? 2 : 0) + (d.dealer === 1 ? d.crib?.taken ?? 0 : 0), 0)
    if (state.winner === 0) expect(pegged + HEAD_START).toBe(state.scores[1])
    else expect(pegged + HEAD_START).toBeGreaterThanOrEqual(121)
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

  it('counts the other side in pairs, never a partner or a mate', () => {
    const me = { id: 'me', name: 'Me', avatar: 'preset:rachel', kind: 'human' as const }
    const base = {
      id: 'g', mode: 'bot' as const, startedAt: 0, endedAt: 1, config: { players: 4 as const, target: 121 as const, scoring: 'warn' as const, pairs: true },
      seats: [me, opponentSeat('jack'), opponentSeat('adam'), opponentSeat('simon')],
      mySeat: 0, scores: [121, 90, 121, 90], winner: 0, skunks: [0, 0, 0, 0] as (0 | 1 | 2)[], history: [],
    }
    // Seat 2 is my partner, so Adam is not beaten; Jack and Simon are.
    expect(beatenIn(base).sort()).toEqual(['jack', 'simon'])
    // The partner winning is my win too.
    expect(beatenIn({ ...base, winner: 2 }).sort()).toEqual(['jack', 'simon'])
    expect(beatenIn({ ...base, winner: 1 })).toEqual([])
    expect(beatenIn({ ...base, winner: 3 })).toEqual([])
    // Five in pairs: three seats, a mate on each of two.
    const five = {
      ...base, config: { players: 3 as const, target: 121 as const, scoring: 'warn' as const },
      seats: [{ ...me, mate: opponentSeat('rachel') }, { ...opponentSeat('jack'), mate: opponentSeat('helena') }, opponentSeat('simon')],
      scores: [121, 90, 80], winner: 0,
    }
    expect(beatenIn(five).sort()).toEqual(['helena', 'jack', 'simon'])
    expect(beatenIn({ ...five, winner: 2 })).toEqual([])
  })
})
