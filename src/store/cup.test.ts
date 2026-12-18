import { describe, expect, it } from 'vitest'
import type { GameRecord, SeatInfo } from '../engine/types'
import { newBoard, setTotal, type BoardGame } from '../ui/scoreboard/model'
import {
  champion, clearResult, gameCount, matchFromBoard, matchFromRecord, markSeen, newCup, nextMatch, parseCup, setResult, standings,
  type Cup, type CupFormat, type CupPlayer,
} from './cup'

const NAMES = ['Sam', 'Jo', 'Kit', 'Ray', 'Bo', 'Lu', 'Max', 'Viv']
const people = (n: number): CupPlayer[] => NAMES.slice(0, n).map((name, i) => ({ id: i ? `cup-${i}` : 'me', name, avatar: 'preset:fox' }))

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  let s = seed
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
}
const make = (n: number, format: CupFormat, seed = 1) => newCup({ players: people(n), format, target: 121, now: 1000, rand: seeded(seed) })
const idx = (cup: Cup, name: string) => cup.players.findIndex(p => p.name === name)

/** Plays every game in order; the lower index wins unless `pick` says otherwise. */
function playOut(cup: Cup, pick: (a: number, b: number) => number = Math.min) {
  let c = cup
  for (let m = nextMatch(c), t = 2000; m; m = nextMatch(c), t++) c = setResult(c, m.id, pick(m.a!, m.b!), 0, t)
  return c
}

describe('game counts', () => {
  it('matches what a draw makes for 3 to 8 players', () => {
    for (let n = 3; n <= 8; n++) {
      expect(gameCount(n, 'league')).toBe(n * (n - 1) / 2 + 1)
      expect(gameCount(n, 'knockout')).toBe(n - 1)
      expect(make(n, 'knockout').matches).toHaveLength(n - 1)
      const league = make(n, 'league')
      expect(league.matches).toHaveLength(n * (n - 1) / 2)
      expect(playOut(league).matches).toHaveLength(gameCount(n, 'league'))
    }
  })
})

describe('league', () => {
  it('has everyone play everyone once, and avoids back to back games where it can', () => {
    for (let n = 3; n <= 8; n++) {
      const cup = make(n, 'league', n)
      const pairs = new Set(cup.matches.map(m => [m.a, m.b].sort().join('-')))
      expect(pairs.size).toBe(n * (n - 1) / 2)
      if (n >= 5) {
        for (let i = 1; i < cup.matches.length; i++) {
          const [x, y] = [cup.matches[i - 1], cup.matches[i]]
          expect([y.a, y.b].some(p => p === x.a || p === x.b)).toBe(false)
        }
      }
    }
  })

  it('scores, adds a final for the top two and crowns the winner', () => {
    let cup = make(4, 'league')
    const [S, J, K, R] = ['Sam', 'Jo', 'Kit', 'Ray'].map(n => idx(cup, n))
    // Sam wins all three, one by a skunk. Jo beats Kit and Ray. Kit beats Ray by a double skunk.
    const result = (a: number, b: number): [number, 0 | 1 | 2] => {
      const has = (x: number) => a === x || b === x
      if (has(S)) return [S, has(J) ? 1 : 0]
      if (has(J)) return [J, 0]
      return [K, 2]
    }
    const group = cup.matches.map(m => m.id)
    group.forEach((id, t) => {
      expect(cup.matches.some(m => m.final)).toBe(false)
      const m = cup.matches.find(x => x.id === id)!
      const [w, s] = result(m.a!, m.b!)
      cup = setResult(cup, id, w, s, 2000 + t)
    })
    // Jo and Kit both have 4 points: Jo won more games.
    const table = standings(cup)
    expect(table.map(r => r.player)).toEqual([S, J, K, R])
    expect(table.map(r => r.points)).toEqual([7, 4, 4, 0])
    const final = cup.matches.find(m => m.final)!
    expect([final.a, final.b]).toEqual([S, J])
    expect(nextMatch(cup)).toBe(final)
  })

  it('puts the final in once the group is done, and the final winner is champion', () => {
    let cup = make(3, 'league')
    const [S, J, K] = ['Sam', 'Jo', 'Kit'].map(n => idx(cup, n))
    for (const m of cup.matches) {
      const w = m.a === S || m.b === S ? S : J
      cup = setResult(cup, m.id, w, 0, 2000)
    }
    const final = nextMatch(cup)!
    expect(final.final).toBe(true)
    expect(final.round).toBe(2)
    expect([final.a, final.b].sort()).toEqual([S, J].sort())
    expect(champion(cup)).toBeNull()
    cup = setResult(cup, final.id, J, 0, 3000)
    expect(champion(cup)).toBe(J)
    expect(cup.finishedAt).toBe(3000)
    expect(nextMatch(cup)).toBeNull()
    expect(K).toBeGreaterThanOrEqual(0)
  })

  it('breaks ties on points, then games won, then the game between two, then the draw', () => {
    let cup = make(4, 'league', 7)
    const [S, J, K, R] = ['Sam', 'Jo', 'Kit', 'Ray'].map(n => idx(cup, n))
    const game = (x: number, y: number) => cup.matches.find(m => (m.a === x && m.b === y) || (m.a === y && m.b === x))!
    // Sam beats Kit, Kit beats Jo, Jo beats Sam, and everyone beats Ray: three level on 4 points and 2 wins.
    cup = setResult(cup, game(S, K).id, S, 0, 1)
    cup = setResult(cup, game(K, J).id, K, 0, 2)
    cup = setResult(cup, game(J, S).id, J, 0, 3)
    cup = setResult(cup, game(S, R).id, S, 0, 4)
    cup = setResult(cup, game(K, R).id, K, 0, 5)
    cup = setResult(cup, game(J, R).id, J, 0, 6)
    // Three-way tie on 4 points and 2 wins: the draw decides.
    const firstSeen = (p: number) => cup.matches.findIndex(m => m.a === p || m.b === p) * 2 + (cup.matches.find(m => m.a === p || m.b === p)!.a === p ? 0 : 1)
    const byDraw = [S, J, K].sort((x, y) => firstSeen(x) - firstSeen(y))
    expect(standings(cup).slice(0, 3).map(r => r.player)).toEqual(byDraw)
    expect(standings(cup)[3].player).toBe(R)

    // Make it two-way: Kit's win over Ray becomes a skunk, so Kit is clear; Sam and Jo are level and Jo beat Sam.
    cup = setResult(cup, game(K, R).id, K, 1, 7)
    const t = standings(cup)
    expect(t[0].player).toBe(K)
    expect(t.slice(1, 3).map(r => r.player)).toEqual([J, S])

    // Points come first: a double skunk over Ray takes Sam to the top.
    cup = setResult(cup, game(S, R).id, S, 2, 8)
    expect(standings(cup)[0].player).toBe(S)
  })

  it('takes the final away when a group result is cleared', () => {
    let cup = playOut(make(4, 'league'))
    expect(champion(cup)).not.toBeNull()
    const group = cup.matches[0]
    cup = clearResult(cup, group.id)
    expect(cup.matches.some(m => m.final)).toBe(false)
    expect(cup.finishedAt).toBeNull()
    expect(nextMatch(cup)!.id).toBe(group.id)
  })
})

describe('knockout', () => {
  for (const n of [3, 5, 6, 8]) {
    it(`draws ${n} players with byes and plays through to a champion`, () => {
      let size = 1
      while (size < n) size *= 2
      const cup = make(n, 'knockout', n)
      const first = cup.matches.filter(m => m.round === 1)
      expect(first).toHaveLength(n - size / 2)
      // Nobody is drawn twice into the first round or into round 2 straight off a bye.
      const placed = cup.matches.flatMap(m => [m.a, m.b]).filter(x => x !== null)
      expect(new Set(placed).size).toBe(placed.length)
      expect(placed).toHaveLength(n)
      expect(cup.matches.every(m => m.a !== null || m.b !== null || m.from)).toBe(true)
      expect(cup.matches.filter(m => m.final)).toHaveLength(1)
      expect(cup.matches[cup.matches.length - 1].final).toBe(true)

      // The highest index wins every time, so that player is champion.
      const done = playOut(cup, Math.max)
      expect(done.matches.every(m => m.winner !== null)).toBe(true)
      expect(champion(done)).toBe(n - 1)
      expect(done.finishedAt).not.toBeNull()
    })
  }

  it('names the rounds of 8 as quarter-finals, semi-finals and a final', () => {
    const cup = make(8, 'knockout')
    expect(cup.matches.map(m => m.round)).toEqual([1, 1, 1, 1, 2, 2, 3])
    expect(cup.matches[6].from).toEqual(['g5', 'g6'])
  })

  it('undoes later rounds when an earlier result is cleared', () => {
    let cup = playOut(make(8, 'knockout'))
    expect(champion(cup)).not.toBeNull()
    cup = clearResult(cup, 'g1')
    const [g1, g5, g7] = ['g1', 'g5', 'g7'].map(id => cup.matches.find(m => m.id === id)!)
    expect(g1.winner).toBeNull()
    expect(g5.winner).toBeNull()
    expect(g5.a).toBeNull()
    expect(g5.b).not.toBeNull()
    expect(g7.winner).toBeNull()
    expect(g7.a).toBeNull()
    expect(cup.matches.find(m => m.id === 'g6')!.winner).not.toBeNull()
    expect(cup.finishedAt).toBeNull()
    expect(champion(cup)).toBeNull()
    expect(nextMatch(cup)!.id).toBe('g1')
  })

  it('changing a result redoes what came after it', () => {
    let cup = playOut(make(4, 'knockout'))
    const g1 = cup.matches[0]
    const other = g1.winner === g1.a ? g1.b! : g1.a!
    cup = setResult(cup, 'g1', other, 1, 9000)
    expect(cup.matches[0].winner).toBe(other)
    expect(cup.matches[2].a).toBe(other)
    expect(cup.matches[2].winner).toBeNull()
  })

  it('ignores a winner who was not in the game', () => {
    const cup = make(4, 'knockout')
    const m = cup.matches[0]
    const outsider = [0, 1, 2, 3].find(p => p !== m.a && p !== m.b)!
    expect(setResult(cup, m.id, outsider, 0, 1)).toBe(cup)
    expect(setResult(cup, 'g3', 0, 0, 1)).toBe(cup)
  })
})

const seat = (id: string, name: string, kind: 'human' | 'bot' = 'human'): SeatInfo => ({ id, name, avatar: 'preset:fox', kind })
function record(o: { id?: string; seats: SeatInfo[]; winner: number; skunks?: (0 | 1 | 2)[]; endedAt?: number }): GameRecord {
  return {
    id: o.id ?? 'r1', mode: 'local', startedAt: 1500, endedAt: o.endedAt ?? 5000,
    config: { players: 2, target: 121, scoring: 'warn' }, seats: o.seats, mySeat: 0, scores: [121, 80],
    winner: o.winner, skunks: o.skunks ?? [0, 0], history: [],
  }
}

describe('results from saved games', () => {
  const cup = make(4, 'league')
  const m = cup.matches[0]
  const [pa, pb] = [cup.players[m.a!], cup.players[m.b!]]

  it('matches seats by id', () => {
    const r = record({ seats: [seat(pb.id, 'Someone'), seat(pa.id, 'Else')], winner: 1, skunks: [1, 0] })
    expect(matchFromRecord(cup, r)).toEqual({ matchId: m.id, winner: m.a, skunk: 1 })
  })

  it('matches seats by name when the id is new', () => {
    const r = record({ seats: [seat('guest-1', ` ${pa.name.toUpperCase()} `), seat('guest-2', pb.name.toLowerCase())], winner: 1, skunks: [2, 0] })
    expect(matchFromRecord(cup, r)).toEqual({ matchId: m.id, winner: m.b, skunk: 2 })
  })

  it('ignores games with the computer, older games, games already used and strangers', () => {
    const ok = { seats: [seat(pa.id, pa.name), seat(pb.id, pb.name)], winner: 0 }
    expect(matchFromRecord(cup, record(ok))).not.toBeNull()
    expect(matchFromRecord(cup, record({ ...ok, seats: [seat(pa.id, pa.name), seat('bot-easy-1', pb.name, 'bot')] }))).toBeNull()
    expect(matchFromRecord(cup, record({ ...ok, endedAt: 999 }))).toBeNull()
    expect(matchFromRecord(markSeen(cup, 'r1'), record(ok))).toBeNull()
    expect(matchFromRecord(cup, record({ ...ok, seats: [seat(pa.id, pa.name), seat('x', 'Nobody')] }))).toBeNull()
    expect(matchFromRecord(cup, record({ ...ok, seats: [seat(pa.id, pa.name), seat(pb.id, pb.name), seat('x', 'Third')] }))).toBeNull()
    const played = setResult(cup, m.id, m.a!, 0, 1)
    expect(matchFromRecord(played, record(ok))).toBeNull()
  })
})

describe('results from the board', () => {
  const cup = make(4, 'league')
  const m = cup.matches[0]
  const [pa, pb] = [cup.players[m.a!], cup.players[m.b!]]
  const board = (target: 121 | 61, loser: number): BoardGame => {
    let g = newBoard({ target, style: 'walnut', players: [{ name: pb.name.toLowerCase(), colour: 'red' }, { name: pa.name, colour: 'blue' }] })
    g = setTotal(g, 0, loser)
    return setTotal(g, 1, target)
  }

  it('counts a finished game between two players, with skunks as the game scores them', () => {
    const hit = matchFromBoard(cup, board(121, 100))!
    expect(hit).toMatchObject({ matchId: m.id, winner: m.a, skunk: 0 })
    expect(matchFromBoard(cup, board(121, 80))!.skunk).toBe(1)
    expect(matchFromBoard(cup, board(121, 40))!.skunk).toBe(2)
    expect(matchFromBoard(cup, board(61, 40))!.skunk).toBe(0)
    expect(matchFromBoard(cup, board(61, 20))!.skunk).toBe(1)
  })

  it('counts each board once and ignores unfinished games', () => {
    const g = board(121, 100)
    const hit = matchFromBoard(cup, g)!
    expect(matchFromBoard({ ...cup, seenBoard: hit.mark }, g)).toBeNull()
    const open = newBoard({ target: 121, style: 'walnut', players: [{ name: pa.name, colour: 'red' }, { name: pb.name, colour: 'blue' }] })
    expect(matchFromBoard(cup, setTotal(open, 0, 50))).toBeNull()
  })
})

describe('saving', () => {
  it('rejects rubbish', () => {
    for (const t of [null, '', 'x', '{}', '[]', 'null', '{"v":1}', JSON.stringify({ ...make(3, 'league'), players: [] })]) expect(parseCup(t)).toBeNull()
    const c = make(4, 'knockout')
    expect(parseCup(JSON.stringify({ ...c, target: 100 }))).toBeNull()
    expect(parseCup(JSON.stringify({ ...c, matches: c.matches.map(m => ({ ...m, a: 9 })) }))).toBeNull()
    expect(parseCup(JSON.stringify({ ...c, matches: c.matches.map(m => ({ ...m, winner: 7 })) }))).toBeNull()
  })

  it('round-trips a real cup', () => {
    let c = make(6, 'knockout')
    c = setResult(c, nextMatch(c)!.id, nextMatch(c)!.a!, 1, 4000)
    c = { ...markSeen(c, 'game-1'), seenBoard: 'a|b|121-80|30' }
    expect(parseCup(JSON.stringify(c))).toEqual(c)
    const done = playOut(make(5, 'league'))
    expect(parseCup(JSON.stringify(done))).toEqual(done)
  })
})
