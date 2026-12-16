import type { Card, ClaimError, Combo } from './types'

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const SUITS = ['♠', '♥', '♣', '♦'] as const
const RANK_NAMES = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king']
const SUIT_NAMES = ['spades', 'hearts', 'clubs', 'diamonds']

export const JACK = 10
export const rankOf = (c: Card) => c % 13
export const suitOf = (c: Card) => Math.floor(c / 13)
export const valueOf = (c: Card) => Math.min(rankOf(c) + 1, 10)
export const isRed = (c: Card) => suitOf(c) === 1 || suitOf(c) === 3
export const cardLabel = (c: Card) => RANKS[rankOf(c)] + SUITS[suitOf(c)]
export const cardName = (c: Card) => `${RANK_NAMES[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`
export const byRank = (a: Card, b: Card) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b)

/** Parse 'AS', '10H', 'JD' (suit letters S H C D). For tests and tools. */
export function parseCard(text: string): Card {
  const rank = RANKS.indexOf(text.slice(0, -1).toUpperCase() as (typeof RANKS)[number])
  const suit = 'SHCD'.indexOf(text.slice(-1).toUpperCase())
  if (rank < 0 || suit < 0) throw new Error(`Bad card: ${text}`)
  return suit * 13 + rank
}
export const parseCards = (text: string) => text.trim().split(/\s+/).map(parseCard)

export const sumPoints = (combos: Combo[]) => combos.reduce((n, c) => n + c.points, 0)

/** Every scoring combination in a counted hand or crib. */
export function handCombos(hand: Card[], starter: Card, isCrib: boolean): Combo[] {
  const all = [...hand, starter]
  const out: Combo[] = []

  for (let mask = 1; mask < 1 << all.length; mask++) {
    const cards = all.filter((_, i) => mask & (1 << i))
    if (cards.reduce((n, c) => n + valueOf(c), 0) === 15) out.push({ kind: 'fifteen', cards, points: 2 })
  }
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      if (rankOf(all[i]) === rankOf(all[j])) out.push({ kind: 'pair', cards: [all[i], all[j]], points: 2 })

  const byRanks: Card[][] = Array.from({ length: 13 }, () => [])
  for (const c of all) byRanks[rankOf(c)].push(c)
  for (let start = 0; start < 13; ) {
    let end = start
    while (end < 13 && byRanks[end].length) end++
    if (end - start >= 3) {
      let runs: Card[][] = [[]]
      for (let r = start; r < end; r++) runs = runs.flatMap(run => byRanks[r].map(c => [...run, c]))
      for (const cards of runs) out.push({ kind: 'run', cards, points: cards.length })
    }
    start = end + 1
  }

  if (hand.length === 4 && hand.every(c => suitOf(c) === suitOf(hand[0]))) {
    if (suitOf(starter) === suitOf(hand[0])) out.push({ kind: 'flush', cards: all, points: 5 })
    else if (!isCrib) out.push({ kind: 'flush', cards: [...hand], points: 4 })
  }
  const nobs = hand.find(c => rankOf(c) === JACK && suitOf(c) === suitOf(starter))
  if (nobs !== undefined) out.push({ kind: 'nobs', cards: [nobs], points: 1 })
  return out
}

/**
 * Combinations made by the last card of the current pegging series.
 * `end`: 'go' when nobody can add to the series but cards remain, 'last' when no cards remain, null otherwise.
 * A count of 31 scores 2 and replaces go and last card.
 */
export function pegCombos(series: Card[], end: 'go' | 'last' | null): Combo[] {
  const out: Combo[] = []
  if (!series.length) return out
  const count = series.reduce((n, c) => n + valueOf(c), 0)
  if (count === 15) out.push({ kind: 'fifteen', cards: [...series], points: 2 })
  if (count === 31) out.push({ kind: 'thirtyone', cards: [...series], points: 2 })

  const last = series[series.length - 1]
  let same = 1
  while (same < series.length && rankOf(series[series.length - 1 - same]) === rankOf(last)) same++
  const group = series.slice(-same)
  for (let i = 0; i < group.length; i++)
    for (let j = i + 1; j < group.length; j++) out.push({ kind: 'pair', cards: [group[i], group[j]], points: 2 })

  for (let n = series.length; n >= 3; n--) {
    const cards = series.slice(-n)
    const ranks = cards.map(rankOf).sort((a, b) => a - b)
    if (ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1)) {
      out.push({ kind: 'run', cards, points: n })
      break
    }
  }
  if (end && count !== 31) out.push({ kind: end, cards: [last], points: 1 })
  return out
}

export const comboKey = (c: Combo) => `${c.kind}:${[...c.cards].sort((a, b) => a - b).join(',')}`

export const remaining = (available: Combo[], claimed: Combo[]) => {
  const done = new Set(claimed.map(comboKey))
  return available.filter(c => !done.has(comboKey(c)))
}

/**
 * What a tapped selection scores. The selection must be exactly a combination, and takes every
 * unclaimed combination made of exactly those cards (4-5-6 is a fifteen and a run). Three or four
 * of a kind may be selected together and takes all pairs inside it.
 */
export function matchSelection(
  available: Combo[], claimed: Combo[], selection: Card[],
): { ok: true; combos: Combo[] } | { ok: false; reason: ClaimError } {
  const picked = new Set(selection)
  const exact = (c: Combo) => c.cards.length === picked.size && c.cards.every(x => picked.has(x))
  const sameRank = picked.size >= 3 && new Set(selection.map(rankOf)).size === 1
  const hits = (c: Combo) => exact(c) || (sameRank && c.kind === 'pair' && c.cards.every(x => picked.has(x)))

  const combos = remaining(available, claimed).filter(hits)
  if (combos.length) return { ok: true, combos }
  if (available.some(hits)) return { ok: false, reason: 'already' }

  const inside = available.filter(c => c.cards.length > picked.size && [...picked].every(x => c.cards.includes(x)))
  const ranks = [...picked].map(rankOf).sort((a, b) => a - b)
  const isRun = ranks.length >= 3 && ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1)
  const isFlush = picked.size === 4 && new Set([...picked].map(suitOf)).size === 1
  if (inside.some(c => (c.kind === 'run' && isRun) || (c.kind === 'flush' && isFlush))) return { ok: false, reason: 'longer' }
  return { ok: false, reason: 'none' }
}
