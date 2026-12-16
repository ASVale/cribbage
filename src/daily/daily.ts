import type { Card } from '../engine/types'
import { rankOf } from '../engine/score'
import { rankThrows, type ThrowEval } from '../ai/discard'

export interface DailyHand {
  date: string
  cards: Card[]
  isDealer: boolean
  /** [me, opponent] at the start of the deal. */
  scores: [number, number]
}

export const FIRST_DAY = '2026-12-01'

/** Close decisions only: the best two throws within this many hundredths of a point. */
const CLOSE = 60
const MAX_CANDIDATES = 300

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as 'YYYY-MM-DD'. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** 32-bit FNV-1a with a final mix. Integer maths only, so every browser agrees. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return h >>> 0
}

/** mulberry32 giving unsigned 32-bit integers. */
function intRng(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (t ^ (t >>> 14)) >>> 0
  }
}

const keptRanks = (t: ThrowEval) => t.kept.map(rankOf).sort((a, b) => a - b).join(',')

/** A hand is worth a day if the top two throws are close and really different (not the same ranks in other suits). */
function interesting(ranked: ThrowEval[]): boolean {
  const [a, b] = ranked
  if (Math.round((a.total - b.total) * 100) > CLOSE) return false
  if (keptRanks(a) === keptRanks(b)) return false
  // Not a hand with nothing to think about: some throw must keep a real hand.
  return a.handMax >= 8
}

/**
 * Typical score before this deal: in tenths of a point per deal, a dealer makes about 16 (hand, crib,
 * pegging) and a pone about 10. `deals` deals have been played; the seat deals alternately.
 */
function typicalScore(deals: number, dealsNow: boolean, noise: number): number {
  let tenths = 0
  for (let k = 1; k <= deals; k++) tenths += (k % 2 === 1) === dealsNow ? 102 : 160
  return Math.max(0, Math.min(115, Math.floor(tenths / 10) + noise))
}

/** The hand of the day: the same for everyone, worked out from the date alone. */
export function dailyHand(date: string): DailyHand {
  const next = intRng(hash(`daily:${date}`))
  const isDealer = ((next() >>> 9) & 1) === 1
  // Deals already played: mostly early and middle game, sometimes late (7 or 8 deals in).
  const r = next() % 16
  const deals = r < 3 ? 0 : r < 13 ? 1 + (r - 3) % 6 : 7 + (r & 1)
  const spread = deals ? 2 + deals : 0
  const noise = () => (spread ? (next() % (2 * spread + 1)) - spread : 0)
  const scores: [number, number] = [typicalScore(deals, isDealer, noise()), typicalScore(deals, !isDealer, noise())]

  let first: Card[] | null = null
  for (let i = 0; i < MAX_CANDIDATES; i++) {
    const deck = Array.from({ length: 52 }, (_, c) => c)
    for (let j = 51; j > 45; j--) {
      const k = next() % (j + 1)
      const t = deck[j]; deck[j] = deck[k]; deck[k] = t
    }
    const cards = deck.slice(46).sort((a, b) => rankOf(a) - rankOf(b) || a - b)
    first ??= cards
    if (interesting(rankThrows(cards, isDealer, 2))) return { date, cards, isDealer, scores }
  }
  return { date, cards: first!, isDealer, scores }
}
