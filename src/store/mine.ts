import { sameSide, sideOf, sideSeats } from '../engine/sides'
import { peopleAt } from '../engine/table'
import type { GameRecord, Mate } from '../engine/types'

/**
 * A saved game from the point of view of its owner, by side. Without pairs every seat is its own side, so these
 * read as "me" and "the others". With pairs my partner (the opposite seat) and my mate (the second person on my
 * own seat) are on my side, and a side's score is the same on each of its seats.
 */

/** Whether the winning side is mine. */
export const iWon = (r: GameRecord) => sameSide(r.config, r.winner, r.mySeat)

/** Seats on other sides than mine. */
export const otherSeats = (r: GameRecord) => r.seats.map((_, i) => i).filter(i => !sameSide(r.config, i, r.mySeat))

/** The best score among the other sides. */
export const bestOther = (r: GameRecord) => Math.max(...otherSeats(r).map(i => r.scores[i]))

/** My side's score minus the best other side's. */
export const marginOf = (r: GameRecord) => r.scores[r.mySeat] - bestOther(r)

/** The people I played against: everyone on the other sides, including mates. */
export const opponentsOf = (r: GameRecord): Mate[] => peopleAt(otherSeats(r).map(i => r.seats[i]))

/** The people on my side other than me: my partner, and a mate sharing my seat or my partner's. */
export const partnersOf = (r: GameRecord): Mate[] => {
  const mine = sideSeats(r.config, sideOf(r.config, r.mySeat))
  const people = peopleAt(mine.map(i => r.seats[i]))
  const me = r.seats[r.mySeat]
  return people.filter(p => p.id !== me.id)
}

/** Skunk level (0, 1 or 2) of each other side, once per side. */
export function otherSkunks(r: GameRecord): (0 | 1 | 2)[] {
  const seen = new Set<number>()
  const out: (0 | 1 | 2)[] = []
  for (const i of otherSeats(r)) {
    const side = sideOf(r.config, i)
    if (seen.has(side)) continue
    seen.add(side)
    out.push(Math.max(...sideSeats(r.config, side).map(x => r.skunks[x] ?? 0)) as 0 | 1 | 2)
  }
  return out
}
