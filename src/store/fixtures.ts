import type { DealRecord, GameMode, GameRecord, Mate, Players, SeatInfo } from '../engine/types'

/** Hand-built records for the tests. Not imported by the app. */

export const NOW = 1_800_000_000_000
export const DAY = 86_400_000

export const human = (id: string, name: string, avatar = 'preset:fox'): SeatInfo => ({ id, name, avatar, kind: 'human' })
export const bot = (id: string, name: string): SeatInfo => ({ id, name, avatar: 'preset:owl', kind: 'bot', botLevel: 'medium' })
/** A seat shared by two people: `mate` is the second one. */
export const shared = (seat: SeatInfo, mate: Mate): SeatInfo => ({ ...seat, mate })

type Pair = { available: number; taken: number } | null
export const hp = (available: number, taken: number): Pair => ({ available, taken })

/**
 * One deal. Every seat is dealt the same: six cards and two thrown for two or three players, five and one for four
 * or more. `short` lists seats dealt four cards who throw nothing (five and six players).
 */
export function deal(n: Players, o: {
  dealer: number; hands: Pair[]; crib: Pair; pegged: number[]; starter?: number | null; heels?: boolean
  muggins?: number[]; pegMissed?: number[]; thrown?: number[]; dealt?: number[]; short?: number[]
}): DealRecord {
  const base = o.dealt ?? (n >= 4 ? [0, 5, 9, 14, 20] : [0, 5, 9, 14, 20, 30])
  const thrown = o.thrown ?? (n >= 4 ? [base[0]] : [base[0], base[1]])
  const zeros = new Array(n).fill(0)
  return {
    dealer: o.dealer,
    dealt: Array.from({ length: n }, (_, i) => (o.short?.includes(i) ? base.slice(1, 5) : base).map(c => (c + i * 3) % 52)),
    thrown: Array.from({ length: n }, (_, i) => (o.short?.includes(i) ? [] : thrown).map(c => (c + i * 3) % 52)),
    cribExtra: n === 3 ? 44 : null,
    starter: o.starter === undefined ? 7 : o.starter,
    pegged: o.pegged,
    pegMissed: o.pegMissed ?? zeros,
    heels: o.heels ?? false,
    hands: o.hands,
    crib: o.crib,
    muggins: o.muggins ?? zeros,
    scoresAfter: zeros.map(() => 10),
  }
}

export function game(o: {
  id: string; mode?: GameMode; endedAt: number; seats: SeatInfo[]; mySeat: number; scores: number[]; winner: number
  skunks?: (0 | 1 | 2)[]; target?: 121 | 61; history: DealRecord[]
  /** Partners sit opposite: four or six seats sharing scores. */
  pairs?: boolean
}): GameRecord {
  const n = o.seats.length as Players
  return {
    id: o.id, mode: o.mode ?? 'bot', startedAt: o.endedAt - 1_800_000, endedAt: o.endedAt,
    config: { players: n, target: o.target ?? 121, scoring: 'warn', ...(o.pairs && { pairs: true }) },
    seats: o.seats, mySeat: o.mySeat, scores: o.scores, winner: o.winner,
    skunks: o.skunks ?? new Array(n).fill(0), history: o.history,
  }
}

const me = human('me', 'Me')
const ann = human('o1', 'Ann')
const rob = bot('b1', 'Robin')

/** Thrown first card / 10 is the loss the mocked throwLoss reports. */
export const R5 = game({
  id: 'r5', mode: 'local', endedAt: NOW - 40 * DAY, seats: [me, ann], mySeat: 0, scores: [121, 60], winner: 0, skunks: [0, 1],
  history: [deal(2, { dealer: 1, hands: [hp(4, 4), hp(6, 6)], crib: hp(8, 8), pegged: [5, 3], thrown: [0, 1] })],
})
export const R1 = game({
  id: 'r1', mode: 'online', endedAt: NOW - 10 * DAY, seats: [me, ann], mySeat: 0, scores: [121, 100], winner: 0,
  history: [
    deal(2, { dealer: 0, hands: [hp(8, 6), hp(4, 4)], crib: hp(10, 10), pegged: [3, 5], thrown: [0, 1] }),
    deal(2, { dealer: 1, hands: [hp(12, 12), hp(0, 0)], crib: hp(6, 6), pegged: [4, 2], thrown: [10, 11], muggins: [2, 0], pegMissed: [0, 2] }),
    deal(2, { dealer: 0, hands: [null, null], crib: null, pegged: [6, 0], starter: 8, thrown: [20, 21] }),
  ],
})
export const R2 = game({
  id: 'r2', mode: 'bot', endedAt: NOW - 5 * DAY, seats: [me, rob], mySeat: 0, scores: [100, 121], winner: 1,
  history: [
    deal(2, { dealer: 1, hands: [hp(5, 5), hp(7, 7)], crib: hp(20, 18), pegged: [2, 1], heels: true, muggins: [0, 3], pegMissed: [3, 0], thrown: [5, 6] }),
    deal(2, { dealer: 0, hands: [hp(29, 24), hp(2, 2)], crib: hp(4, 4), pegged: [1, 0], heels: true, thrown: [0, 1] }),
    deal(2, { dealer: 1, hands: [null, null], crib: null, pegged: [0, 0], starter: 12, heels: true, thrown: [7, 8] }),
  ],
})
export const R3 = game({
  id: 'r3', mode: 'bot', endedAt: NOW - 2 * DAY, seats: [ann, rob, me], mySeat: 2, scores: [121, 95, 30], winner: 0, skunks: [0, 0, 2],
  history: [deal(3, { dealer: 0, hands: [hp(9, 9), hp(6, 6), hp(3, 3)], crib: hp(5, 5), pegged: [4, 2, 3], thrown: [1] })],
})
export const R6 = game({
  id: 'r6', mode: 'daily', endedAt: NOW - 1 * DAY, seats: [me, rob], mySeat: 0, scores: [121, 90], winner: 0,
  history: [deal(2, { dealer: 0, hands: [hp(20, 20), hp(0, 0)], crib: hp(4, 4), pegged: [9, 9], thrown: [0, 1] })],
})
export const SAMPLE = [R3, R1, R6, R5, R2]
