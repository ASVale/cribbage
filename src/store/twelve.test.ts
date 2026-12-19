import { describe, expect, it } from 'vitest'
import type { DealRecord, GameRecord } from '../engine/types'
import { deal, game, hp, human } from './fixtures'
import { TWELVE, dayDone, twelveView, withTwelve } from './twelve'

const me = human('me', 'Me')
const ann = human('o1', 'Ann')
const eli = human('o2', 'Eli')

// Cards are suit * 13 + rank (ace is rank 0). Two junk cards are dealt and thrown, so the four kept are the ones named.
const NO_PAIR = [0, 15, 18, 8] // ace, three, six, nine
const PAIR = [0, 13, 3, 7] // ace, ace, four, eight
const RUN = [0, 1, 2, 8] // ace, two, three, nine
const FIVE = [4, 15, 18, 8] // five, three, six, nine
const KING = 12
const held = (cards: number[]) => ({ dealt: [...cards, 50, 51], thrown: [50, 51] })

type Over = Partial<{ hand: number[]; starter: number; dealer: number; hands: ReturnType<typeof hp>[]; crib: ReturnType<typeof hp>; pegged: number[]; pegMissed: number[]; after: number[] }>
const mk = (o: Over = {}): DealRecord => ({
  ...deal(2, {
    dealer: o.dealer ?? 1, hands: o.hands ?? [hp(2, 2), hp(0, 0)], crib: o.crib ?? hp(0, 0),
    pegged: o.pegged ?? [1, 1], pegMissed: o.pegMissed, starter: o.starter ?? KING, ...held(o.hand ?? NO_PAIR),
  }),
  scoresAfter: o.after ?? [10, 10],
})
let n = 0
const rec = (history: DealRecord[], o: Partial<GameRecord> = {}, endedAt = new Date(2026, 11, 25, 12).getTime()): GameRecord => ({
  ...game({ id: `g${n++}`, mode: 'local', endedAt, seats: o.seats ?? [me, ann], mySeat: 0, scores: [121, 118], winner: 0, history }),
  ...o,
})
const plain = (endedAt?: number) => rec([mk()], {}, endedAt)

describe('dayDone', () => {
  it('has twelve days in order', () => {
    expect(TWELVE.map(t => t.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(dayDone(0, plain())).toBe(false)
    expect(dayDone(13, plain())).toBe(false)
  })

  it('1: any finished game', () => {
    expect(dayDone(1, plain())).toBe(true)
    expect(dayDone(1, rec([]))).toBe(true)
  })

  it('2: a pair in the kept cards and the starter', () => {
    expect(dayDone(2, rec([mk({ hand: PAIR })]))).toBe(true)
    expect(dayDone(2, rec([mk({ hand: NO_PAIR, starter: 13 })]))).toBe(true)
    expect(dayDone(2, plain())).toBe(false)
    expect(dayDone(2, rec([{ ...mk({ hand: PAIR }), dealt: [[], []], thrown: [[], []] }]))).toBe(false)
  })

  it('3: a run of three or more', () => {
    expect(dayDone(3, rec([mk({ hand: RUN })]))).toBe(true)
    expect(dayDone(3, rec([mk({ hand: NO_PAIR, starter: 1 })]))).toBe(true)
    expect(dayDone(3, rec([mk({ hand: [0, 1, 20, 8], starter: 11 })]))).toBe(false)
    expect(dayDone(3, plain())).toBe(false)
  })

  it('4 and 8: pegging in one deal', () => {
    expect(dayDone(4, rec([mk({ pegged: [4, 0] })]))).toBe(true)
    expect(dayDone(4, rec([mk({ pegged: [3, 9] })]))).toBe(false)
    expect(dayDone(4, rec([mk({ pegged: [2, 0] }), mk({ pegged: [2, 0] })]))).toBe(false)
    expect(dayDone(8, rec([mk({ pegged: [8, 0] })]))).toBe(true)
    expect(dayDone(8, rec([mk({ pegged: [7, 8] })]))).toBe(false)
  })

  it('5: a hand worth 8 with a five in it', () => {
    expect(dayDone(5, rec([mk({ hand: FIVE, hands: [hp(8, 8), hp(0, 0)] })]))).toBe(true)
    expect(dayDone(5, rec([mk({ hand: FIVE, hands: [hp(7, 7), hp(0, 0)] })]))).toBe(false)
    expect(dayDone(5, rec([mk({ hand: NO_PAIR, hands: [hp(8, 8), hp(0, 0)] })]))).toBe(false)
    expect(dayDone(5, rec([mk({ hand: FIVE, starter: 17, hands: [hp(8, 8), hp(0, 0)] })]))).toBe(true)
    expect(dayDone(5, rec([mk({ hand: NO_PAIR, starter: 4, hands: [hp(8, 8), hp(0, 0)] })]))).toBe(false)
    expect(dayDone(5, rec([mk({ hand: FIVE, hands: [null, null] })]))).toBe(false)
  })

  it('6: a crib of your own worth 6', () => {
    expect(dayDone(6, rec([mk({ dealer: 0, crib: hp(6, 6) })]))).toBe(true)
    expect(dayDone(6, rec([mk({ dealer: 0, crib: hp(5, 5) })]))).toBe(false)
    expect(dayDone(6, rec([mk({ dealer: 1, crib: hp(12, 12) })]))).toBe(false)
    expect(dayDone(6, rec([mk({ dealer: 0, crib: null })]))).toBe(false)
  })

  it('7: win by 7 or more', () => {
    expect(dayDone(7, rec([mk()], { scores: [121, 114] }))).toBe(true)
    expect(dayDone(7, rec([mk()], { scores: [121, 115] }))).toBe(false)
    expect(dayDone(7, rec([mk()], { scores: [100, 121], winner: 1 }))).toBe(false)
    expect(dayDone(7, rec([mk()], { scores: [121, 100, 118], winner: 0, seats: [me, ann, eli] }))).toBe(false)
  })

  it('9: three deals or more without a miss', () => {
    const clean = [mk(), mk(), mk()]
    expect(dayDone(9, rec(clean))).toBe(true)
    expect(dayDone(9, rec([mk(), mk()]))).toBe(false)
    expect(dayDone(9, rec([mk(), mk(), mk({ hands: [hp(4, 2), hp(0, 0)] })]))).toBe(false)
    expect(dayDone(9, rec([mk(), mk(), mk({ pegMissed: [1, 0] })]))).toBe(false)
    expect(dayDone(9, rec([mk(), mk(), mk({ dealer: 0, crib: hp(4, 2) })]))).toBe(false)
    expect(dayDone(9, rec([mk(), mk(), mk({ dealer: 1, crib: hp(4, 2) })]))).toBe(true)
    expect(dayDone(9, rec([mk(), mk(), mk({ pegMissed: [0, 3] })]))).toBe(true)
  })

  it('10: ten clear at the end of a deal', () => {
    expect(dayDone(10, rec([mk({ after: [40, 30] })]))).toBe(true)
    expect(dayDone(10, rec([mk({ after: [40, 31] })]))).toBe(false)
    expect(dayDone(10, rec([mk({ after: [] })]))).toBe(false)
    const three = (after: number[]) => rec([{ ...mk(), scoresAfter: after }], { seats: [me, ann, eli], scores: [121, 90, 100] })
    expect(dayDone(10, three([45, 30, 35]))).toBe(true)
    expect(dayDone(10, three([40, 30, 35]))).toBe(false)
  })

  it('11 and 12: big hands, and a big crib for 12', () => {
    expect(dayDone(11, rec([mk({ hands: [hp(11, 0), hp(0, 0)] })]))).toBe(true)
    expect(dayDone(11, rec([mk({ hands: [hp(10, 10), hp(20, 20)] })]))).toBe(false)
    expect(dayDone(11, rec([mk({ hands: [null, null] })]))).toBe(false)
    expect(dayDone(12, rec([mk({ hands: [hp(12, 12), hp(0, 0)] })]))).toBe(true)
    expect(dayDone(12, rec([mk({ hands: [hp(11, 11), hp(0, 0)] })]))).toBe(false)
    expect(dayDone(12, rec([mk({ dealer: 0, crib: hp(12, 12) })]))).toBe(true)
    expect(dayDone(12, rec([mk({ dealer: 1, crib: hp(12, 12) })]))).toBe(false)
  })
})

describe('withTwelve', () => {
  const at = (m: number, d: number, h = 12, y = 2026) => new Date(y, m, d, h)

  it('does nothing outside the season or before Christmas Day', () => {
    const done = {}
    expect(withTwelve(done, [plain()], at(5, 1))).toBe(done)
    expect(withTwelve(done, [plain()], at(11, 24))).toBe(done)
    expect(withTwelve(done, [plain()], at(0, 6, 12, 2027))).toBe(done)
  })

  it('marks day 1 with the game that finished it', () => {
    const g = plain(at(11, 25, 10).getTime())
    const out = withTwelve({}, [g], at(11, 25, 18))
    expect(out).toEqual({ '2026-1': g.endedAt })
  })

  it('catches up several days with one game on a later day, and keeps the first game', () => {
    const early = rec([mk({ hand: RUN })], {}, at(11, 27, 9).getTime())
    const late = rec([mk({ hand: RUN })], {}, at(11, 27, 20).getTime())
    const out = withTwelve({}, [late, early], at(11, 28))
    expect(out).toEqual({ '2026-1': early.endedAt, '2026-3': early.endedAt })
  })

  it('ignores games from before a day opened', () => {
    const g = rec([mk({ hand: RUN })], {}, at(11, 25, 11).getTime())
    expect(withTwelve({}, [g], at(11, 27))).toEqual({ '2026-1': g.endedAt })
    expect(withTwelve({}, [g], at(11, 26, 9))).toEqual({ '2026-1': g.endedAt })
  })

  it('ignores games from before Christmas Day and daily play-outs', () => {
    expect(withTwelve({}, [plain(at(11, 24, 20).getTime())], at(11, 26))).toEqual({})
    expect(withTwelve({}, [rec([mk()], { mode: 'daily' }, at(11, 25, 12).getTime())], at(11, 26))).toEqual({})
  })

  it('returns the same object when nothing is new, and a new one when it is', () => {
    const done = { '2026-1': 5 }
    expect(withTwelve(done, [plain(at(11, 25, 12).getTime())], at(11, 25, 18))).toBe(done)
    const out = withTwelve(done, [rec([mk({ pegged: [4, 0] })], {}, at(11, 28, 13).getTime())], at(11, 28, 18))
    expect(out).not.toBe(done)
    expect(out).toEqual({ '2026-1': 5, '2026-4': at(11, 28, 13).getTime() })
    expect(done).toEqual({ '2026-1': 5 })
  })

  it('counts a January date for the previous December, and leaves out games after 5 January', () => {
    const g = plain(at(0, 2, 12, 2027).getTime())
    expect(withTwelve({}, [g], at(0, 3, 12, 2027))).toEqual({ '2026-1': g.endedAt })
    const after = plain(new Date(2027, 0, 6, 0, 0, 1).getTime())
    expect(withTwelve({}, [after], at(0, 5, 23, 2027))).toEqual({})
  })
})

describe('twelveView', () => {
  it('gives each day a state', () => {
    const v = twelveView({ '2026-1': 10, '2026-6': 20, '2025-2': 30 }, new Date(2026, 11, 28, 12))
    expect(v.year).toBe(2026)
    expect(v.today).toBe(4)
    expect(v.count).toBe(2)
    expect(v.days.map(d => d.state)).toEqual(['done', 'open', 'open', 'open', 'locked', 'done', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked'])
    expect(v.days[0].at).toBe(10)
    expect(v.days[1].at).toBeNull()
    expect(v.days[2].opens).toEqual(new Date(2026, 11, 27))
  })

  it('has everything locked before Christmas Day, and uses the December year in January', () => {
    const before = twelveView({}, new Date(2026, 11, 20))
    expect(before.today).toBe(0)
    expect(before.days.every(d => d.state === 'locked')).toBe(true)
    const jan = twelveView({ '2026-12': 1 }, new Date(2027, 0, 5, 9))
    expect(jan.year).toBe(2026)
    expect(jan.today).toBe(12)
    expect(jan.days[11].state).toBe('done')
    expect(jan.days[10].state).toBe('open')
  })
})
