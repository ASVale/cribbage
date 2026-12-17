import { describe, expect, it, vi } from 'vitest'
import type { StatsFilter } from './types'
import { NOW, R1, R2, R3, R5, SAMPLE, game, deal, hp, human, bot } from './fixtures'

// The first thrown card divided by 10 stands in for the loss, so each figure can be worked out by hand.
vi.mock('../ai/discard', () => ({
  throwLoss: (d: { thrown: number[][] }, seat: number) => d.thrown[seat][0] / 10,
}))

import { analyseThrows, computeStats, dailySummary, quickStats, throwsAnalysed } from './stats'

const all: StatsFilter = { mode: 'all', players: 'all', days: 'all' }
const stats = (f: Partial<StatsFilter> = {}, recs = SAMPLE) => computeStats(recs, { ...all, ...f }, NOW)

describe('computeStats, every field', () => {
  const s = stats()

  it('results', () => {
    // r5 W, r1 W, r2 L, r3 L (the daily game is left out)
    expect(s.games).toBe(4)
    expect(s.wins).toBe(2)
    expect(s.losses).toBe(2)
    expect(s.winRate).toBe(0.5)
    expect(s.streak).toBe(-2)
    expect(s.bestStreak).toBe(2)
    expect(s.skunksGiven).toBe(1)
    expect(s.doubleSkunksGiven).toBe(0)
    expect(s.skunksTaken).toBe(0)
    expect(s.doubleSkunksTaken).toBe(1)
    // margins 61, 21, -21, 30-121 = -91
    expect(s.avgMargin).toBeCloseTo(-7.5, 10)
    expect(s.biggestWin).toBe(61)
    expect(s.deals).toBe(8)
  })

  it('hands and cribs use points taken', () => {
    // hands taken 4, 6, 12, 5, 24, 3 = 54 over 6
    expect(s.avgHand).toBe(9)
    expect(s.avgHandDealer).toBe(15) // 6 and 24
    expect(s.avgHandPone).toBe(6) // 4, 12, 5, 3
    expect(s.avgCrib).toBe(7) // 10 and 4, my cribs only
    expect(s.bestHand).toBe(29)
    expect(s.bestCrib).toBe(10)
    expect(s.hands20Plus).toBe(1)
  })

  it('pegging is per deal where play took place', () => {
    // r5:5 r1:3,4,6 r2:2,1 (the deal that ended on heels has no play) r3:3 = 24 over 7
    expect(s.avgPeg).toBeCloseTo(24 / 7, 10)
    expect(s.avgPegDealer).toBeCloseTo(10 / 3, 10) // 3, 6, 1
    expect(s.avgPegPone).toBeCloseTo(3.5, 10) // 5, 4, 2, 3
  })

  it('heels, missed points, muggins', () => {
    expect(s.heels).toBe(1) // only the heels in a deal I dealt
    expect(s.pointsMissed).toBe(7) // 2 in a hand, 5 in a hand
    expect(s.countAccuracy).toBeCloseTo(68 / 75, 10)
    expect(s.mugginsWon).toBe(2)
    expect(s.mugginsLost).toBe(3)
  })

  it('discards come from throwLoss', () => {
    // losses 0, 0, 1, 2, 0.5, 0, 0.7, and 0.7 (seat 2 holds the card shifted by 6, so card 7)
    expect(s.discardLoss).toBeCloseTo(4.9 / 8, 10)
    expect(s.discardBest).toBeCloseTo(3 / 8, 10)
  })

  it('histogram counts available points of counted hands', () => {
    expect(s.handHistogram).toHaveLength(30)
    const expected = new Array(30).fill(0)
    for (const p of [4, 8, 12, 5, 29, 3]) expected[p]++
    expect(s.handHistogram).toEqual(expected)
  })

  it('trend is the running win rate, oldest first', () => {
    expect(s.trend.map(t => [t.at, t.winRate, t.won])).toEqual([
      [R5.endedAt, 1, true], [R1.endedAt, 1, true], [R2.endedAt, 2 / 3, false], [R3.endedAt, 0.5, false],
    ])
  })
})

describe('filters', () => {
  it('mode', () => {
    expect(stats({ mode: 'friends' }).games).toBe(2) // r5, r1
    expect(stats({ mode: 'friends' }).streak).toBe(2)
    const b = stats({ mode: 'bots' }) // r2, r3
    expect(b.games).toBe(2)
    expect(b.wins).toBe(0)
    expect(b.streak).toBe(-2)
  })
  it('players', () => {
    expect(stats({ players: 3 }).games).toBe(1)
    expect(stats({ players: 3 }).losses).toBe(1)
    expect(stats({ players: 2 }).games).toBe(3)
  })
  it('days', () => {
    expect(stats({ days: 90 }).games).toBe(4)
    expect(stats({ days: 30 }).games).toBe(3)
    expect(stats({ days: 7 }).games).toBe(2)
  })
  it('opponent', () => {
    expect(stats({ opponentId: 'o1' }).games).toBe(3) // r5, r1, r3
    expect(stats({ opponentId: 'b1' }).games).toBe(2) // r2, r3
    expect(stats({ opponentId: 'nobody' }).games).toBe(0)
  })
  it('a 3-player game counts any non-win as a loss', () => {
    const third = game({
      id: 'x', endedAt: NOW, seats: [human('me', 'Me'), human('o1', 'Ann'), bot('b1', 'Robin')], mySeat: 0,
      scores: [100, 90, 121], winner: 2, history: [],
    })
    const s = computeStats([third], all, NOW)
    expect(s.losses).toBe(1)
    expect(s.avgMargin).toBe(-21)
  })
})

describe('no data', () => {
  it('gives nulls and zeros, never NaN', () => {
    const s = computeStats([], all, NOW)
    for (const [k, v] of Object.entries(s)) {
      if (typeof v === 'number') expect(Number.isNaN(v), k).toBe(false)
    }
    expect(s).toMatchObject({
      games: 0, winRate: null, streak: 0, bestStreak: 0, avgMargin: null, biggestWin: null, avgHand: null, avgHandDealer: null,
      avgHandPone: null, avgCrib: null, avgPeg: null, avgPegDealer: null, avgPegPone: null, bestHand: null, bestCrib: null,
      pointsMissed: 0, countAccuracy: null, discardBest: null, discardLoss: null, deals: 0, trend: [],
    })
    expect(s.handHistogram).toEqual(new Array(30).fill(0))
  })
  it('a game where nothing was ever counted keeps hand figures null', () => {
    const g = game({
      id: 'q', endedAt: NOW, seats: [human('me', 'Me'), bot('b1', 'Robin')], mySeat: 0, scores: [121, 5], winner: 0,
      history: [deal(2, { dealer: 1, hands: [null, null], crib: null, pegged: [0, 0], starter: 12, heels: true })],
    })
    const s = computeStats([g], all, NOW)
    expect(s.avgHand).toBeNull()
    expect(s.avgPeg).toBeNull()
    expect(s.countAccuracy).toBeNull()
    expect(s.deals).toBe(1)
  })
  it('hands and cribs that were counted perfectly give accuracy 1', () => {
    const g = game({
      id: 'p', endedAt: NOW, seats: [human('me', 'Me'), bot('b1', 'Robin')], mySeat: 0, scores: [121, 5], winner: 0,
      history: [deal(2, { dealer: 0, hands: [hp(6, 6), hp(0, 0)], crib: hp(4, 4), pegged: [1, 0] })],
    })
    expect(computeStats([g], all, NOW).countAccuracy).toBe(1)
  })
})

describe('dailySummary', () => {
  const r = (date: string, rank: number, loss: number) => ({ date, thrown: [0, 1] as [number, number], rank, loss, playedOut: null })
  const d = Object.fromEntries([
    r('2026-12-10', 1, 0), r('2026-12-11', 3, 1), r('2026-12-12', 1, 0.5), // run of 3
    r('2026-12-14', 2, 0.5), r('2026-12-15', 1, 0), r('2026-12-16', 4, 2), // run of 3 ending today
  ].map(x => [x.date, x]))

  it('counts a streak ending today', () => {
    const s = dailySummary(d, '2026-12-16')
    expect(s.played).toBe(6)
    expect(s.streak).toBe(3)
    expect(s.bestStreak).toBe(3)
    expect(s.bestThrows).toBe(3)
    expect(s.avgLoss).toBeCloseTo(4 / 6, 10)
  })
  it('keeps the streak alive until today is over', () => {
    const { ['2026-12-16']: _drop, ...rest } = d
    expect(dailySummary(rest, '2026-12-16').streak).toBe(2) // 14th and 15th
  })
  it('breaks the streak after a missed day', () => {
    expect(dailySummary(d, '2026-12-18').streak).toBe(0)
  })
  it('crosses month and year ends', () => {
    const x = Object.fromEntries([r('2026-12-31', 1, 0), r('2027-01-01', 1, 0), r('2027-01-02', 1, 0)].map(v => [v.date, v]))
    expect(dailySummary(x, '2027-01-02').streak).toBe(3)
  })
  it('counts a day for the streak only if it was played on its own date', () => {
    // Played today: 15th and 16th on time, the 10th to 14th from the archive today.
    const days = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']
    const x = Object.fromEntries(days.map(date => [date, { ...r(date, date === '2026-12-12' ? 1 : 2, 1), playedOn: date >= '2026-12-15' ? date : '2026-12-16' }]))
    const s = dailySummary(x, '2026-12-16')
    expect(s.streak).toBe(2)
    expect(s.bestStreak).toBe(2)
    expect(s.played).toBe(7) // archive plays still count here
    expect(s.bestThrows).toBe(1)
    expect(s.avgLoss).toBe(1)
  })
  it('is empty without results', () => {
    expect(dailySummary({}, '2026-12-16')).toEqual({ played: 0, streak: 0, bestStreak: 0, bestThrows: 0, avgLoss: null })
  })
})

describe('muggins lost in 3 player games', () => {
  const seats = [human('me', 'Me'), human('a', 'Ann'), human('b', 'Bob')]
  const d = deal(3, { dealer: 1, hands: [hp(10, 6), hp(8, 5), hp(6, 6)], crib: hp(4, 4), pegged: [2, 2, 2], muggins: [0, 3, 3] })
  const rec = (deals: typeof d[]) => game({ id: 'm3', endedAt: NOW - 1000, seats, mySeat: 0, scores: [80, 121, 90], winner: 1, history: deals })

  it('counts only the points this player lost', () => {
    // Ann took 3 from me, Bob took 3 from Ann.
    const s = computeStats([rec([{ ...d, mugginsFrom: [3, 3, 0] }])], all, NOW)
    expect(s.mugginsLost).toBe(3)
    expect(s.mugginsWon).toBe(0)
  })
  it('older deals without mugginsFrom keep the estimate', () => {
    expect(computeStats([rec([d])], all, NOW).mugginsLost).toBe(4) // all 6 taken, capped by the 4 I missed
  })
})

describe('discard figures worked out a little at a time', () => {
  it('matches working them out in one go, and quickStats leaves them out', async () => {
    const records = SAMPLE.map(r => ({ ...r, id: `slow-${r.id}` }))
    const seen = computeStats(SAMPLE, all)
    expect(seen.discardLoss).not.toBeNull()
    expect(throwsAnalysed(records)).toBe(false)
    expect(quickStats(records, all).discardLoss).toBeNull()
    expect(throwsAnalysed(records)).toBe(false)
    await new Promise<void>(done => { analyseThrows(records, done) })
    expect(throwsAnalysed(records)).toBe(true)
    expect(computeStats(records, all).discardLoss).toBe(seen.discardLoss)
    expect(quickStats(records, all)).toEqual({ ...seen, discardBest: null, discardLoss: null })
  })
})
