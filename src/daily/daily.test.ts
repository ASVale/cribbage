import { describe, expect, it } from 'vitest'
import { rankThrows } from '../ai/discard'
import { dailyHand, dateKey, FIRST_DAY } from './daily'

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number)
  return dateKey(new Date(y, m - 1, d + n))
}

describe('dailyHand', () => {
  it('is deterministic', () => {
    expect(dailyHand('2026-12-16')).toEqual(dailyHand('2026-12-16'))
    expect(dailyHand(FIRST_DAY)).toEqual(dailyHand(FIRST_DAY))
    expect(dailyHand('2026-12-16').cards).not.toEqual(dailyHand('2026-12-17').cards)
  })

  it('keeps the same hand for a fixed date (guards against accidental changes)', () => {
    const h = dailyHand('2026-12-01')
    expect(h).toMatchInlineSnapshot(`
      {
        "cards": [
          26,
          14,
          3,
          16,
          4,
          6,
        ],
        "date": "2026-12-01",
        "isDealer": false,
        "scores": [
          42,
          34,
        ],
      }
    `)
  })

  it('gives a valid, close, varied hand every day for a year', () => {
    let dealer = 0, close = 0, late = 0, slowest = 0
    for (let i = 0; i < 366; i++) {
      const date = addDays(FIRST_DAY, i)
      const start = performance.now()
      const h = dailyHand(date)
      slowest = Math.max(slowest, performance.now() - start)
      expect(h.date).toBe(date)
      expect(h.cards).toHaveLength(6)
      expect(new Set(h.cards).size).toBe(6)
      for (const c of h.cards) expect(Number.isInteger(c) && c >= 0 && c < 52).toBe(true)
      for (const s of h.scores) expect(s >= 0 && s <= 115 && Number.isInteger(s)).toBe(true)
      const r = rankThrows(h.cards, h.isDealer, 2)
      if (Math.round((r[0].total - r[1].total) * 100) <= 60) close++
      if (h.isDealer) dealer++
      if (Math.max(...h.scores) >= 90) late++
    }
    console.log(`daily: ${dealer}/366 dealer, ${close}/366 close, ${late}/366 late game, slowest ${slowest.toFixed(1)} ms`)
    expect(close).toBe(366)
    expect(dealer).toBeGreaterThan(140)
    expect(dealer).toBeLessThan(226)
    expect(late).toBeGreaterThan(10)
    expect(slowest).toBeLessThan(1000) // about 18 ms when idle; generous for busy machines
  })

  it('does not simply alternate', () => {
    const seq = Array.from({ length: 30 }, (_, i) => dailyHand(addDays(FIRST_DAY, i)).isDealer)
    const flips = seq.slice(1).filter((x, i) => x !== seq[i]).length
    expect(flips).toBeGreaterThan(5)
    expect(flips).toBeLessThan(29)
  })
})

describe('dateKey', () => {
  it('uses the local date', () => {
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
