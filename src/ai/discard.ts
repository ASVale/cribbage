import type { Card, DealRecord, Players } from '../engine/types'
import { sameSide } from '../engine/sides'
import { CRIB2, CRIB3, CRIB4 } from './cribTables'

export interface ThrowEval {
  thrown: Card[]
  kept: Card[]
  handAvg: number
  handMin: number
  handMax: number
  /** The crib's value to whoever owns it (positive). */
  cribAvg: number
  /** handAvg + cribAvg if dealer, minus if not. */
  total: number
}

const RANK = Int8Array.from({ length: 52 }, (_, c) => c % 13)
const SUIT = Int8Array.from({ length: 52 }, (_, c) => Math.floor(c / 13))
const VALUE = Int8Array.from({ length: 52 }, (_, c) => Math.min(c % 13 + 1, 10))

const sums = new Int8Array(32)
const vals = new Int8Array(5)
const counts = new Int8Array(13)

/**
 * Fifteens, pairs and runs of four cards and a starter: the points that depend on ranks alone, whatever the suits.
 * `starter` may be any card of the rank wanted.
 */
function rankPoints(hand: ArrayLike<Card>, starter: Card): number {
  const a = hand[0], b = hand[1], c = hand[2], d = hand[3]
  let pts = 0

  vals[0] = VALUE[a]; vals[1] = VALUE[b]; vals[2] = VALUE[c]; vals[3] = VALUE[d]; vals[4] = VALUE[starter]
  for (let mask = 1; mask < 32; mask++) {
    const low = mask & -mask
    const s = sums[mask ^ low] + vals[31 - Math.clz32(low)]
    sums[mask] = s
    if (s === 15) pts += 2
  }

  counts.fill(0)
  counts[RANK[a]]++; counts[RANK[b]]++; counts[RANK[c]]++; counts[RANK[d]]++; counts[RANK[starter]]++
  let len = 0, mult = 1
  for (let r = 0; r <= 13; r++) {
    const n = r < 13 ? counts[r] : 0
    pts += n * (n - 1)
    if (n) { len++; mult *= n } else {
      if (len >= 3) pts += len * mult
      len = 0; mult = 1
    }
  }
  return pts
}

/** Points in a four-card hand or crib with the starter. Same total as sumPoints(handCombos(...)), much faster. */
export function scoreHand(hand: ArrayLike<Card>, starter: Card, isCrib: boolean): number {
  const a = hand[0], b = hand[1], c = hand[2], d = hand[3]
  let pts = rankPoints(hand, starter)

  const s = SUIT[a]
  if (SUIT[b] === s && SUIT[c] === s && SUIT[d] === s) {
    if (SUIT[starter] === s) pts += 5
    else if (!isCrib) pts += 4
  }
  const ss = SUIT[starter]
  if ((RANK[a] === 10 && SUIT[a] === ss) || (RANK[b] === 10 && SUIT[b] === ss)
    || (RANK[c] === 10 && SUIT[c] === ss) || (RANK[d] === 10 && SUIT[d] === ss)) pts += 1
  return pts
}

/**
 * Table estimate of the crib's value to its owner for the cards one player throws.
 * `isDealer` means the crib is mine: I deal, or in pairs my partner does.
 */
export function cribValue(thrown: Card[], isDealer: boolean, players: Players): number {
  if (players >= 4) return CRIB4[(isDealer ? 0 : 13) + RANK[thrown[0]]]
  if (players === 3) return CRIB3[(isDealer ? 0 : 13) + RANK[thrown[0]]]
  const r1 = RANK[thrown[0]], r2 = RANK[thrown[1]]
  const suited = SUIT[thrown[0]] === SUIT[thrown[1]]
  return CRIB2[(isDealer ? 0 : 338) + (suited ? 169 : 0) + r1 * 13 + r2]
}

const byRank = new Int8Array(13)

/**
 * Every throw with exact hand statistics over all unseen starters; `crib` gives the crib estimate. Unsorted.
 * Fifteens, pairs and runs are the same for every starter of a rank, so they are worked out once a rank (13 times, not
 * 46) and the flush and the jack added for each card's suit. Same numbers as scoring every starter; three times faster.
 */
export function evalThrows(dealt: Card[], isDealer: boolean, crib: (thrown: Card[]) => number): ThrowEval[] {
  const out: ThrowEval[] = []
  const n = dealt.length
  if (n < 5) return []
  const inHand = new Uint8Array(52)
  for (const c of dealt) inHand[c] = 1
  const throwSize = n === 6 ? 2 : 1
  const kept: Card[] = []
  for (let i = 0; i < n; i++) {
    for (let j = throwSize === 2 ? i + 1 : i; j < n; j++) {
      kept.length = 0
      for (let k = 0; k < n; k++) if (k !== i && k !== j) kept.push(dealt[k])
      for (let r = 0; r < 13; r++) byRank[r] = rankPoints(kept, r)
      const suit = SUIT[kept[0]]
      const flush = SUIT[kept[1]] === suit && SUIT[kept[2]] === suit && SUIT[kept[3]] === suit
      // One bit for each suit the kept cards hold the jack of.
      let jacks = 0
      for (let k = 0; k < 4; k++) if (RANK[kept[k]] === 10) jacks |= 1 << SUIT[kept[k]]
      let sum = 0, min = 99, max = 0, count = 0
      for (let s = 0; s < 52; s++) {
        if (inHand[s]) continue
        const p = byRank[RANK[s]] + (flush ? (SUIT[s] === suit ? 5 : 4) : 0) + (jacks >> SUIT[s] & 1)
        sum += p; count++
        if (p < min) min = p
        if (p > max) max = p
      }
      const thrown = throwSize === 2 ? [dealt[i], dealt[j]] : [dealt[i]]
      const handAvg = sum / count
      const cribAvg = crib(thrown)
      out.push({ thrown, kept: [...kept], handAvg, handMin: min, handMax: max, cribAvg, total: isDealer ? handAvg + cribAvg : handAvg - cribAvg })
      if (throwSize === 1) break
    }
  }
  return out
}

/** All throws, best first. 6 cards give 15 throws, 5 cards give 5. Four cards: nothing to throw, so none. */
export function rankThrows(dealt: Card[], isDealer: boolean, players: Players): ThrowEval[] {
  if (dealt.length < 5) return []
  return evalThrows(dealt, isDealer, t => cribValue(t, isDealer, players)).sort((a, b) => b.total - a.total)
}

const sameCards = (a: Card[], b: Card[]) => a.length === b.length && a.every(c => b.includes(c))

/** Expected points given up by the throw actually made. 0 = best throw. */
export function throwLoss(deal: DealRecord, seat: number, players: Players, pairs = false): number {
  const dealt = deal.dealt[seat], thrown = deal.thrown[seat]
  if (!dealt || !thrown || !thrown.length) return 0
  const ranked = rankThrows(dealt, sameSide({ players, pairs }, deal.dealer, seat), players)
  const mine = ranked.find(t => sameCards(t.thrown, thrown))
  if (!mine) return 0
  return Math.max(0, ranked[0].total - mine.total)
}
