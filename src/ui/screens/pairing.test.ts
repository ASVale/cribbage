import { describe, expect, it } from 'vitest'
import { seatTable } from '../../engine/table'
import type { SeatInfo } from '../../engine/types'
import { rowNote, botCast, botSeat, buildTable, dealNote, groupsOf, mixed, pairsHint, swapped, turnLine, turnSides } from './pairing'

const human = (id: string): SeatInfo => ({ id, name: id.toUpperCase(), avatar: 'preset:fox', kind: 'human' })
const folk = (n: number) => 'abcdef'.slice(0, n).split('').map(human)
const setup = { target: 121, scoring: 'warn' } as const

describe('groups', () => {
  it('are none without pairs, or with fewer than four', () => {
    expect(groupsOf(6, false)).toBeNull()
    expect(groupsOf(3, true)).toBeNull()
    expect(groupsOf(2, true)).toBeNull()
  })
  it('pair people off in the order given, the fifth on their own', () => {
    expect(groupsOf(4, true)!.map(g => g.members)).toEqual([[0, 1], [2, 3]])
    expect(groupsOf(6, true)!.map(g => g.label)).toEqual(['Pair 1', 'Pair 2', 'Pair 3'])
    const five = groupsOf(5, true)!
    expect(five.map(g => g.members)).toEqual([[0, 1], [2, 3], [4]])
    expect(five[2]).toMatchObject({ label: 'On their own', alone: true, side: 2 })
  })
})

describe('swapping and mixing', () => {
  it('swapping changes who is paired and leaves the rest', () => {
    expect(swapped([0, 1, 2, 3], 1, 2)).toEqual([0, 2, 1, 3])
    const list = [0, 1, 2, 3]
    swapped(list, 0, 3)
    expect(list).toEqual([0, 1, 2, 3])
  })
  it('mixing keeps the first places and every person', () => {
    for (const r of [0, 0.3, 0.99]) {
      const out = mixed([0, 1, 2, 3, 4, 5], 1, () => r)
      expect(out[0]).toBe(0)
      expect([...out].sort()).toEqual([0, 1, 2, 3, 4, 5])
    }
  })
})

describe('the people on this phone', () => {
  it('four, five and six in pairs sit partners opposite', () => {
    const four = buildTable({ ...setup, pairs: true }, folk(4), 'a')
    expect(four.table.config).toMatchObject({ players: 4, pairs: true })
    expect(four.table.seats.map(s => s.id)).toEqual(['a', 'c', 'b', 'd'])
    expect(four.mySeats).toEqual([0, 1, 2, 3])
    const six = buildTable({ ...setup, pairs: true }, folk(6), 'a')
    expect(six.table.seats.map(s => s.id)).toEqual(['a', 'c', 'e', 'b', 'd', 'f'])
  })
  it('seats follow the list when nobody is paired', () => {
    const t = buildTable(setup, folk(5), 'c')
    expect(t.table.seats.map(s => s.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(t.mySeats).toEqual([2, 0, 1, 3, 4])
  })
  it('five in pairs: two people share a seat, and that seat is counted once', () => {
    const t = buildTable({ ...setup, pairs: true }, folk(5), 'a')
    expect(t.table.config.players).toBe(3)
    expect(t.table.seats[0]).toMatchObject({ id: 'a', mate: { id: 'b' } })
    expect(t.table.seats[2].id).toBe('e')
    expect(t.mySeats).toEqual([0, 1, 2])
    // The second of a pair has the same seat as the first.
    expect(buildTable({ ...setup, pairs: true }, folk(5), 'b').mySeats[0]).toBe(0)
  })
  it('against the computer only I am here, wherever the computer players sit', () => {
    const cast = botCast(['easy', 'medium', 'hard', 'medium', 'easy'], ['A'])
    const people = [human('a'), ...cast]
    for (const pairs of [false, true]) {
      const t = buildTable({ ...setup, pairs }, people, 'a')
      expect(t.mySeats).toEqual([0])
      expect(t.table.seats.map(s => s.id)).toHaveLength(6)
    }
    expect(buildTable({ ...setup, pairs: true }, people.slice(0, 5), 'a').mySeats).toEqual([0])
  })
  it('matches seatTable for the config', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const pairs of [false, true])
      expect(buildTable({ ...setup, pairs }, folk(n), 'a').table).toEqual(seatTable({ ...setup, pairs }, folk(n)))
  })
})

describe('computer players', () => {
  it('five of one level are named apart, and never as a person at the table', () => {
    const cast = botCast(['medium', 'medium', 'medium', 'medium', 'medium'], ['Otto'])
    const names = cast.map(c => c.name)
    expect(new Set(names).size).toBe(5)
    expect(names).not.toContain('Otto')
    expect(new Set(cast.map(c => c.id)).size).toBe(5)
  })
  it('every name is different across all levels', () => {
    const cast = botCast(['easy', 'hard', 'easy', 'hard', 'medium'])
    expect(new Set(cast.map(c => c.name)).size).toBe(5)
    expect(cast.map(c => c.botLevel)).toEqual(['easy', 'hard', 'easy', 'hard', 'medium'])
  })
  it('botSeat keeps its signature', () => {
    expect(botSeat('hard', 1)).toMatchObject({ id: 'bot-hard-1', name: 'Wren', kind: 'bot', botLevel: 'hard', avatar: 'preset:bot-hard' })
    expect(botSeat('hard', 2, ['Wren']).name).toBe('Rook')
  })
})

describe('words', () => {
  it('say what pairs mean at each size', () => {
    expect(pairsHint(5)).toMatch(/shares one hand/)
    expect(pairsHint(4)).toMatch(/Two pairs/)
    expect(pairsHint(6)).toMatch(/Three pairs/)
    expect(dealNote(6, false)).toMatch(/dealer and the player on their right/)
    expect(dealNote(5, false)).toMatch(/dealer is dealt four/)
    expect(dealNote(4, false)).toBe('')
    expect(dealNote(6, true)).toMatch(/dealer's partner/)
  })
  it('gives the turn order', () => {
    expect(turnLine(4)).toBe('Partners sit opposite, so turns go pair 1, pair 2, pair 1, pair 2.')
    expect(turnLine(6)).toContain('pair 3, pair 1')
    expect(turnLine(5)).toMatch(/one hand/)
    expect(turnSides(5).map(t => t.side)).toEqual([0, 1, 2])
    expect(turnSides(5)[2].alone).toBe(true)
    expect(turnSides(6).map(t => t.side)).toEqual([0, 1, 2, 0, 1, 2])
  })
  it('names each row', () => {
    const base = { n: 5, pairs: true, kind: 'bot' as const, meAt: 0, names: ['A', 'B', 'C', 'D', 'E'] }
    expect(rowNote({ ...base, i: 0 })).toBe('You')
    expect(rowNote({ ...base, i: 1 })).toBe('Shares your hand. You play it.')
    expect(rowNote({ ...base, i: 3 })).toBe("Shares C's hand")
    expect(rowNote({ ...base, i: 4 })).toBe('Computer')
    const six = { ...base, n: 6 }
    expect(rowNote({ ...six, i: 1 })).toBe('Your partner')
    expect(rowNote({ ...six, i: 2 })).toBe('Computer')
    expect(rowNote({ ...six, pairs: false, i: 2 })).toBe('Computer')
    expect(rowNote({ ...six, pairs: false, kind: 'local', i: 2 })).toBe('Seat 3')
  })
})

import { lobbyGroups, mixSwaps, pairsOutcome, takenPlaces } from './pairing'

describe('the lobby', () => {
  const room = ['host', null, 'g2', 'bot3', null, 'g5']
  it('pairs the taken places in order, skipping open ones, bots included', () => {
    expect(takenPlaces(room)).toEqual([0, 2, 3, 5])
    expect(lobbyGroups(room, true)!.map(g => g.places)).toEqual([[0, 2], [3, 5]])
    expect(lobbyGroups(['h', 'a', 'b', 'c', 'd', null], true)!.map(g => g.places)).toEqual([[0, 1], [2, 3], [4]])
    expect(lobbyGroups(['h', 'a', 'b', 'c', 'd', null], true)![2]).toMatchObject({ alone: true, label: 'On their own' })
  })
  it('makes no pairs with fewer than four, or when off', () => {
    expect(lobbyGroups(['h', null, 'a', 'b', null, null], true)).toBeNull()
    expect(lobbyGroups(room, false)).toBeNull()
  })
  it('mixing never touches the host and ends in the order chosen', () => {
    for (const r of [0, 0.2, 0.5, 0.99]) {
      const places = [0, 2, 3, 4, 5]
      const swaps = mixSwaps(places, () => r)
      expect(swaps.flat()).not.toContain(0)
      const at: Record<number, string> = { 0: 'h', 2: 'a', 3: 'b', 4: 'c', 5: 'd' }
      for (const [x, y] of swaps) [at[x], at[y]] = [at[y], at[x]]
      expect(places.map(p => at[p]).sort()).toEqual(['a', 'b', 'c', 'd', 'h'])
      expect(at[0]).toBe('h')
    }
  })
  it('says what pairs make', () => {
    expect([4, 5, 6].map(pairsOutcome)).toEqual(['Two pairs', 'Two pairs and one on their own', 'Three pairs'])
    expect(pairsOutcome(3)).toBe('')
  })
})
