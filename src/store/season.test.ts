import { describe, expect, it } from 'vitest'
import { seasonOf, seasonYear, twelfthDay, twelfthStart } from './season'

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12)

describe('season', () => {
  it('is Christmas from 1 December to 5 January', () => {
    expect(seasonOf(d(2026, 11, 30))).toBeNull()
    expect(seasonOf(d(2026, 12, 1))).toBe('christmas')
    expect(seasonOf(d(2027, 1, 5))).toBe('christmas')
    expect(seasonOf(d(2027, 1, 6))).toBeNull()
    expect(seasonOf(d(2027, 7, 1))).toBeNull()
  })
  it('belongs to the year of its December', () => {
    expect(seasonYear(d(2026, 12, 31))).toBe(2026)
    expect(seasonYear(d(2027, 1, 3))).toBe(2026)
  })
  it('counts twelve days from Christmas Day', () => {
    expect(twelfthDay(d(2026, 12, 24))).toBe(0)
    expect(twelfthDay(d(2026, 12, 25))).toBe(1)
    expect(twelfthDay(d(2026, 12, 31))).toBe(7)
    expect(twelfthDay(d(2027, 1, 1))).toBe(8)
    expect(twelfthDay(d(2027, 1, 5))).toBe(12)
    expect(twelfthDay(d(2027, 1, 6))).toBe(0)
    expect([1, 7, 8, 12].map(n => twelfthDay(twelfthStart(2026, n)))).toEqual([1, 7, 8, 12])
  })
})
