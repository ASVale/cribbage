import { handCombos, sumPoints } from '../../engine/score'
import type { Card, Combo, DealRecord } from '../../engine/types'

/** The biggest counted hand or crib of a game. */
export interface BestHand {
  /** 1-based. */
  dealNo: number
  seat: number
  item: 'hand' | 'crib'
  /** The four cards. */
  cards: Card[]
  starter: Card
  combos: Combo[]
  points: number
}

const beats = (a: BestHand, b: BestHand | null) =>
  !b || a.points > b.points || (a.points === b.points && a.item === 'hand' && b.item === 'crib')

/** Highest scoring hand or crib with all its cards known. Ties: a hand over a crib, then the earlier deal. Null if none or 0. */
export function bestHandOf(history: DealRecord[]): BestHand | null {
  let best: BestHand | null = null
  const consider = (dealNo: number, seat: number, item: 'hand' | 'crib', cards: Card[], starter: Card) => {
    if (cards.length !== 4) return
    const combos = handCombos(cards, starter, item === 'crib')
    const next: BestHand = { dealNo, seat, item, cards, starter, combos, points: sumPoints(combos) }
    if (beats(next, best)) best = next
  }
  history.forEach((d, i) => {
    const starter = d.starter
    if (starter === null) return
    d.hands.forEach((h, seat) => {
      const dealt = d.dealt[seat] ?? []
      const thrown = d.thrown[seat] ?? []
      if (!h || !dealt.length || !thrown.length) return
      consider(i + 1, seat, 'hand', dealt.filter(c => !thrown.includes(c)), starter)
    })
    if (!d.crib) return
    const seats = d.hands.length || d.thrown.length
    const thrown: Card[] = []
    for (let s = 0; s < seats; s++) {
      const t = d.thrown[s] ?? []
      if (!t.length) return
      thrown.push(...t)
    }
    if (d.cribExtra !== null) thrown.push(d.cribExtra)
    consider(i + 1, d.dealer, 'crib', thrown, starter)
  })
  const found = best as BestHand | null
  return found && found.points > 0 ? found : null
}
