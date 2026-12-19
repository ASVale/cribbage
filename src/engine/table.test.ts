import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { sideOf } from './sides'
import { canPair, inPairs, peopleAt, peopleCount, seatTable, sideName, sidePeople } from './table'
import type { SeatInfo } from './types'

const people = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: 'ABCDEF'[i], avatar: 'preset:fox', kind: 'human' }))
const setup = { target: 121, scoring: 'lost' } as const
const names = (xs: { name: string }[]) => xs.map(x => x.name).join('')

describe('seating a table', () => {
  it('without pairs everyone sits in the order given', () => {
    for (let n = 2; n <= 6; n++) {
      const t = seatTable(setup, people(n))
      expect(t.config).toEqual({ ...setup, players: n })
      expect(names(t.seats)).toBe('ABCDEF'.slice(0, n))
      expect(t.order).toEqual([...Array(n).keys()])
      expect(inPairs(t.config, t.seats)).toBe(false)
    }
  })
  it('pairs are ignored with two or three', () => {
    for (const n of [2, 3]) expect(seatTable({ ...setup, pairs: true }, people(n)).config).toEqual({ ...setup, players: n })
    expect(canPair(3)).toBe(false)
    expect(canPair(4) && canPair(5) && canPair(6)).toBe(true)
  })
  it('four in pairs: partners opposite, first with second', () => {
    const t = seatTable({ ...setup, pairs: true }, people(4))
    expect(t.config).toEqual({ ...setup, players: 4, pairs: true })
    expect(names(t.seats)).toBe('ACBD')
    expect(t.order).toEqual([0, 2, 1, 3])
    expect(sidePeople(t.config, t.seats).map(names)).toEqual(['AB', 'CD'])
    expect(inPairs(t.config, t.seats)).toBe(true)
  })
  it('six in pairs: three pairs, partners opposite', () => {
    const t = seatTable({ ...setup, pairs: true }, people(6))
    expect(names(t.seats)).toBe('ACEBDF')
    expect(sidePeople(t.config, t.seats).map(names)).toEqual(['AB', 'CD', 'EF'])
    expect(t.order.map((_, i) => sideOf(t.config, i % t.config.players))).toEqual([0, 1, 2, 0, 1, 2])
  })
  it('five in pairs: three seats, two of them shared, and the fifth alone', () => {
    const t = seatTable({ ...setup, pairs: true }, people(5))
    expect(t.config).toEqual({ ...setup, players: 3 })
    expect(t.seats.map(s => s.name + (s.mate?.name ?? ''))).toEqual(['AB', 'CD', 'E'])
    expect(t.order).toEqual([0, 2, 4, 1, 3])
    // Person i at the table plays seat i % players.
    expect(t.order.map((p, i) => [people(5)[p].name, i % 3])).toEqual([['A', 0], ['C', 1], ['E', 2], ['B', 0], ['D', 1]])
    expect(peopleCount(t.seats)).toBe(5)
    expect(names(peopleAt(t.seats))).toBe('ABCDE')
    expect(inPairs(t.config, t.seats)).toBe(true)
    expect(sidePeople(t.config, t.seats).map(sideName)).toEqual(['A and B', 'C and D', 'E'])
    expect(createGame(t.config, t.seats, 1).seats[0].mate?.name).toBe('B')
  })
  it('a mate never carries a mate', () => {
    const odd = people(5).map((p, i) => (i === 1 ? { ...p, mate: people(6)[5] } : p))
    expect(seatTable({ ...setup, pairs: true }, odd).seats[0].mate).not.toHaveProperty('mate')
  })
})
