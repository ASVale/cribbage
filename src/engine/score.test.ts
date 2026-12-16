import { describe, expect, it } from 'vitest'
import { handCombos, matchSelection, parseCard, parseCards, pegCombos, sumPoints } from './score'
import type { Combo } from './types'

const hand = (cards: string, starter: string, crib = false) => sumPoints(handCombos(parseCards(cards), parseCard(starter), crib))
const kinds = (combos: Combo[]) => combos.map(c => `${c.kind}${c.points}`).sort().join(' ')
const peg = (cards: string, end: 'go' | 'last' | null = null) => pegCombos(parseCards(cards), end)

describe('handCombos', () => {
  it('scores the famous hands', () => {
    expect(hand('5S 5H 5C JD', '5D')).toBe(29)
    expect(hand('5S 5H 5C 5D', 'JS')).toBe(28)
    expect(hand('5S 5H 5C 5D', 'KH')).toBe(28)
    expect(hand('7S 7H 8C 8D', '9S')).toBe(24)
    expect(hand('4S 4H 5C 5D', '6S')).toBe(24)
    expect(hand('3S 3H 3C 3D', '9S')).toBe(24)
  })
  it('scores zero ("nineteen")', () => {
    expect(hand('2S 4H 6C 8D', '10S')).toBe(0)
    expect(hand('AS 3H 9C JD', 'KS')).toBe(0)
  })
  it('counts flushes differently in hand and crib', () => {
    expect(hand('2H 4H 6H 8H', 'KS')).toBe(4 + 0)
    expect(hand('2H 4H 6H 8H', 'KS', true)).toBe(0)
    expect(hand('2H 4H 6H 8H', 'KH')).toBe(5)
    expect(hand('2H 4H 6H 8H', 'KH', true)).toBe(5)
    expect(hand('2H 4H 6H 8S', 'KH')).toBe(0)
  })
  it('counts nobs only for the jack of the starter suit', () => {
    expect(kinds(handCombos(parseCards('JH 2C 4S 7D'), parseCard('KH'), false))).toBe('nobs1')
    expect(hand('JH 2C 4S 7D', 'KS')).toBe(0)
    expect(hand('JH 2C 4S 7D', 'JS')).toBe(2)
  })
  it('splits a double-double run into four runs and two pairs', () => {
    const combos = handCombos(parseCards('3S 3H 4C 4D'), parseCard('5S'), false)
    expect(combos.filter(c => c.kind === 'run').map(c => c.points)).toEqual([3, 3, 3, 3])
    expect(combos.filter(c => c.kind === 'pair')).toHaveLength(2)
    expect(sumPoints(combos)).toBe(20)
  })
  it('scores a double run of four', () => {
    expect(hand('3S 4H 5C 6D', '6S')).toBe(4 + 4 + 2 + 2 + 2 + 2)
  })
})

describe('pegCombos', () => {
  it('finds runs played out of order', () => {
    expect(kinds(peg('4S 6H 5C'))).toBe('fifteen2 run3')
    expect(kinds(peg('2S 4H 3C 5D AS'))).toBe('fifteen2 run5')
  })
  it('ignores broken runs', () => {
    expect(kinds(peg('4S 6H 9C 5D'))).toBe('')
    expect(kinds(peg('4S 5H 5C 6D'))).toBe('')
  })
  it('scores pairs, pairs royal and double pairs royal', () => {
    expect(kinds(peg('9S 9H'))).toBe('pair2')
    expect(sumPoints(peg('7S 7H 7C'))).toBe(6)
    expect(sumPoints(peg('2S 2H 2C 2D'))).toBe(12)
    expect(sumPoints(peg('2S 3S 3H'))).toBe(2)
  })
  it('scores 15 and 31', () => {
    expect(kinds(peg('7S 8H'))).toBe('fifteen2')
    expect(kinds(peg('10S 10H JC AD'))).toBe('thirtyone2')
  })
  it('gives go and last card, replaced by 31', () => {
    expect(kinds(peg('10S 10H 9C', 'go'))).toBe('go1')
    expect(kinds(peg('10S 10H 9C', 'last'))).toBe('last1')
    expect(kinds(peg('10S 10H JC AD', 'go'))).toBe('thirtyone2')
    expect(kinds(peg('10S 10H JC AD', 'last'))).toBe('thirtyone2')
    expect(kinds(peg('5S 10H JC', 'go'))).toBe('go1')
    expect(kinds(peg('KS 5H', 'last'))).toBe('fifteen2 last1')
  })
})

describe('matchSelection', () => {
  const avail = handCombos(parseCards('4S 5H 6C 6D'), parseCard('6H'), false)
  const sel = (t: string, claimed: Combo[] = []) => matchSelection(avail, claimed, parseCards(t))
  it('takes every combination made of exactly the selection', () => {
    const r = sel('4S 5H 6C')
    expect(r.ok && kinds(r.combos)).toBe('fifteen2 run3')
  })
  it('takes three of a kind as three pairs', () => {
    const r = sel('6C 6D 6H')
    expect(r.ok && kinds(r.combos)).toBe('pair2 pair2 pair2')
  })
  it('reports already claimed', () => {
    const r = sel('6C 6D')
    expect(r.ok).toBe(true)
    expect(sel('6C 6D', r.ok ? r.combos : [])).toEqual({ ok: false, reason: 'already' })
  })
  it('reports a run or flush that is longer', () => {
    const run4 = handCombos(parseCards('2S 3H 4C 5D'), parseCard('KS'), false)
    expect(matchSelection(run4, [], parseCards('2S 3H 4C'))).toEqual({ ok: false, reason: 'longer' })
    const flush = handCombos(parseCards('2H 4H 6H 8H'), parseCard('KH'), false)
    expect(matchSelection(flush, [], parseCards('2H 4H 6H 8H'))).toEqual({ ok: false, reason: 'longer' })
  })
  it('rejects non-combinations and the whole hand', () => {
    expect(sel('4S 6C')).toEqual({ ok: false, reason: 'none' })
    expect(sel('4S 5H 6C 6D 6H')).toEqual({ ok: false, reason: 'none' })
  })
})
