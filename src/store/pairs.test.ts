import { describe, expect, it, vi } from 'vitest'
import { matchFromRecord, newCup } from './cup'
import { compactRecord, emptyData, readConfig, readData, readRecord, serialize } from './persist'
import { NOW, bot, deal, game, hp, human, shared } from './fixtures'

vi.mock('../ai/discard', () => ({
  throwLoss: (d: { thrown: number[][] }, seat: number) => (d.thrown[seat]?.[0] ?? 0) / 10,
}))

import { evaluateBadges } from './badges'
import { leagueTable } from './league'
import { opponentsOf, partnersOf } from './mine'
import { computeStats } from './stats'
import { dayDone } from './twelve'
import type { StatsFilter } from './types'

const me = human('me', 'Me')
const pat = human('p1', 'Pat')
const rae = human('r1', 'Rae')
const sam = human('s1', 'Sam')
const mia = human('m1', 'Mia')
const quinn = human('q1', 'Quinn')
const ron = human('ro', 'Ron')
const all: StatsFilter = { mode: 'all', players: 'all', days: 'all' }
const none = { beaten: {}, boss: null }

const four = () => deal(4, { dealer: 0, hands: [hp(8, 8), hp(6, 6), hp(4, 4), hp(2, 2)], crib: hp(4, 4), pegged: [3, 2, 1, 0] })
const sixDeal = () => deal(6, { dealer: 0, hands: new Array(6).fill(hp(4, 4)), crib: hp(4, 4), pegged: [1, 1, 1, 1, 1, 1], short: [0, 3] })
const threeDeal = () => deal(3, { dealer: 0, hands: [hp(8, 8), hp(6, 6), hp(4, 4)], crib: hp(4, 4), pegged: [3, 2, 1] })

/** Four in pairs: me and Pat (seats 0 and 2) against Rae and Sam (1 and 3). Pat pegged out. */
const pairsWon = game({
  id: 'p-won', endedAt: NOW - 3000, seats: [me, rae, pat, sam], mySeat: 0, pairs: true,
  scores: [121, 90, 121, 90], winner: 2, skunks: [0, 1, 0, 1], history: [four()],
})
/** The same table, lost and skunked: Rae pegged out. */
const pairsLost = game({
  id: 'p-lost', endedAt: NOW - 2000, seats: [me, rae, pat, sam], mySeat: 0, pairs: true,
  scores: [80, 121, 80, 121], winner: 1, skunks: [1, 0, 1, 0], history: [four()],
})
const sixSeats = [me, rae, pat, sam, bot('b1', 'Robin'), human('t1', 'Tess')]
/** Six playing alone: seat 3 won. */
const six = game({
  id: 'six', endedAt: NOW - 1000, seats: sixSeats, mySeat: 0,
  scores: [50, 60, 70, 121, 80, 90], winner: 3, skunks: [1, 1, 1, 0, 1, 1], history: [sixDeal()],
})
const sixWon = game({
  id: 'six-won', endedAt: NOW - 500, seats: sixSeats, mySeat: 0,
  scores: [121, 118, 70, 60, 90, 100], winner: 0, skunks: [0, 0, 1, 2, 0, 0], history: [sixDeal()],
})
/** Five people in pairs: Me and Mia share a hand, Pat and Quinn share one, Ron plays alone. */
const fiveWon = game({
  id: 'five', endedAt: NOW - 200, seats: [shared(me, mia), shared(pat, quinn), ron], mySeat: 0,
  scores: [121, 100, 70], winner: 0, skunks: [0, 0, 1], history: [threeDeal()],
})
const fiveLost = game({
  id: 'five-lost', endedAt: NOW - 100, seats: [shared(me, mia), shared(pat, quinn), ron], mySeat: 0,
  scores: [60, 121, 70], winner: 1, skunks: [1, 0, 0], history: [threeDeal()],
})

describe('who is on my side', () => {
  it('sees partners and mates as partners, not opponents', () => {
    expect(opponentsOf(pairsWon).map(p => p.name)).toEqual(['Rae', 'Sam'])
    expect(partnersOf(pairsWon).map(p => p.name)).toEqual(['Pat'])
    expect(opponentsOf(fiveWon).map(p => p.name)).toEqual(['Pat', 'Quinn', 'Ron'])
    expect(partnersOf(fiveWon).map(p => p.name)).toEqual(['Mia'])
    expect(opponentsOf(six)).toHaveLength(5)
    expect(partnersOf(six)).toEqual([])
  })
})

describe('statistics by side', () => {
  it('four in pairs: my partner pegged out, so I won, and the other pair is skunked once', () => {
    const s = computeStats([pairsWon], all, NOW)
    expect(s).toMatchObject({ games: 1, wins: 1, losses: 0, skunksGiven: 1, doubleSkunksGiven: 0, skunksTaken: 0 })
    expect(s.avgMargin).toBe(31)
    expect(s.biggestWin).toBe(31)
  })

  it('four in pairs, lost: skunked once as a pair', () => {
    const s = computeStats([pairsLost], all, NOW)
    expect(s).toMatchObject({ wins: 0, losses: 1, skunksTaken: 1, skunksGiven: 0 })
    expect(s.avgMargin).toBe(-41)
  })

  it('my partner is not an opponent in the filters', () => {
    const only = (f: Partial<StatsFilter>, r = pairsWon) => computeStats([r], { ...all, ...f }, NOW, false).games
    expect(only({ opponentId: 'r1' })).toBe(1)
    expect(only({ opponentId: 's1' })).toBe(1)
    expect(only({ opponentId: 'p1' })).toBe(0)
    const botPartner = game({ id: 'bp', endedAt: NOW, seats: [me, rae, bot('b1', 'Robin'), sam], mySeat: 0, pairs: true, scores: [121, 90, 121, 90], winner: 0, skunks: [0, 0, 0, 0], history: [four()] })
    expect(only({ mode: 'friends' }, botPartner)).toBe(1)
    expect(only({ mode: 'bots' }, botPartner)).toBe(0)
  })

  it('six playing alone: the winner is one seat, every other side is an opponent', () => {
    const lost = computeStats([six], all, NOW, false)
    expect(lost).toMatchObject({ wins: 0, losses: 1, skunksTaken: 1, skunksGiven: 0 })
    expect(lost.avgMargin).toBe(-71)
    const won = computeStats([sixWon], all, NOW, false)
    expect(won).toMatchObject({ wins: 1, skunksGiven: 1, doubleSkunksGiven: 1 })
    expect(won.avgMargin).toBe(3)
    expect(computeStats([six], { ...all, opponentId: 'p1' }, NOW, false).games).toBe(1)
  })

  it('five in pairs: my mate is a partner, the other seats and their mates are opponents', () => {
    const s = computeStats([fiveWon, fiveLost], all, NOW)
    expect(s).toMatchObject({ games: 2, wins: 1, skunksGiven: 1, skunksTaken: 1 })
    const games = (id: string) => computeStats([fiveWon], { ...all, opponentId: id }, NOW, false).games
    expect(games('q1')).toBe(1)
    expect(games('ro')).toBe(1)
    expect(games('m1')).toBe(0)
  })

  it('filters by the number of people at the table', () => {
    const two = game({ id: 'two', endedAt: NOW, seats: [me, rae], mySeat: 0, scores: [121, 90], winner: 0, history: [] })
    const three = game({ id: 'three', endedAt: NOW, seats: [me, rae, sam], mySeat: 0, scores: [121, 90, 80], winner: 0, history: [] })
    const recs = [pairsWon, six, fiveWon, two, three]
    const count = (players: StatsFilter['players']) => computeStats(recs, { ...all, players }, NOW, false).games
    expect(count('all')).toBe(5)
    expect(count(2)).toBe(1)
    expect(count(3)).toBe(1)
    // Four in pairs, six, and five people sharing three seats.
    expect(count(4)).toBe(3)
  })
})

describe('badges by side', () => {
  const earned = (records: Parameters<typeof evaluateBadges>[0]) => Object.keys(evaluateBadges(records, {}, none).earned)
  it('a partner pegging out wins me the game; whisker looks at the other sides', () => {
    expect(earned([pairsWon])).toContain('first-win')
    expect(earned([pairsWon])).toContain('skunk')
    expect(earned([pairsLost])).toContain('skunked')
    expect(earned([pairsLost])).not.toContain('first-win')
    expect(earned([sixWon])).toContain('whisker')
    expect(earned([sixWon])).toContain('double-skunk')
  })
  it('"three" is for exactly three seats without mates', () => {
    const threePlain = game({ id: 't3', endedAt: NOW, seats: [me, rae, sam], mySeat: 0, scores: [121, 80, 70], winner: 0, history: [threeDeal()] })
    expect(earned([threePlain])).toContain('three')
    expect(earned([fiveWon])).not.toContain('three')
    expect(earned([six])).not.toContain('three')
  })
  it('a comeback is measured against the best other side', () => {
    const d = { ...four(), scoresAfter: [20, 60, 20, 60] }
    const r = game({ id: 'cb', endedAt: NOW, seats: [me, rae, pat, sam], mySeat: 0, pairs: true, scores: [121, 100, 121, 100], winner: 2, skunks: [0, 0, 0, 0], history: [d] })
    expect(earned([r])).toContain('comeback')
  })
})

describe('league by side', () => {
  const d = new Date(NOW - 3000)
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const table = (r: Parameters<typeof leagueTable>[0]) => leagueTable(r, month, { bots: false, myId: 'me' })
  const row = (rows: ReturnType<typeof table>, key: string) => rows.find(r => r.key === key)!
  it('both partners win, with the points of the worst skunk among the losers', () => {
    const rows = table([pairsWon])
    expect(row(rows, 'me')).toMatchObject({ played: 1, won: 1, points: 3 })
    expect(row(rows, 'p1')).toMatchObject({ played: 1, won: 1, points: 3 })
    expect(row(rows, 'r1')).toMatchObject({ played: 1, won: 0, points: 0 })
    expect(row(rows, 's1')).toMatchObject({ played: 1, won: 0, points: 0 })
  })
  it('a mate on the winning seat wins too', () => {
    const rows = table([{ ...fiveWon, endedAt: NOW - 3000 }])
    expect(row(rows, 'me')).toMatchObject({ played: 1, won: 1, points: 3 })
    expect(row(rows, 'm1')).toMatchObject({ played: 1, won: 1, points: 3 })
    expect(row(rows, 'q1')).toMatchObject({ played: 1, won: 0 })
    expect(row(rows, 'ro')).toMatchObject({ played: 1, won: 0 })
  })
})

describe('the Christmas days by side', () => {
  it('day 7: my side won by 7 or more', () => {
    expect(dayDone(7, pairsWon)).toBe(true)
    expect(dayDone(7, pairsLost)).toBe(false)
    expect(dayDone(7, game({ id: 'close', endedAt: NOW, seats: [me, rae, pat, sam], mySeat: 0, pairs: true, scores: [121, 118, 121, 118], winner: 2, history: [four()] }))).toBe(false)
  })
  it('day 10: ten clear of the best other side', () => {
    const r = (after: number[]) => game({ id: 'd10', endedAt: NOW, seats: [me, rae, pat, sam], mySeat: 0, pairs: true, scores: [121, 90, 121, 90], winner: 0, history: [{ ...four(), scoresAfter: after }] })
    expect(dayDone(10, r([50, 40, 50, 40]))).toBe(true)
    expect(dayDone(10, r([50, 41, 50, 41]))).toBe(false)
    const s = (after: number[]) => game({ id: 'd10s', endedAt: NOW, seats: sixSeats, mySeat: 0, scores: [121, 1, 1, 1, 1, 1], winner: 0, history: [{ ...sixDeal(), scoresAfter: after }] })
    expect(dayDone(10, s([50, 10, 20, 30, 40, 41]))).toBe(false)
    expect(dayDone(10, s([50, 10, 20, 30, 40, 38]))).toBe(true)
  })
})

describe('the cup stays for two', () => {
  it('never takes a pairs, four or more, or mate record', () => {
    const p = (id: string, name: string) => ({ id, name, avatar: 'preset:fox' })
    const cup = newCup({ players: [p('me', 'Me'), p('r1', 'Rae'), p('x', 'Xi'), p('y', 'Yo')], format: 'league', target: 121, now: 1000 })
    expect(matchFromRecord(cup, pairsWon)).toBeNull()
    expect(matchFromRecord(cup, fiveWon)).toBeNull()
    const twoWithMates = game({ id: 'tm', endedAt: 5000, seats: [shared(me, mia), shared(rae, quinn)], mySeat: 0, scores: [121, 80], winner: 0, history: [] })
    expect(matchFromRecord(cup, twoWithMates)).toBeNull()
  })
})

describe('saving and loading', () => {
  const data = (...records: ReturnType<typeof game>[]) => ({ ...emptyData(), records })
  const roundTrip = (d: ReturnType<typeof data>) => readData(JSON.parse(serialize(d)))

  it('everything saved before pairs loads unchanged', () => {
    const old = { players: 3, target: 121, scoring: 'warn' }
    expect(readConfig(old)).toEqual(old)
    const twoSeat = game({ id: 'old', endedAt: NOW, seats: [me, rae], mySeat: 0, scores: [121, 90], winner: 0, history: [deal(2, { dealer: 0, hands: [hp(4, 4), hp(2, 2)], crib: hp(1, 1), pegged: [1, 1] })] })
    const back = roundTrip(data(twoSeat)).records[0]
    expect(back).toEqual(twoSeat)
    expect('pairs' in back.config).toBe(false)
    expect(back.seats[0]).not.toHaveProperty('mate')
  })

  it('last game settings may say four to six players and pairs', () => {
    expect(readConfig({ players: 6, target: 61, scoring: 'lost', pairs: true })).toEqual({ players: 6, target: 61, scoring: 'lost', pairs: true })
    expect(readConfig({ players: 5, target: 121, scoring: 'warn', pairs: true }).pairs).toBe(true)
    expect(() => readConfig({ players: 7, target: 121, scoring: 'warn' })).toThrow()
    expect(() => readConfig({ players: 4, target: 121, scoring: 'warn', pairs: 'yes' })).toThrow()
  })

  it('round trips a pairs record, a six-player record and a five-in-pairs record', () => {
    for (const r of [pairsWon, pairsLost, six, fiveWon]) expect(roundTrip(data(r)).records[0]).toEqual(r)
  })

  it('round trips the compact form, with the pairs and the mates', () => {
    for (const r of [pairsWon, six, fiveWon]) {
      const c = compactRecord(r)
      const back = roundTrip(data(c)).records[0]
      expect(back).toEqual(c)
      expect(back.config).toEqual(r.config)
      expect(back.seats).toEqual(r.seats)
      expect(back.history[0].dealt[0]).toEqual(r.history[0].dealt[0])
      expect(back.history[0].thrown[0]).toEqual(r.history[0].thrown[0])
    }
    // A seat dealt four throws nothing.
    const s = roundTrip(data(compactRecord(six))).records[0]
    expect(s.history[0].thrown[0]).toEqual([])
    expect(s.history[0].dealt[0]).toHaveLength(4)
  })

  it("keeps a mate's photo once however many records use it", () => {
    const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
    const r = game({ id: 'ph', endedAt: NOW, seats: [shared(me, { ...mia, avatar: photo }), shared(pat, quinn), ron], mySeat: 0, scores: [121, 100, 70], winner: 0, history: [threeDeal()] })
    expect(serialize(data(r)).split(photo).length - 1).toBe(1)
    expect(roundTrip(data(r)).records[0].seats[0].mate?.avatar).toBe(photo)
  })

  it('rejects malformed pairs and mate data like any bad field', () => {
    const json = (r: object) => JSON.parse(JSON.stringify(r))
    const bad = (edit: (x: any) => void, base: object = pairsWon) => { const x = json(base); edit(x); return () => readRecord(x) }
    expect(bad(x => { x.config.pairs = 'yes' })).toThrow()
    expect(bad(x => { x.config.pairs = 1 })).toThrow()
    // Pairs need a table of four or six seats.
    expect(bad(x => { x.config.players = 3; x.seats.pop(); x.scores.pop(); x.skunks.pop(); x.history = []; x.winner = 0 })).toThrow()
    // A mate only on a three-seat table without pairs.
    expect(bad(x => { x.seats[1].mate = { ...x.seats[2] } })).toThrow()
    expect(bad(x => { x.seats[0].mate = 'Mia' }, fiveWon)).toThrow()
    expect(bad(x => { x.seats[0].mate = { id: '', name: 'Mia', avatar: 'preset:fox', kind: 'human' } }, fiveWon)).toThrow()
    expect(bad(x => { x.seats[0].mate.mate = { ...x.seats[1].mate } }, fiveWon)).toThrow()
    expect(bad(x => { x.seats[2].mate = { ...x.seats[1].mate } }, fiveWon)).toThrow()
    // A damaged record is dropped from this phone's own storage, not the rest.
    const broken = json(fiveWon)
    broken.seats[0].mate = 7
    const file = JSON.parse(serialize(data(pairsWon)))
    file.records.push(broken)
    expect(readData(file, true).records.map(r => r.id)).toEqual(['p-won'])
    expect(() => readData(file)).toThrow()
  })

  it('still rejects hand and throw sizes that no deal can have', () => {
    const bad = (edit: (x: any) => void) => { const x = JSON.parse(JSON.stringify(six)); edit(x); return () => readRecord(x) }
    expect(readRecord(JSON.parse(JSON.stringify(six)))).toEqual(six)
    expect(bad(x => { x.history[0].dealt[1] = [0, 1, 2, 3, 4, 5, 6] })).toThrow()
    expect(bad(x => { x.history[0].thrown[1] = [0, 1, 2] })).toThrow()
    expect(bad(x => { x.history[0].thrown[1] = [60] })).toThrow()
    const c = JSON.parse(serialize(data(compactRecord(six)))).records[0]
    c.deals[0][5] = [1, 2, 3]
    expect(() => readRecord(c)).toThrow()
  })
})
