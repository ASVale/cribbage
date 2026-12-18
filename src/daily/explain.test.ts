import { describe, expect, it } from 'vitest'
import { rankThrows } from '../ai/discard'
import { parseCards } from '../engine/score'
import { breakdown, explainThrow } from './explain'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('explaining a throw', () => {
  // The daily hand of 18 December 2026: the best two throws differ only in jack or king.
  const dealt = parseCards('AH AC 4D 6S JD KH')
  const ranked = rankThrows(dealt, true, 2)
  const [best, next] = ranked

  it('splits every throw so that the kinds add up to its hand average and the crib rows to its crib average', () => {
    for (const hand of ['AH AC 4D 6S JD KH', '5S 5H 6D 7C JS JD', '2C 3C 4C 9C KD KS']) {
      const cards = parseCards(hand)
      for (const t of rankThrows(cards, false, 2).slice(0, 4)) {
        const b = breakdown(cards, t)
        expect(sum(b.hand)).toBeCloseTo(t.handAvg, 9)
        expect(sum(b.crib) + b.other).toBeCloseTo(t.cribAvg, 9)
      }
    }
  })

  it('knows a jack is nobs 11 times in 46 wherever it goes', () => {
    const jackThrown = breakdown(dealt, best), jackKept = breakdown(dealt, next)
    expect(best.thrown).toEqual(parseCards('6S JD'))
    expect(jackKept.hand[4]).toBeCloseTo(11 / 46, 9)
    expect(jackThrown.hand[4]).toBe(0)
    expect(jackThrown.crib[4]).toBeGreaterThan(0.23)
  })

  it('says in words why the jack goes to the crib and not the king', () => {
    const why = explainThrow(dealt, true, best, next)
    const text = why.lines.join(' ')
    expect(why.lines[0]).toContain('6♠ J♦')
    expect(why.lines[0]).toContain('very little in it')
    expect(text).toContain('Keeping A♥ A♣ 4♦ J♦ is the better hand')
    expect(text).toContain('6♠ J♦ is worth more in your crib')
    expect(text).toContain('nobs cancels out')
    expect(text).toContain('A jack can be part of 3 different runs of three and a king only 1')
    // The gap adds up to the difference between the two throws.
    expect(sum(why.gap.map(g => g.points))).toBeCloseTo(best.total - next.total, 9)
    expect(why.gap.find(g => g.label === 'Nobs')).toBeUndefined()
    expect(why.total).toMatchObject({ a: best.total, b: next.total })
  })

  it('turns the crib round for the player who does not own it', () => {
    const cards = parseCards('5S 5H 6D 7C JS JD')
    const [a, b] = rankThrows(cards, false, 2)
    const why = explainThrow(cards, false, a, b)
    expect(why.total.label).toBe('Hand minus crib')
    expect(sum(why.gap.map(g => g.points))).toBeCloseTo(a.total - b.total, 9)
    expect(why.lines.join(' ')).toContain("the other player's crib")
  })
})
