import { describe, expect, it } from 'vitest'
import { createGame, reduce, viewFor, waitingFor } from '../engine/game'
import { mulberry32 } from '../engine/rng'
import { sameSide, throwsOf } from '../engine/sides'
import type { BotLevel, GameConfig, GameState, Players, ScoringMode, SeatInfo } from '../engine/types'
import { chooseAction } from './bot'

const seat = (i: number, level: BotLevel): SeatInfo =>
  ({ id: `b${i}`, name: `Bot ${i}`, avatar: 'preset:a', kind: 'bot', botLevel: level })

/** Plays a whole game, failing on any refused action, bad claim, or bot that acts out of turn. */
function playGame(config: GameConfig, levels: BotLevel[], seed: number): GameState {
  let state = createGame(config, levels.map((l, i) => seat(i, l)), seed, { now: 0 })
  const random = mulberry32(seed ^ 0x5bd1e995)
  let lastEvent = 0
  for (let step = 0; state.phase !== 'gameOver'; step++) {
    if (step > 30000) throw new Error('game did not finish')
    const waiting = waitingFor(state)
    expect(waiting.length).toBeGreaterThan(0)
    for (let other = 0; other < config.players; other++) {
      if (!waiting.includes(other)) expect(chooseAction(viewFor(state, other), levels[other], random)).toBeNull()
    }
    const s = waiting[0]
    const view = viewFor(state, s)
    const action = chooseAction(view, levels[s], random)
    if (!action) throw new Error(`no action for seat ${s} in ${state.phase}`)
    if (action.type === 'discard') expect(action.cards).toHaveLength(throwsOf(config, state.dealer, s))
    const res = reduce(state, s, action)
    if (!res.ok) throw new Error(`illegal ${JSON.stringify(action)} in ${state.phase}: ${res.error}`)
    state = res.state
    for (const e of state.events) if (e.n > lastEvent && e.type === 'badClaim') throw new Error('a bot claimed something that is not there')
    lastEvent = state.events[state.events.length - 1]?.n ?? lastEvent
  }
  return state
}

const tables: [Players, boolean][] = [[4, false], [5, false], [6, false], [4, true], [6, true]]
const modes: ScoringMode[] = ['warn', 'lost', 'muggins']
const levels: BotLevel[] = ['easy', 'medium', 'hard']

describe('bots at tables of four, five and six', () => {
  for (const [players, pairs] of tables)
    for (const level of levels)
      it(`finish games of ${players}${pairs ? ' in pairs' : ''} at ${level}`, () => {
        for (let g = 0; g < 3; g++) {
          const scoring = modes[g % 3]
          const state = playGame({ players, target: g === 2 ? 61 : 121, scoring, ...(pairs && { pairs }) }, Array(players).fill(level), 31 * g + players)
          expect(state.winner).not.toBeNull()
          expect(Math.max(...state.scores)).toBe(state.config.target)
          if (pairs) for (let s = 0; s < players; s++) expect(state.scores[s]).toBe(state.scores[(s + players / 2) % players])
        }
      })

  it('mixes levels in a pair', () => {
    const state = playGame({ players: 4, target: 121, scoring: 'muggins', pairs: true }, ['hard', 'easy', 'hard', 'easy'], 5)
    expect(sameSide(state.config, 0, 2)).toBe(true)
    expect(state.winner).not.toBeNull()
  })
})
