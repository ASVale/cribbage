import { describe, expect, it } from 'vitest'
import type { GameRecord, SeatInfo } from '../engine/types'
import { bot, game, human } from './fixtures'
import { champion, hasPeopleGames, leagueMonths, leagueTable, MIN_GAMES, monthKey, trophyHolder } from './league'

const me = human('me', 'Me')
const ann = human('o1', 'Ann')
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const OPTS = { bots: false, myId: 'me' }

let n = 0
function g(endedAt: number, seats: SeatInfo[], winner: number, o: { skunks?: (0 | 1 | 2)[]; mode?: GameRecord['mode']; id?: string } = {}) {
  return game({
    id: o.id ?? `g${++n}`, mode: o.mode ?? 'local', endedAt, seats, mySeat: 0,
    scores: seats.map((_, i) => (i === winner ? 121 : 90)), winner, skunks: o.skunks, history: [],
  })
}
const row = (rows: ReturnType<typeof leagueTable>, key: string) => rows.find(r => r.key === key)!

describe('league', () => {
  it('gives 2, 3 and 4 points for a win, skunk and double skunk', () => {
    const t = at(2026, 12, 5)
    const rows = leagueTable([
      g(t, [me, ann], 0),
      g(t + 1, [me, ann], 0, { skunks: [0, 1] }),
      g(t + 2, [me, ann], 0, { skunks: [0, 2] }),
    ], '2026-12', OPTS)
    expect(row(rows, 'me')).toMatchObject({ played: 3, won: 3, points: 9, me: true })
    expect(row(rows, 'o1')).toMatchObject({ played: 3, won: 0, points: 0, me: false })
  })

  it('merges guests by trimmed lowercase name and keeps the latest name and avatar', () => {
    const t = at(2026, 12, 5)
    const g1 = { ...human('guest-1', 'Sam '), avatar: 'preset:cat' }
    const g2 = { ...human('guest-2', 'sam'), avatar: 'preset:dog' }
    const rows = leagueTable([g(t, [me, g1], 1), g(t + 5, [me, g2], 1)], '2026-12', OPTS)
    expect(rows).toHaveLength(2)
    expect(row(rows, 'guest:sam')).toMatchObject({ played: 2, won: 2, points: 4, name: 'sam', avatar: 'preset:dog' })
  })

  it('leaves out computer games unless bots count', () => {
    const t = at(2026, 12, 5)
    const rob = bot('bot-medium-1', 'Robin')
    const records = [g(t, [me, rob], 0, { mode: 'bot' }), g(t + 1, [me, ann], 1), g(t + 2, [me, rob, ann], 1)]
    const people = leagueTable(records, '2026-12', OPTS)
    expect(people.map(r => r.key).sort()).toEqual(['me', 'o1'])
    expect(row(people, 'me').played).toBe(2)
    const all = leagueTable(records, '2026-12', { bots: true, myId: 'me' })
    expect(row(all, 'bot-medium-1')).toMatchObject({ kind: 'bot', played: 2, won: 1 })
    expect(row(all, 'me').played).toBe(3)
    expect(hasPeopleGames(records, '2026-12')).toBe(true)
    expect(hasPeopleGames([records[0]], '2026-12')).toBe(false)
  })

  it('never counts daily games and ignores duplicate ids', () => {
    const t = at(2026, 12, 5)
    const a = g(t, [me, ann], 0, { id: 'same' })
    const records = [a, a, g(t + 1, [me, ann], 0, { mode: 'daily' })]
    expect(row(leagueTable(records, '2026-12', OPTS), 'me')).toMatchObject({ played: 1, points: 2 })
    expect(leagueMonths([g(at(2026, 11, 3), [me, ann], 0, { mode: 'daily' })])).toEqual([])
  })

  it('uses local month boundaries', () => {
    const lastNight = at(2026, 11, 30, 23)
    const firstMorning = new Date(2026, 11, 1, 0, 30).getTime()
    expect(monthKey(lastNight)).toBe('2026-11')
    expect(monthKey(firstMorning)).toBe('2026-12')
    const records = [g(lastNight, [me, ann], 0), g(firstMorning, [me, ann], 1), g(at(2026, 10, 9), [me, ann], 0)]
    expect(leagueMonths(records)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(row(leagueTable(records, '2026-12', OPTS), 'o1').won).toBe(1)
    expect(row(leagueTable(records, '2026-11', OPTS), 'me').won).toBe(1)
  })

  it('sorts by points, win share, games played, then name', () => {
    const t = at(2026, 12, 5)
    const bo = human('b', 'Bo')
    const cy = human('c', 'Cy')
    const di = human('d', 'Di')
    const rows = leagueTable([
      g(t, [bo, cy], 0), g(t + 1, [bo, cy], 0), // bo 4 pts, 2/2
      g(t + 2, [cy, di], 0), g(t + 3, [cy, di], 0), // cy 4 pts, 2/4
      g(t + 4, [di, ann], 0), g(t + 5, [di, ann], 0), // di 4 pts, 2/4
    ], '2026-12', OPTS)
    expect(rows.map(r => r.name)).toEqual(['Bo', 'Cy', 'Di', 'Ann'])
    const flat = leagueTable([g(t, [ann, bo], 0), g(t + 1, [ann, bo], 1)], '2026-12', OPTS)
    expect(flat.map(r => r.name)).toEqual(['Ann', 'Bo'])
  })

  it('needs enough games, a win and a clear lead for a champion', () => {
    const t = at(2026, 12, 5)
    const few = leagueTable([g(t, [me, ann], 0), g(t + 1, [me, ann], 0)], '2026-12', OPTS)
    expect(MIN_GAMES).toBe(3)
    expect(champion(few)).toBeNull()
    const three = [g(t, [me, ann], 0), g(t + 1, [me, ann], 0), g(t + 2, [me, ann], 1)]
    expect(champion(leagueTable(three, '2026-12', OPTS))?.key).toBe('me')
    const tied = [...three, g(t + 3, [me, ann], 1)]
    expect(champion(leagueTable(tied, '2026-12', OPTS))).toBeNull()
    const winless = [g(t, [me, ann], 1), g(t + 1, [me, ann], 1), g(t + 2, [me, ann], 1)]
    expect(champion(leagueTable(winless, '2026-12', { bots: false, myId: 'x' }))?.key).toBe('o1')
    expect(champion([])).toBeNull()
    expect(champion([{ key: 'a', name: 'A', avatar: '', kind: 'human', me: false, played: 3, won: 0, points: 0 }])).toBeNull()
  })

  it('finds the trophy holder for the current month, falling back to computer games', () => {
    const now = at(2026, 12, 18)
    const rob = bot('bot-medium-1', 'Robin')
    const people = [at(2026, 12, 1), at(2026, 12, 2), at(2026, 12, 3)].map(t => g(t, [me, ann], 1))
    expect(trophyHolder(people, 'me', now)).toMatchObject({ key: 'o1', me: false })
    const solo = [at(2026, 12, 1), at(2026, 12, 2), at(2026, 12, 3)].map(t => g(t, [me, rob], 0, { mode: 'bot' }))
    expect(trophyHolder(solo, 'me', now)).toMatchObject({ key: 'me', me: true })
    expect(trophyHolder(people, 'me', at(2027, 1, 5))).toBeNull()
  })
})
