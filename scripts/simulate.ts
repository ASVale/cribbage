// Plays thousands of random games in every scoring mode and player count, checking engine invariants
// (52 distinct cards, scores equal the points events, history agrees, termination, someone always waited for).
// Run: npx tsx scripts/simulate.ts [gamesPerConfig]
import { checkGame, simulate } from '../src/engine/simulate'

const games = Number(process.argv[2] ?? 1000)
const started = Date.now()
let total = 0
for (const players of [2, 3] as const)
  for (const scoring of ['warn', 'lost', 'muggins'] as const) {
    const t = Date.now()
    let deals = 0
    for (let g = 0; g < games; g++) {
      const { s, events } = simulate(players, scoring, 1_000_000 + g, g % 2 ? 61 : 121)
      checkGame(s, events)
      deals += s.history.length
      total++
    }
    console.log(`${players} players, ${scoring}: ${games} games, ${deals} deals, ok (${((Date.now() - t) / 1000).toFixed(1)} s)`)
  }
console.log(`PASS: ${total} games in ${((Date.now() - started) / 1000).toFixed(1)} s`)
