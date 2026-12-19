import { sideCount, sideSeats } from './sides'
import type { GameConfig, Mate, Players, SeatInfo } from './types'

/** What the people setting up a game choose. `pairs` is only acted on with four, five or six people. */
export type Setup = Omit<GameConfig, 'players'>

export interface Table {
  config: GameConfig
  /** Seats in playing order, clockwise. */
  seats: SeatInfo[]
  /**
   * The people in table order: order[i] is where the i-th person at the table stood in the list given.
   * Person i plays seat i % config.players, so with five in pairs the last two share the first two seats.
   */
  order: number[]
}

/** Pairs need four to six people; fewer always play for themselves. */
export const canPair = (people: number) => people >= 4 && people <= 6

const plain = ({ mate: _, ...x }: SeatInfo): Mate => x

/**
 * Seats `people` (two to six) for a game. In pairs they pair off in the order given: the first with the
 * second, the third with the fourth, the fifth with the sixth.
 *   four or six  partners sit opposite with a hand each and share a score (config.pairs)
 *   five         three seats: each pair shares one hand as well as the score (seat.mate) and the fifth plays alone
 */
export function seatTable(setup: Setup, people: SeatInfo[]): Table {
  const n = people.length
  if (n < 2 || n > 6) throw new Error('seatTable: two to six people')
  const { pairs: _, ...rest } = setup
  const all = people.map(plain)
  if (!setup.pairs || !canPair(n))
    return { config: { ...rest, players: n as Players }, seats: all, order: all.map((_, i) => i) }
  const order = [...all.keys()].filter(i => i % 2 === 0).concat([...all.keys()].filter(i => i % 2 === 1))
  if (n === 5)
    return { config: { ...rest, players: 3 }, seats: [{ ...all[0], mate: all[1] }, { ...all[2], mate: all[3] }, all[4]], order }
  return { config: { ...rest, players: n as Players, pairs: true }, seats: order.map(i => all[i]), order }
}

/** Everyone at the table, seat by seat, the sharer of a seat straight after its main player. */
export const peopleAt = (seats: SeatInfo[]): Mate[] => seats.flatMap(s => (s.mate ? [plain(s), s.mate] : [plain(s)]))
export const peopleCount = (seats: SeatInfo[]) => seats.length + seats.filter(s => s.mate).length
/** True when anybody shares a score: partners opposite, or two people on one seat. */
export const inPairs = (config: Pick<GameConfig, 'players' | 'pairs'>, seats: SeatInfo[]) =>
  sideCount(config) < config.players || seats.some(s => s.mate)
/** The people on each side, in side order. One, or two for a pair. */
export const sidePeople = (config: Pick<GameConfig, 'players' | 'pairs'>, seats: SeatInfo[]): Mate[][] =>
  Array.from({ length: sideCount(config) }, (_, side) => peopleAt(sideSeats(config, side).map(x => seats[x])))
/** "Alex", "Alex and Rachel". */
export const sideName = (people: { name: string }[]) => people.map(p => p.name).join(' and ')
