import type { ReactElement } from 'react'

/** Original suit shapes, each drawn in a 100 x 100 box. */
export const SUIT_SHAPES: ReactElement[] = [
  // spade
  <path key="s" d="M50 3 C60 20 95 37 95 60 C95 74 85 83 72 83 C63 83 56.5 78.5 53.5 72 C54.5 83 59 91 68 97 H32 C41 91 45.5 83 46.5 72 C43.5 78.5 37 83 28 83 C15 83 5 74 5 60 C5 37 40 20 50 3 Z" />,
  // heart
  <path key="h" d="M50 92 C33 77 5 58 5 33 C5 17 16 6 30 6 C39 6 46 11 50 19 C54 11 61 6 70 6 C84 6 95 17 95 33 C95 58 67 77 50 92 Z" />,
  // club
  <g key="c">
    <circle cx="50" cy="27" r="20" />
    <circle cx="26" cy="58" r="20" />
    <circle cx="74" cy="58" r="20" />
    <path d="M44 40 H56 L54 60 C55 78 60 88 69 97 H31 C40 88 45 78 46 60 Z" />
  </g>,
  // diamond
  <path key="d" d="M50 2 C59 20 72 36 89 50 C72 64 59 80 50 98 C41 80 28 64 11 50 C28 36 41 20 50 2 Z" />,
]

/** Suit colours. Four-colour decks use green clubs and blue diamonds. */
export function suitColour(suit: number, fourColour: boolean): string {
  if (suit === 1) return 'var(--card-red)'
  if (suit === 3) return fourColour ? 'var(--card-blue, #1f5fbf)' : 'var(--card-red)'
  if (suit === 2 && fourColour) return 'var(--card-green, #17804a)'
  return 'var(--card-black)'
}

/** A suit symbol of size s with its top-left corner at x, y; `flip` turns it upside down. */
export function Pip({ suit, x, y, s, flip, fill }: { suit: number; x: number; y: number; s: number; flip?: boolean; fill: string }) {
  const k = s / 100
  const t = flip ? `translate(${x + s} ${y + s}) scale(${-k})` : `translate(${x} ${y}) scale(${k})`
  return <g transform={t} fill={fill}>{SUIT_SHAPES[suit]}</g>
}
