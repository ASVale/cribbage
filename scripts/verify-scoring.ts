// Exhaustive check of handCombos: every 4-card hand with every starter (12,994,800 cases) against the
// published distribution of cribbage hand scores. Run: npx tsx scripts/verify-scoring.ts
import { handCombos, sumPoints } from '../src/engine/score'

const PUBLISHED: Record<number, number> = {
  0: 1009008, 1: 99792, 2: 2813796, 3: 505008, 4: 2855676, 5: 697508, 6: 1800268, 7: 751324, 8: 1137236,
  9: 361224, 10: 388740, 11: 51680, 12: 317340, 13: 19656, 14: 90100, 15: 9168, 16: 58248, 17: 11196,
  18: 2708, 19: 0, 20: 8068, 21: 2496, 22: 444, 23: 356, 24: 3680, 25: 0, 26: 0, 27: 0, 28: 76, 29: 4,
}

const started = Date.now()
const counts = new Array(30).fill(0)
let total = 0
let sum = 0
for (let a = 0; a < 52; a++)
  for (let b = a + 1; b < 52; b++)
    for (let c = b + 1; c < 52; c++)
      for (let d = c + 1; d < 52; d++)
        for (let s = 0; s < 52; s++) {
          if (s === a || s === b || s === c || s === d) continue
          const points = sumPoints(handCombos([a, b, c, d], s, false))
          counts[points]++
          total++
          sum += points
        }

let ok = total === 12994800
for (let p = 0; p < 30; p++) {
  const match = counts[p] === PUBLISHED[p]
  if (!match) ok = false
  if (counts[p] || PUBLISHED[p]) console.log(`${String(p).padStart(2)}  ${String(counts[p]).padStart(8)}  ${match ? 'ok' : `expected ${PUBLISHED[p]}`}`)
}
console.log(`hands ${total}, mean ${(sum / total).toFixed(4)}, ${((Date.now() - started) / 1000).toFixed(1)} s`)
console.log(ok ? 'PASS: matches the published distribution' : 'FAIL')
process.exit(ok ? 0 : 1)
