/**
 * Generates src/ai/cribTables.ts: average crib value by thrown cards.
 * Run: npx tsx scripts/gen-crib-tables.ts   (seeded, same output every run)
 *
 * Two players: for each pair of thrown ranks, suited and unsuited, the average crib when the dealer
 * throws them (CRIB2[0..337]) and when the pone throws them (CRIB2[338..675]). Index:
 * role * 338 + suited * 169 + rank1 * 13 + rank2. Three players: per single thrown rank, dealer
 * (CRIB3[0..12]) and non-dealer (CRIB3[13..25]). The other players' throws come from a policy that
 * starts greedy (best hand only) and is then re-run twice with the previous table.
 * Four or more players: the same for one thrown rank (CRIB4), but the crib is my card and three other single throws,
 * with no card from the deck.
 * Every sample averages the crib exactly over all remaining starters.
 */
import { writeFileSync } from 'node:fs'
import type { Card } from '../src/engine/types'
import { evalThrows, scoreHand } from '../src/ai/discard'

const DEALS2 = Number(process.env.DEALS2 ?? 60000)
const DEALS3 = Number(process.env.DEALS3 ?? 40000)
const DEALS4 = Number(process.env.DEALS4 ?? 40000)
const ITERATIONS = 3

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle(deck: Card[], rnd: () => number) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const t = deck[i]; deck[i] = deck[j]; deck[j] = t
  }
}

const rank = (c: Card) => c % 13
const suit = (c: Card) => Math.floor(c / 13)
const bestThrow = (dealt: Card[], isDealer: boolean, crib: (t: Card[]) => number) =>
  evalThrows(dealt, isDealer, crib).reduce((a, b) => (b.total > a.total ? b : a)).thrown

function table2(prev: number[] | null, seed: number): number[] {
  const sum = new Float64Array(676), n = new Float64Array(676)
  const rnd = mulberry32(seed)
  const deck = Array.from({ length: 52 }, (_, i) => i)
  const crib = [0, 0, 0, 0]
  for (let role = 0; role < 2; role++) {
    const meDealer = role === 0
    // The opponent's crib estimate: they own the crib when I am the pone.
    const oppCrib = (t: Card[]) => {
      if (!prev) return 0
      const r1 = rank(t[0]), r2 = rank(t[1])
      return prev[(meDealer ? 338 : 0) + (suit(t[0]) === suit(t[1]) ? 169 : 0) + r1 * 13 + r2]
    }
    for (let d = 0; d < DEALS2; d++) {
      shuffle(deck, rnd)
      const mine = deck.slice(0, 6), opp = deck.slice(6, 12)
      const oppThrow = bestThrow(opp, !meDealer, oppCrib)
      crib[2] = oppThrow[0]; crib[3] = oppThrow[1]
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        crib[0] = mine[i]; crib[1] = mine[j]
        let total = 0
        for (let s = 12; s < 52; s++) total += scoreHand(crib, deck[s], true)
        const r1 = rank(mine[i]), r2 = rank(mine[j])
        const base = role * 338 + (suit(mine[i]) === suit(mine[j]) ? 169 : 0)
        sum[base + r1 * 13 + r2] += total / 40; n[base + r1 * 13 + r2]++
        if (r1 !== r2) { sum[base + r2 * 13 + r1] += total / 40; n[base + r2 * 13 + r1]++ }
      }
    }
  }
  return Array.from(sum, (s, i) => (n[i] ? s / n[i] : 0))
}

function table3(prev: number[] | null, seed: number): number[] {
  const sum = new Float64Array(26), n = new Float64Array(26)
  const rnd = mulberry32(seed)
  const deck = Array.from({ length: 52 }, (_, i) => i)
  const crib = [0, 0, 0, 0]
  const cribFor = (owner: boolean) => (t: Card[]) => (prev ? prev[(owner ? 0 : 13) + rank(t[0])] : 0)
  for (let role = 0; role < 2; role++) {
    const meDealer = role === 0
    for (let d = 0; d < DEALS3; d++) {
      shuffle(deck, rnd)
      const mine = deck.slice(0, 5), a = deck.slice(5, 10), b = deck.slice(10, 15)
      // When I am not the dealer, player a deals.
      const aDealer = !meDealer
      crib[1] = bestThrow(a, aDealer, cribFor(aDealer))[0]
      crib[2] = bestThrow(b, false, cribFor(false))[0]
      crib[3] = deck[15]
      for (let i = 0; i < 5; i++) {
        crib[0] = mine[i]
        let total = 0
        for (let s = 16; s < 52; s++) total += scoreHand(crib, deck[s], true)
        sum[role * 13 + rank(mine[i])] += total / 36; n[role * 13 + rank(mine[i])]++
      }
    }
  }
  return Array.from(sum, (s, i) => (n[i] ? s / n[i] : 0))
}

function table4(prev: number[] | null, seed: number): number[] {
  const sum = new Float64Array(26), n = new Float64Array(26)
  const rnd = mulberry32(seed)
  const deck = Array.from({ length: 52 }, (_, i) => i)
  const crib = [0, 0, 0, 0]
  const cribFor = (owner: boolean) => (t: Card[]) => (prev ? prev[(owner ? 0 : 13) + rank(t[0])] : 0)
  for (let role = 0; role < 2; role++) {
    const meDealer = role === 0
    for (let d = 0; d < DEALS4; d++) {
      shuffle(deck, rnd)
      const mine = deck.slice(0, 5)
      // When I am not the dealer, the first of the others deals and owns the crib.
      for (let o = 0; o < 3; o++) {
        const isDealer = !meDealer && o === 0
        crib[o + 1] = bestThrow(deck.slice(5 + o * 5, 10 + o * 5), isDealer, cribFor(isDealer))[0]
      }
      for (let i = 0; i < 5; i++) {
        crib[0] = mine[i]
        let total = 0
        for (let s = 20; s < 52; s++) total += scoreHand(crib, deck[s], true)
        sum[role * 13 + rank(mine[i])] += total / 32; n[role * 13 + rank(mine[i])]++
      }
    }
  }
  return Array.from(sum, (s, i) => (n[i] ? s / n[i] : 0))
}

const fmt = (t: number[]) => t.map(v => Math.round(v * 100) / 100).join(',')

let t2: number[] | null = null, t3: number[] | null = null, t4: number[] | null = null
for (let it = 0; it < ITERATIONS; it++) {
  const start = Date.now()
  t2 = table2(t2, 1000 + it)
  t3 = table3(t3, 2000 + it)
  t4 = table4(t4, 3000 + it)
  console.log(`iteration ${it}: ${((Date.now() - start) / 1000).toFixed(1)} s, dealer 5-5 ${t2[4 * 13 + 4].toFixed(2)}, pone 5-5 ${t2[338 + 4 * 13 + 4].toFixed(2)}`)
}

const R = 'A23456789TJQK'
const report = (label: string, base: number) => {
  const cells: [string, number][] = []
  for (let r1 = 0; r1 < 13; r1++) for (let r2 = r1; r2 < 13; r2++) {
    cells.push([R[r1] + R[r2], t2![base + r1 * 13 + r2]])
    if (r1 !== r2) cells.push([R[r1] + R[r2] + 's', t2![base + 169 + r1 * 13 + r2]])
  }
  cells.sort((a, b) => b[1] - a[1])
  const show = (c: [string, number][]) => c.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')
  console.log(`${label} high: ${show(cells.slice(0, 6))}\n${label} low: ${show(cells.slice(-6))}`)
}
report('dealer', 0)
report('pone', 338)
console.log('3 players dealer:', t3!.slice(0, 13).map(v => v.toFixed(2)).join(' '))
console.log('3 players other: ', t3!.slice(13).map(v => v.toFixed(2)).join(' '))
console.log('4+ players dealer:', t4!.slice(0, 13).map(v => v.toFixed(2)).join(' '))
console.log('4+ players other: ', t4!.slice(13).map(v => v.toFixed(2)).join(' '))

writeFileSync(new URL('../src/ai/cribTables.ts', import.meta.url), `// Generated by scripts/gen-crib-tables.ts (seeded). Do not edit by hand.
// Average crib value to its owner by thrown cards; see the script for the layout.

/** index: (dealer ? 0 : 338) + (suited ? 169 : 0) + rank1 * 13 + rank2 */
export const CRIB2: number[] = [${fmt(t2!)}]

/** index: (dealer ? 0 : 13) + rank */
export const CRIB3: number[] = [${fmt(t3!)}]

/** Four or more players, one card thrown and none from the deck. index: (crib is mine ? 0 : 13) + rank */
export const CRIB4: number[] = [${fmt(t4!)}]
`)
console.log('wrote src/ai/cribTables.ts')
