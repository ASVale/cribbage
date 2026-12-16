import { describe, expect, it } from 'vitest'
import { reduce, waitingFor } from './game'
import { mulberry32, shuffled } from './rng'
import { checkGame, fail, FULL, randomAction, simulate } from './simulate'

/** Lets the vitest worker report between batches of games. */
const breathe = () => new Promise(r => setTimeout(r, 0))

describe('random games', () => {
  const GAMES = 50
  for (const players of [2, 3] as const)
    for (const scoring of ['warn', 'lost', 'muggins'] as const)
      it(`${GAMES} games, ${players} players, ${scoring}`, async () => {
        for (let g = 0; g < GAMES; g++) {
          if (g % 10 === 0) await breathe()
          const { s, events } = simulate(players, scoring, g + players * 100000, g % 5 ? 61 : 121)
          checkGame(s, events)
        }
      })
})

describe('determinism', () => {
  it('the same seed and actions give the same game', () => {
    const a = simulate(3, 'muggins', 99).s
    const b = simulate(3, 'muggins', 99).s
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(JSON.stringify(simulate(3, 'muggins', 100).s)).not.toBe(JSON.stringify(a))
    expect(shuffled(FULL, 5)).toEqual(shuffled(FULL, 5))
  })
  it('reduce never mutates its input', () => {
    simulate(2, 'muggins', 4, 121, s => {
      const before = JSON.stringify(s)
      const w = waitingFor(s)
      if (w.length) reduce(s, w[0], randomAction(s, w[0], mulberry32(1)))
      if (JSON.stringify(s) !== before) fail('mutated')
    })
  })
})
