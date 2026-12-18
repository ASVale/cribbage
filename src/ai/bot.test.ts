import { describe, expect, it } from 'vitest'
import { createGame, createPosition, reduce, viewFor, waitingFor } from '../engine/game'
import { mulberry32 } from '../engine/rng'
import { parseCards, pegCombos, sumPoints } from '../engine/score'
import type { BotLevel, GameConfig, GameState, ScoringMode, SeatInfo } from '../engine/types'
import { chooseAction, pegOut, rankPoints } from './bot'

const seat = (i: number, level: BotLevel): SeatInfo =>
  ({ id: `b${i}`, name: `Bot ${i}`, avatar: 'preset:a', kind: 'bot', botLevel: level })

interface Result { state: GameState; badClaims: number[]; slowest: number }

function playGame(config: GameConfig, levels: BotLevel[], seed: number): Result {
  let state = createGame(config, levels.map((l, i) => seat(i, l)), seed, { now: 0 })
  const random = mulberry32(seed ^ 0x5bd1e995)
  const badClaims = levels.map(() => 0)
  let lastEvent = 0, slowest = 0
  for (let step = 0; state.phase !== 'gameOver'; step++) {
    if (step > 20000) throw new Error('game did not finish')
    const seats = waitingFor(state)
    expect(seats.length).toBeGreaterThan(0)
    const s = seats[0]
    const start = performance.now()
    const action = chooseAction(viewFor(state, s), levels[s], random)
    slowest = Math.max(slowest, performance.now() - start)
    expect(action).not.toBeNull()
    const res = reduce(state, s, action!)
    if (!res.ok) throw new Error(`illegal ${JSON.stringify(action)} in ${state.phase}: ${res.error}`)
    state = res.state
    for (const e of state.events) {
      if (e.n <= lastEvent) continue
      if (e.type === 'badClaim') badClaims[e.seat]++
    }
    lastEvent = state.events[state.events.length - 1]?.n ?? lastEvent
    for (const other of [0, 1, 2].slice(0, config.players)) {
      if (!waitingFor(state).includes(other)) expect(chooseAction(viewFor(state, other), levels[other], random)).toBeNull()
    }
  }
  return { state, badClaims, slowest }
}

const modes: ScoringMode[] = ['warn', 'lost', 'muggins']

describe('bot legality', () => {
  for (const players of [2, 3] as const)
    for (const scoring of modes)
      it(`plays full games with ${players} players in ${scoring} mode`, () => {
        const levels: BotLevel[] = ['easy', 'medium', 'hard']
        for (let g = 0; g < 6; g++) {
          const ls = Array.from({ length: players }, (_, i) => levels[(g + i) % 3])
          const { state, badClaims } = playGame({ players, target: g % 3 === 2 ? 61 : 121, scoring }, ls, 100 * g + players)
          expect(state.winner).not.toBeNull()
          expect(Math.max(...state.scores)).toBe(state.config.target)
          // Bots only claim real combinations.
          expect(badClaims.reduce((a, b) => a + b, 0)).toBe(0)
        }
      })

  it('stays fast', () => {
    const { slowest } = playGame({ players: 2, target: 121, scoring: 'muggins' }, ['hard', 'hard'], 9)
    console.log(`slowest hard decision: ${slowest.toFixed(1)} ms`)
    expect(slowest).toBeLessThan(500) // about 3 ms when idle
  })

  it('keeps the fives as dealer with 5-5-J-Q-K', () => {
    const state = createPosition({
      config: { players: 2, target: 121, scoring: 'warn' }, seats: [seat(0, 'hard'), seat(1, 'hard')], seed: 1,
      dealer: 1, scores: [0, 0], seat0Cards: parseCards('5S 5H JC QD KH 2C'),
    })
    const a = chooseAction(viewFor(state, 0), 'hard')
    expect(a?.type).toBe('discard')
    if (a?.type === 'discard') expect(a.cards.map(c => c % 13)).not.toContain(4)
  })
})

async function match(a: BotLevel, b: BotLevel, games: number, scoring: ScoringMode) {
  let wins = 0
  for (let g = 0; g < games; g++) {
    // Long matches yield now and then so the test worker can keep talking to vitest.
    if (g % 10 === 0) await new Promise(r => setTimeout(r, 0))
    // Alternate seats so the first deal does not favour one side.
    const levels: BotLevel[] = g % 2 ? [a, b] : [b, a]
    const { state } = playGame({ players: 2, target: 121, scoring }, levels, 7000 + g)
    if (levels[state.winner!] === a) wins++
  }
  return wins / games
}

// Split into one test per match so the test worker can report between them.
describe('bot strength (400 games each, lost mode)', () => {
  const rates: Record<string, number> = {}
  it('hard beats easy clearly', async () => {
    rates.he = await match('hard', 'easy', 400, 'lost')
    console.log(`hard vs easy: ${(rates.he * 100).toFixed(1)}%`)
    expect(rates.he).toBeGreaterThan(0.6)
  }, 300000)

  it('medium beats easy 70 to 90% of the time', async () => {
    rates.me = await match('medium', 'easy', 400, 'lost')
    console.log(`medium vs easy: ${(rates.me * 100).toFixed(1)}%`)
    expect(rates.me).toBeGreaterThan(0.7)
    expect(rates.me).toBeLessThan(0.9)
    expect(rates.he).toBeGreaterThan(rates.me - 0.03)
  }, 300000)

  it('hard beats medium', async () => {
    rates.hm = await match('hard', 'medium', 400, 'lost')
    console.log(`hard vs medium: ${(rates.hm * 100).toFixed(1)}%`)
    expect(rates.hm).toBeGreaterThan(0.5)
  }, 300000)
})

describe('thinking the pegging through', () => {
  it('scores a card on ranks alone exactly as the engine does', () => {
    const r = mulberry32(5)
    for (let n = 0; n < 4000; n++) {
      // A legal series: cards added until the next would pass 31.
      const deck = Array.from({ length: 52 }, (_, i) => i).sort(() => r() - 0.5)
      const series: number[] = []
      let count = 0
      for (const c of deck.slice(0, 8)) {
        const v = Math.min(c % 13 + 1, 10)
        if (count + v > 31) break
        expect(rankPoints(series.map(x => x % 13), c % 13, count + v)).toBe(sumPoints(pegCombos([...series, c], null)))
        series.push(c)
        count += v
      }
    }
  })

  it('plays out known endings', () => {
    const [A, FOUR, FIVE, SIX, TEN, K] = [0, 3, 4, 5, 9, 12]
    // Nothing left: nothing more to score.
    expect(pegOut(0, [], [], [], true, 0)).toBe(0)
    // My last card on an empty table: one for last.
    expect(pegOut(0, [], [K], [], true, 0)).toBe(1)
    // Their five on my ten makes fifteen for 2 and last card for 1.
    expect(pegOut(10, [TEN], [], [FIVE], false, 1)).toBe(-3)
    // I hold a five and a ten to their one ten, and lead. Ten first lets them pair it for 2, then I take last: one behind.
    // Five first is better: they make fifteen for 2, I pair their ten for 2 and take last: one ahead.
    expect(pegOut(0, [], [FIVE, TEN], [TEN], true, 0)).toBe(1)
    // At 21 they hold a ten and I hold an ace: they make 31 for 2, then my ace is the last card for 1.
    expect(pegOut(21, [K, K, A], [A], [TEN], false, 1)).toBe(-1)
    // A run: 4-5 on the table, my six makes a run of three and fifteen for 5, and last card for 1.
    expect(pegOut(9, [FOUR, FIVE], [SIX], [], true, -1)).toBe(6)
    // Stuck at 25 with a king while they still hold an ace: they play it, take the go, and my king is last. 0 - 1 + 1.
    expect(pegOut(25, [K, K, FIVE], [K], [A], true, -1)).toBe(0)
  })
})
