import { describe, expect, it } from 'vitest'
import { rankThrows } from '../ai/discard'
import { parseCards } from '../engine/score'
import { breakdown, explainThrow, handParts, held, whyShort } from './explain'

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
    expect(text).toContain('his nob cancels out')
    expect(text).toContain('A jack can be part of 3 different runs of three and a king only 1')
    // The gap adds up to the difference between the two throws.
    expect(sum(why.gap.map(g => g.points))).toBeCloseTo(best.total - next.total, 9)
    expect(why.gap.find(g => g.label === 'His nob')).toBeUndefined()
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

describe('the short reason in the review', () => {
  const hands = ['AH AC 4D 6S JD KH', '5S 5H 6D 7C JS JD', '2C 3C 4C 9C KD KS', '4S 5S 6S 6H 10D KC', '7H 8H 8C 9D QS 2D', 'AS 2S 3D 5H 5C KD', '3C 7S QC 5C 10D 7H']

  it('is one sentence or two, plain, and never quotes hundredths of a point', () => {
    for (const hand of hands) for (const dealer of [true, false]) {
      const cards = parseCards(hand)
      const ranked = rankThrows(cards, dealer, 2)
      for (const made of ranked.slice(1)) {
        const lines = whyShort(cards, dealer, ranked[0], made, dealer ? 'your crib' : "Sam's crib")
        expect(lines.length).toBeGreaterThanOrEqual(1)
        expect(lines.length).toBeLessThanOrEqual(2)
        for (const l of lines) {
          expect(l).toMatch(/^[A-Z0-9].*\.$/)
          expect(l.slice(0, -1)).not.toMatch(/\. /)
          expect(l).not.toMatch(/\d\.\d|undefined|NaN|\u2014/)
          expect(l.length).toBeLessThan(190)
        }
      }
    }
  })

  it('counts what four cards hold before the starter, and says what it is made of', () => {
    expect(held(parseCards('3C 5C 7S 7H'))).toEqual({ points: 6, words: 'two fifteens and a pair' })
    expect(held(parseCards('4S 5S 6S 6H'))).toEqual({ points: 12, words: 'two fifteens, two runs of three and a pair' })
    expect(held(parseCards('2C 3C 4C 9C'))).toEqual({ points: 9, words: 'a fifteen, a run of three and a flush' })
    expect(held(parseCards('AH 4D 9S KH'))).toEqual({ points: 2, words: 'a fifteen' })
    expect(held(parseCards('AH 3D 9S KH'))).toEqual({ points: 0, words: '' })
    expect(held(parseCards('5S 5H 5D JC'))).toEqual({ points: 14, words: 'four fifteens and three of a kind' })
  })

  it('a better hand: says what the cards hold, not only that they score more', () => {
    // A game in the gallery: the queen and ten should have gone, and a seven went instead.
    const cards = parseCards('3C 7S QC 5C 10D 7H')
    const ranked = rankThrows(cards, false, 2)
    const made = ranked.find(t => t.thrown.includes(cards[2]) && t.thrown.includes(cards[5]))!
    expect(whyShort(cards, false, ranked[0], made, "Sam's crib")[0])
      .toBe('Keeping 3\u2663 5\u2663 7\u2660 7\u2665 holds 6 points before the starter is cut (two fifteens and a pair); the hand that was kept holds 4 (two fifteens).')
  })

  it('a better crib: says what the two cards do together', () => {
    // Your own crib: a five and a jack are fifteen already.
    const mine = parseCards('2H 5H 9D JC KS 3S')
    const r = rankThrows(mine, true, 2)
    const all = r.slice(1).map(m => whyShort(mine, true, r[0], m, 'your crib').join(' '))
    for (const l of all) expect(l).toMatch(/^(Keeping|Throwing|Both hands|Neither hand|The hand that was kept) /)
    // Somebody else's crib: seven and eight are a gift.
    const cards = parseCards('7D 8D 9S KS 2H 2C')
    const ranked = rankThrows(cards, false, 2)
    const gift = ranked.find(t => t.thrown.includes(cards[0]) && t.thrown.includes(cards[1]))!
    const line = whyShort(cards, false, ranked[0], gift, "Sam's crib").join(' ')
    expect(line).toMatch(/(holds \d+ points before the starter)|(7\u2666 8\u2666 add up to fifteen and are next to each other for a run: 2 points before anything else, a gift to Sam's crib\.)/)
  })

  it('jack or king into your own crib, the daily hand of 18 December: a jack fits in more runs', () => {
    const d = parseCards('AH AC 4D 6S JD KH')
    const r = rankThrows(d, true, 2)
    expect(r[1].thrown).toEqual(parseCards('6S KH'))
    expect(whyShort(d, true, r[0], r[1], 'your crib')[0]).toBe('Throwing 6\u2660 J\u2666 puts more in your crib: a jack fits in three different runs, a king in only one.')
  })

  it('names whose crib it is, and never calls it yours when it is not', () => {
    const cards = parseCards('5S 5H 6D 7C JS JD')
    const ranked = rankThrows(cards, false, 2)
    const all = ranked.slice(1).map(m => whyShort(cards, false, ranked[0], m, "Sam's crib").join(' ')).join(' ')
    expect(all).toMatch(/Sam's crib/)
    expect(all).not.toMatch(/your crib/)
  })

  it('works with three players, where five cards are dealt and one is thrown', () => {
    const cards = parseCards('5S 6H 7C 10D KC')
    const ranked = rankThrows(cards, false, 3)
    expect(handParts(cards, ranked[0].kept).reduce((a, b) => a + b, 0)).toBeCloseTo(ranked[0].handAvg, 9)
    for (const made of ranked.slice(1)) {
      const lines = whyShort(cards, false, ranked[0], made, "Sam's crib")
      expect(lines.join(' ')).not.toMatch(/undefined|NaN/)
      expect(lines.length).toBeLessThanOrEqual(2)
    }
  })
})
