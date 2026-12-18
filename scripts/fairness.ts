// Deals a very large number of real hands through the game engine and checks them for any unevenness.
// "secure" is how the app shuffles (fresh from the secure random source for every shuffle); "seeded" is the repeatable
// shuffle the tests use, started from a secure 32-bit number per game, which is how the app shuffled before the fresh-dice change of 2026-12-18.
// Run: npx tsx scripts/fairness.ts [games, default 20000] [secure|seeded|both|rigged, default both]
// "rigged" bends the dice slightly on purpose, to show that these tests do notice.
// Reading the result: "chance" is how often truly random cards would look at least this uneven. Anything from about
// 1 % to 99 % is ordinary. A cluster below 0.1 % would mean something is wrong. Results go in docs/FAIRNESS.md.
import { webcrypto } from 'node:crypto'
import { scoreHand } from '../src/ai/discard'
import { createGame, reduce, waitingFor } from '../src/engine/game'
import { diceFrom, mulberry32, type Dice } from '../src/engine/rng'
import { randomAction } from '../src/engine/simulate'
import type { Action, GameState, SeatInfo } from '../src/engine/types'

const secure: Dice = diceFrom(into => webcrypto.getRandomValues(into))
const seats: SeatInfo[] = [
  { id: 'you', name: 'You', avatar: 'preset:fox', kind: 'human' },
  { id: 'bot', name: 'Computer', avatar: 'preset:bot-hard', kind: 'bot', botLevel: 'hard' },
]

// ---- statistics
const phi = (z: number) => 0.5 * erfc(-z / Math.SQRT2)
function erfc(x: number): number {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z)
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 +
    t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return x >= 0 ? r : 2 - r
}
/** Chance of a chi-square this large or larger with `df` degrees of freedom (Wilson-Hilferty). */
const chiChance = (x: number, df: number) => 1 - phi((Math.cbrt(x / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df)))
const chi = (seen: ArrayLike<number>, expected: (i: number) => number) => {
  let x = 0
  for (let i = 0; i < seen.length; i++) { const e = expected(i); if (e > 0) x += (seen[i] - e) ** 2 / e }
  return x
}
const pct = (p: number) => (p * 100).toFixed(p < 0.01 ? 3 : 1) + ' %'

/** How often each score comes up for four cards and a turned-up card, worked out from every possible hand. */
function exactScores(): number[] {
  const out = new Array(30).fill(0)
  const h = [0, 0, 0, 0]
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) {
    h[0] = a; h[1] = b; h[2] = c; h[3] = d
    for (let s = 0; s < 52; s++) if (s !== a && s !== b && s !== c && s !== d) out[scoreHand(h, s, false)]++
  }
  const total = out.reduce((x, y) => x + y, 0)
  return out.map(x => x / total)
}

function run(label: string, games: number, dice: Dice | undefined, exact: number[]) {
  const t0 = Date.now()
  // Slots: 0-5 the six cards to the non-dealer, 6-11 to the dealer, 12 the turned-up card, 13 a cut for deal.
  const bySlot = Array.from({ length: 14 }, () => new Float64Array(52))
  const bySeat = [new Float64Array(52), new Float64Array(52)]
  const pairs = new Float64Array(52 * 52), serial = new Float64Array(52 * 52), scores = [new Float64Array(30), new Float64Array(30)]
  const sum = { you: 0, bot: 0, dealer: 0, pone: 0, lead: 0, trail: 0, youSq: 0, botSq: 0, leadSq: 0, trailSq: 0, nLead: 0 }
  const fives = [0, 0]
  let deals = 0, cuts = 0, nSerial = 0, cards = 0
  const openings = new Set<string>()
  let repeats = 0
  const seeds = new Uint32Array(1)
  for (let g = 0; g < games; g++) {
    webcrypto.getRandomValues(seeds)
    const r = mulberry32(g * 2654435761)
    let s: GameState = createGame({ players: 2, target: 121, scoring: 'lost' }, seats, seeds[0], { now: 0, dice })
    let lastFirst = -1, seenDeal = 0
    for (let step = 0; s.phase !== 'gameOver'; step++) {
      if (step > 20000) throw new Error('did not finish')
      if (s.dealNo !== seenDeal) {
        // A new deal: look at it before anyone does anything.
        seenDeal = s.dealNo
        deals++
        const d = s.dealer, p = 1 - d
        s.hands[p].forEach((c, i) => bySlot[i][c]++)
        s.hands[d].forEach((c, i) => bySlot[6 + i][c]++)
        for (const seat of [0, 1]) for (const c of s.hands[seat]) { bySeat[seat][c]++; if (c % 13 === 4) fives[seat]++ }
        cards += 12
        pairs[s.hands[p][0] * 52 + s.hands[d][0]]++
        const first = s.hands[0][0]
        if (lastFirst >= 0) { serial[lastFirst * 52 + first]++; nSerial++ }
        lastFirst = first
        if (seenDeal === 1) {
          const key = [...s.hands[0], ...s.hands[1]].join(',')
          if (openings.has(key)) repeats++
          else openings.add(key)
        }
      }
      const seat = waitingFor(s)[0]
      let a: Action = randomAction(s, seat, r)
      if (s.phase === 'cutForDeal') a = { type: 'cutForDeal', index: [0, 51, 25, 13][(g + seat) % 4] }
      if (s.phase === 'cutStarter') {
        // Cut in a set place, never a random one: top, bottom or middle. The deck's shuffle alone must make it fair.
        a = { type: 'cutStarter', index: [0, s.deck.length - 1, 20][s.dealNo % 3] }
      }
      const res = reduce(s, seat, a, dice)
      if (!res.ok) continue
      if (s.phase === 'cutForDeal') { bySlot[13][res.state.cuts[seat] ?? s.deck[0]]++; cuts++ }
      if (s.phase === 'cutStarter') {
        const st = res.state.starter!
        bySlot[12][st]++
        cards++
        // Each player's first four cards with the turned-up card: a random five-card cribbage hand.
        const lead = s.scores[0] === s.scores[1] ? -1 : s.scores[0] > s.scores[1] ? 0 : 1
        for (const who of [0, 1]) {
          const v = scoreHand(s.history[s.history.length - 1].dealt[who].slice(0, 4), st, false)
          scores[who][v]++
          if (who === 0) { sum.you += v; sum.youSq += v * v } else { sum.bot += v; sum.botSq += v * v }
          if (who === s.dealer) sum.dealer += v; else sum.pone += v
          if (lead >= 0) {
            if (who === lead) { sum.lead += v; sum.leadSq += v * v } else { sum.trail += v; sum.trailSq += v * v }
          }
        }
        if (lead >= 0) sum.nLead++
      }
      s = res.state
    }
  }
  const n = deals
  const line = (name: string, value: string, chance: number | null) =>
    console.log(`  ${name.padEnd(58)} ${value.padEnd(26)} ${chance === null ? '' : 'chance ' + pct(chance)}`)
  console.log(`\n${label}: ${games.toLocaleString()} games, ${n.toLocaleString()} deals, ${cards.toLocaleString()} cards looked at (${((Date.now() - t0) / 1000).toFixed(0)} s)`)
  let all = 0
  for (let k = 0; k < 13; k++) all += chi(bySlot[k], () => n / 52)
  line('Every card equally often in each of 13 places', `chi-square ${all.toFixed(0)} on ${13 * 51}`, chiChance(all, 13 * 51))
  const st = chi(bySlot[12], () => n / 52)
  line('Turned-up card, cut at the top, bottom or middle', `chi-square ${st.toFixed(1)} on 51`, chiChance(st, 51))
  const cf = chi(bySlot[13], () => cuts / 52)
  line('Cut for deal', `chi-square ${cf.toFixed(1)} on 51`, chiChance(cf, 51))
  for (const [i, who] of [[0, 'you'], [1, 'the computer']] as const) {
    const x = chi(bySeat[i], () => n * 6 / 52)
    line(`Cards dealt to ${who}`, `chi-square ${x.toFixed(1)} on 51`, chiChance(x, 51))
  }
  const pr = chi(pairs, i => (Math.floor(i / 52) === i % 52 ? 0 : n / 2652))
  line('Your first card against the other player\'s first card', `chi-square ${pr.toFixed(0)} on 2651`, chiChance(pr, 2651))
  const se = chi(serial, () => nSerial / 2704)
  line('Your first card against your first card next deal', `chi-square ${se.toFixed(0)} on 2703`, chiChance(se, 2703))
  // Scores against exact theory, rare scores grouped.
  for (const [i, who] of [[0, 'you'], [1, 'the computer']] as const) {
    const seen: number[] = [], want: number[] = []
    let restSeen = 0, restWant = 0
    for (let v = 0; v < 30; v++) {
      if (exact[v] * n >= 50) { seen.push(scores[i][v]); want.push(exact[v] * n) } else { restSeen += scores[i][v]; restWant += exact[v] * n }
    }
    seen.push(restSeen); want.push(restWant)
    const x = chi(seen, k => want[k])
    line(`How often each hand score comes up for ${who}`, `chi-square ${x.toFixed(1)} on ${seen.length - 1}`, chiChance(x, seen.length - 1))
  }
  const mean = exact.reduce((a, p, v) => a + p * v, 0)
  const z2 = (a: number, aSq: number, b: number, bSq: number, m: number) => {
    const va = aSq / m - (a / m) ** 2, vb = bSq / m - (b / m) ** 2
    return (a / m - b / m) / Math.sqrt((va + vb) / m)
  }
  const two = (z: number) => 2 * (1 - phi(Math.abs(z)))
  const zy = z2(sum.you, sum.youSq, sum.bot, sum.botSq, n)
  line(`Average hand: you ${(sum.you / n).toFixed(4)}, computer ${(sum.bot / n).toFixed(4)}, maths says ${mean.toFixed(4)}`, `difference ${(sum.you / n - sum.bot / n).toFixed(4)}`, two(zy))
  line(`Average hand: dealer ${(sum.dealer / n).toFixed(4)}, non-dealer ${(sum.pone / n).toFixed(4)}`, '', null)
  const zl = z2(sum.lead, sum.leadSq, sum.trail, sum.trailSq, sum.nLead)
  line(`Average hand: whoever is ahead ${(sum.lead / sum.nLead).toFixed(4)}, behind ${(sum.trail / sum.nLead).toFixed(4)}`, `difference ${((sum.lead - sum.trail) / sum.nLead).toFixed(4)}`, two(zl))
  const f = (fives[0] - fives[1]) / Math.sqrt((fives[0] + fives[1]))
  line(`Fives dealt: you ${fives[0].toLocaleString()}, computer ${fives[1].toLocaleString()} (expected ${(n * 6 / 13).toFixed(0)} each)`, '', two(f))
  line('Games that opened with a deal already seen in this run', String(repeats), null)
}

const games = Number(process.argv[2] ?? 20000)
const which = process.argv[3] ?? 'both'
console.log('Working out how often every score should come up, from all 12,994,800 possible hands...')
const exact = exactScores()
if (which === 'rigged') {
  // A check on the checks: dice that land on their last face one extra time in a hundred. The tests must catch it.
  const bent: Dice = n => (secure(100) === 0 ? n - 1 : secure(n))
  run('RIGGED ON PURPOSE (one throw in a hundred forced)', games, bent, exact)
} else if (which !== 'seeded') run('SECURE (how the app shuffles)', games, secure, exact)
if (which === 'both' || which === 'seeded') run('SEEDED (the repeatable shuffle used by tests, and by the app before the fresh-dice change of 2026-12-18)', games, undefined, exact)
