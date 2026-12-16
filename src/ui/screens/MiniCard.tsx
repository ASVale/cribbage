import { useEffect, useRef, useState } from 'react'
import { cardLabel, cardName, suitOf } from '../../engine/score'
import type { Card } from '../../engine/types'
import { getData } from './deps'

const FOUR = ['#1d1b19', '#c8322b', '#2a7a3a', '#2463b5']
const TWO = ['#1d1b19', '#c8322b', '#1d1b19', '#c8322b']

/** Small text card for dense lists. */
export function MiniCard({ card, thrown }: { card: Card; thrown?: boolean }) {
  const colours = getData().settings.fourColour ? FOUR : TWO
  return (
    <span className={`mini${thrown ? ' thrown' : ''}`} style={{ color: colours[suitOf(card)] }} title={cardName(card)}>
      {cardLabel(card)}
    </span>
  )
}
export function MiniCards({ cards, thrown, label }: { cards: Card[]; thrown?: boolean; label?: string }) {
  return (
    <span className="mini-cards" role="img" aria-label={`${label ? label + ': ' : ''}${cards.map(cardName).join(', ')}`}>
      {cards.map(c => <MiniCard key={c} card={c} thrown={thrown} />)}
    </span>
  )
}

/** Width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(node)
    setWidth(node.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}
