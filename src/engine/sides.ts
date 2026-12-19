import type { GameConfig } from './types'

type Table = Pick<GameConfig, 'players' | 'pairs'>

/**
 * Sides share one score and one pair of pegs. Without pairs every seat is its own side.
 * In pairs (four or six seats) partners sit opposite: 0 with 2 and 1 with 3, or 0 with 3, 1 with 4 and 2 with 5.
 */
export const sideCount = (c: Table) => (c.pairs && (c.players === 4 || c.players === 6) ? c.players / 2 : c.players)
export const sideOf = (c: Table, seat: number) => seat % sideCount(c)
export const sameSide = (c: Table, a: number, b: number) => sideOf(c, a) === sideOf(c, b)
export const sideSeats = (c: Table, side: number) =>
  Array.from({ length: c.players }, (_, i) => i).filter(x => sideOf(c, x) === side)
/** The other seat on `seat`'s side, or null when playing alone. */
export const partnerOf = (c: Table, seat: number): number | null => sideSeats(c, sideOf(c, seat)).find(x => x !== seat) ?? null
/** One seat from each side, in seat order. */
export const sideLeads = (c: Table) => Array.from({ length: sideCount(c) }, (_, i) => i)

/**
 * Cards dealt to `seat`. Every hand is four cards once the crib is made, and the crib is always four:
 *   2 players  six each, two thrown
 *   3 players  five each, one thrown, and one card from the deck goes to the crib
 *   4 players  five each, one thrown
 *   5 players  five each and one thrown, but the dealer gets four and throws none
 *   6 players  as five, and one more seat gets four: the dealer's partner in pairs, else the seat on the dealer's right
 */
export function dealtTo(c: Table, dealer: number, seat: number): number {
  const p = c.players
  if (p === 2) return 6
  if (p <= 4) return 5
  if (seat === dealer) return 4
  if (p === 6 && seat === (dealer + (sideCount(c) === 3 ? 3 : 5)) % 6) return 4
  return 5
}
/** Cards `seat` throws to the crib this deal: 2, 1 or 0. */
export const throwsOf = (c: Table, dealer: number, seat: number) => dealtTo(c, dealer, seat) - 4
