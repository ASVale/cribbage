import { useEffect, useState } from 'react'
import { valueOf } from '../../engine/score'
import type { GameState, GameView } from '../../engine/types'

/** How long a 31 stays on the table before the cards are cleared. */
export const THIRTY_ONE_MS = 1700
export const THIRTY_ONE_FAST_MS = 1200

type Played = Pick<GameView | GameState, 'played' | 'phase' | 'series'>

/**
 * True when the last card played made 31 and nothing has been played since. In the rules that series is already over:
 * the count is back to nothing and the next player is up, or the hands are being counted.
 */
export function justMade31(v: Played): boolean {
  const last = v.played[v.played.length - 1]
  if (!last || v.phase === 'gameOver' || (v.phase === 'play' && v.series === last.series)) return false
  return v.played.reduce((n, x) => (x.series === last.series ? n + valueOf(x.card) : n), 0) === 31
}

/** The view as it stood on the 31: that series still on the table, the count at 31, and nobody able to act. */
export function at31(view: GameView): GameView {
  const last = view.played[view.played.length - 1]
  const played = new Set(view.played.map(x => x.card))
  return {
    ...view, phase: 'play', series: last.series, count: 31, waitingFor: [], pegAction: null, playable: [], claim: null,
    hand: view.hand.filter(c => !played.has(c)), shownHands: view.shownHands.map(() => null),
  }
}

/**
 * A card that makes 31 ends its series at once, so without this the table is cleared before anyone has seen it. The
 * screen stays on the 31 for a moment: the cards and the count on show, nobody able to play. A game opened when the 31
 * is already there does not wait, and the wait ends early if the game moves on by itself.
 */
export function useHeld31(view: GameView | null, ms: number): GameView | null {
  const key = view && justMade31(view) ? `${view.id}:${view.dealNo}:${view.played.length}` : ''
  const [seen, setSeen] = useState(key)
  useEffect(() => {
    if (!key || seen === key) return
    const t = window.setTimeout(() => setSeen(key), ms)
    return () => clearTimeout(t)
  }, [key, seen, ms])
  return view && key && seen !== key ? at31(view) : view
}
