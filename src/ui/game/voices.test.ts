import { describe, expect, it } from 'vitest'
import type { SeatInfo } from '../../engine/types'
import { BANTER, bigHandLine, closingLines, HELLO_LINES, LOST_LINES, openingLines, pick, SKUNKED_LINES, VOICE_IDS, voiceOf, WIN_LINES } from './voices'

const seat = (id: string, kind: 'human' | 'bot' = 'human'): SeatInfo => ({ id, name: id, avatar: `preset:${id}`, kind })
const ids = Array.from({ length: 60 }, (_, i) => `game-${i * 7919}`)

describe('voice lines', () => {
  it('always picks something that exists', () => {
    for (let i = 0; i < 5000; i++) for (const n of [2, 6]) {
      const x = pick(`g${i * 104729}`, n)
      expect(Number.isInteger(x) && x >= 0 && x < n).toBe(true)
    }
  })
  it('has two exchanges for every pair, and no pair that cannot be found', () => {
    const want = VOICE_IDS.flatMap((a, i) => VOICE_IDS.slice(i + 1).map(b => `${a}|${b}`))
    expect(Object.keys(BANTER).sort()).toEqual(want.sort())
    for (const [k, v] of Object.entries(BANTER)) for (const line of v.flat()) expect(line.length, `${k}: ${line}`).toBeLessThan(60)
  })
  it('gives each person their own lines whichever seat they have', () => {
    const said = (seats: SeatInfo[]) => new Set(ids.flatMap(g => openingLines(seats, g)!.map(l => `${l.id}: ${l.text}`)))
    const one = said([seat('alex'), seat('richard')])
    expect(one).toEqual(new Set(['alex: Best behaviour today, Richard.', "richard: That won't save you.", "richard: What's that on your head?", 'alex: Dinner.']))
    expect(said([seat('richard'), seat('alex')])).toEqual(one)
    for (const g of ids) for (const l of openingLines([seat('richard'), seat('alex')], g)!) expect(l.id).toBe(l.seat === 0 ? 'richard' : 'alex')
  })
  it('works with three players, and uses every pair over time', () => {
    const seats = [seat('jack'), seat('fox'), seat('adam')]
    for (const g of ids) expect(openingLines(seats, g)!.map(l => l.seat).sort()).toEqual([0, 2])
    const trio = [seat('jack'), seat('simon'), seat('adam')]
    expect(new Set(ids.map(g => openingLines(trio, g)!.map(l => l.seat).sort().join(''))).size).toBe(3)
  })
  it('says nothing to the computer, to other pictures, or to the same person twice', () => {
    expect(openingLines([seat('alex'), seat('bot-medium', 'bot')], 'g')).toBeNull()
    expect(openingLines([seat('alex'), seat('fox')], 'g')).toBeNull()
    expect(openingLines([seat('alex'), seat('alex')], 'g')).toBeNull()
    expect(voiceOf({ ...seat('x'), avatar: 'preset:constructor' })).toBeNull()
    expect(bigHandLine([seat('alex'), seat('fox')], 0)).toBeNull()
    expect(closingLines([seat('alex'), seat('fox')], 0, [1], 'g')).toEqual([])
  })
  it('lets the computer play as one of the people, with their lines', () => {
    const table = [seat('fox'), seat('helena', 'bot')]
    expect(voiceOf(table[1])).toBe('helena')
    for (const g of ids) {
      const said = openingLines(table, g)!
      expect(said).toHaveLength(1)
      expect(said[0]).toMatchObject({ seat: 1, id: 'helena' })
      expect(HELLO_LINES.helena).toContain(said[0].text)
    }
    // Two of the people still trade lines, also when one of them is the computer.
    expect(openingLines([seat('alex'), seat('rachel', 'bot')], 'g')).toHaveLength(2)
    expect(bigHandLine(table, 0)).toMatchObject({ seat: 1, id: 'helena' })
    expect(closingLines(table, 1, [], 'g').map(l => l.seat)).toEqual([1])
    expect(closingLines(table, 0, [], 'g')).toEqual([{ seat: 1, id: 'helena', text: LOST_LINES.helena }])
    expect(closingLines(table, 0, [1], 'g')).toEqual([{ seat: 1, id: 'helena', text: SKUNKED_LINES.helena }])
  })
  it('gives the last opponent a voice of their own', () => {
    const table = [seat('alex'), seat('themuggins', 'bot')]
    expect(openingLines(table, 'g')).toMatchObject([{ seat: 1, id: 'themuggins' }])
    expect(closingLines(table, 1, [0], 'g').map(l => l.id)).toEqual(['themuggins', 'alex'])
    for (const lines of [HELLO_LINES, WIN_LINES]) for (const v of Object.values(lines)) for (const l of v) expect(l.length).toBeLessThan(60)
  })
  it('lets the winner speak first, then whoever was skunked', () => {
    expect(closingLines([seat('alex'), seat('adam')], 1, [0], 'g').map(l => l.id)).toEqual(['adam', 'alex'])
    expect(bigHandLine([seat('alex'), seat('adam')], 0)).toMatchObject({ seat: 1, id: 'adam' })
  })
})
