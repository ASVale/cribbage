import { describe, expect, it } from 'vitest'
import type { SeatInfo } from '../../engine/types'
import { TRIO_ENDS, TRIOS } from './trios'
import { AFTER, BANTER, closingLines, openingLines, SELF, WITHOUT_BEANS } from './talk'
import {
  bigHandLine, CAST, DOUBLE_SKUNKED_LINES, HELLO_LINES, LOST_LINES, NO_BEANS, pick, sayable, SKUNKED_LINES, TRIO_CAST, voiceOf, WIN_DOUBLE_LINES, WIN_LINES, WIN_SKUNK_LINES,
  type CastId,
} from './voices'

const seat = (id: string, kind: 'human' | 'bot' = 'human'): SeatInfo => ({ id, name: id, avatar: `preset:${id}`, kind })
const ids = Array.from({ length: 60 }, (_, i) => `game-${i * 7919}`)
const PAIRS = CAST.flatMap((a, i) => CAST.slice(i + 1).map(b => [a, b] as [CastId, CastId]))
const TRIO = CAST.filter(id => TRIO_CAST.includes(id))
const THREES = TRIO.flatMap((a, i) => TRIO.slice(i + 1).flatMap((b, j) => TRIO.slice(i + j + 2).map(c => [a, b, c] as [CastId, CastId, CastId])))
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]

describe('voice lines', () => {
  it('always picks something that exists', () => {
    for (let i = 0; i < 5000; i++) for (const n of [2, 6]) {
      const x = pick(`g${i * 104729}`, n)
      expect(Number.isInteger(x) && x >= 0 && x < n).toBe(true)
    }
  })
  it('has two exchanges for every pair, The Muggins included, and no pair that cannot be found', () => {
    expect(PAIRS).toHaveLength(36)
    expect(Object.keys(BANTER).sort()).toEqual(PAIRS.map(p => p.join('|')).sort())
    for (const [k, v] of Object.entries(BANTER)) for (const line of v.flat()) expect(line.length, `${k}: ${line}`).toBeLessThan(60)
  })
  it('gives each person their own lines whichever seat they have', () => {
    const said = (seats: SeatInfo[]) => new Set(ids.flatMap(g => openingLines(seats, g)!.map(l => `${l.id}: ${l.text}`)))
    const one = said([seat('alex'), seat('richard')])
    expect(one).toEqual(new Set(['alex: Best behaviour today, Richard.', "richard: That won't save you.", "richard: What's that on your head?", 'alex: Dinner.']))
    expect(said([seat('richard'), seat('alex')])).toEqual(one)
    for (const g of ids) for (const l of openingLines([seat('richard'), seat('alex')], g)!) expect(l.id).toBe(l.seat === 0 ? 'richard' : 'alex')
  })
  it('with a third player who is not one of the people, the two who are trade the lines of their pair', () => {
    const seats = [seat('jack'), seat('fox'), seat('adam')]
    for (const g of ids) {
      const said = openingLines(seats, g)!
      expect(said.map(l => l.seat).sort()).toEqual([0, 2])
      expect(BANTER['jack|adam'].flat()).toEqual(expect.arrayContaining(said.map(l => l.text)))
    }
    // Two wearing the same face and one other: still the lines of a pair, never of a three.
    for (const g of ids) expect(openingLines([seat('jack'), seat('jack'), seat('adam')], g)).toHaveLength(2)
  })
  it('says nothing to the computer or to other pictures', () => {
    expect(openingLines([seat('alex'), seat('bot-medium', 'bot')], 'g')).toBeNull()
    expect(openingLines([seat('alex'), seat('fox')], 'g')).toBeNull()
    expect(voiceOf({ ...seat('x'), avatar: 'preset:constructor' })).toBeNull()
    expect(bigHandLine([seat('alex'), seat('fox')], 0)).toBeNull()
    expect(closingLines([seat('alex'), seat('fox')], 0, [0, 1], 'g')).toEqual([])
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
    expect(closingLines(table, 1, [0, 0], 'g').map(l => l.seat)).toEqual([1])
    expect(closingLines(table, 0, [0, 0], 'g')).toEqual([{ seat: 1, id: 'helena', text: LOST_LINES.helena }])
    expect(closingLines(table, 0, [0, 1], 'g')).toEqual([{ seat: 1, id: 'helena', text: SKUNKED_LINES.helena }])
    expect(closingLines(table, 0, [0, 2], 'g')).toEqual([{ seat: 1, id: 'helena', text: DOUBLE_SKUNKED_LINES.helena }])
  })
  it('gives the last opponent a voice of their own, and an exchange with each of the people', () => {
    // Somebody with another picture: he greets them by himself.
    expect(openingLines([seat('fox'), seat('themuggins', 'bot')], 'g')).toMatchObject([{ seat: 1, id: 'themuggins' }])
    expect(HELLO_LINES.themuggins).toContain(openingLines([seat('fox'), seat('themuggins', 'bot')], 'g')![0].text)
    // One of the people: the two of them trade lines, as any pair does.
    const table = [seat('alex'), seat('themuggins', 'bot')]
    for (const g of ids) {
      const said = openingLines(table, g)!
      expect(said.map(l => l.id).sort()).toEqual(['alex', 'themuggins'])
      expect(BANTER['alex|themuggins'].flat()).toEqual(expect.arrayContaining(said.map(l => l.text)))
    }
    expect(closingLines(table, 1, [1, 0], 'g').map(l => l.id)).toEqual(['themuggins', 'alex'])
    for (const lines of [HELLO_LINES, WIN_LINES]) for (const v of Object.values(lines)) for (const l of v) expect(l.length).toBeLessThan(60)
  })
  it('lets the winner speak first, then whoever was skunked', () => {
    expect(closingLines([seat('alex'), seat('adam')], 1, [1, 0], 'g').map(l => l.id)).toEqual(['adam', 'alex'])
    expect(bigHandLine([seat('alex'), seat('adam')], 0)).toMatchObject({ seat: 1, id: 'adam' })
  })
})

describe('lines for every pair and every three', () => {
  it('has lines of its own for every three: all three speak before the game, and after it whoever wins', () => {
    expect(THREES).toHaveLength(56)
    const keys = THREES.map(t => t.join('|')).sort()
    expect(Object.keys(TRIOS).sort()).toEqual(keys)
    expect(Object.keys(TRIO_ENDS).sort()).toEqual(keys)
    for (const three of THREES) {
      const k = three.join('|')
      expect(TRIOS[k].map(x => x[0]).sort(), k).toEqual([...three].sort())
      TRIO_ENDS[k].forEach((talk, i) => {
        expect(talk[0][0], `${k}: the winner speaks first`).toBe(three[i])
        expect(talk.map(x => x[0]).sort(), k).toEqual([...three].sort())
      })
    }
  })

  it('has an exchange after the game for every pair, whichever of them wins', () => {
    expect(Object.keys(AFTER).sort()).toEqual(PAIRS.map(p => p.join('|')).sort())
  })

  it('never uses a line twice: not between pairs, not between threes, not between two and three players, not before and after', () => {
    const all = [
      ...Object.entries(BANTER).flatMap(([k, v]) => v.flat().map(t => [`before ${k}`, t])),
      ...Object.entries(AFTER).flatMap(([k, v]) => v.flat().map(t => [`after ${k}`, t])),
      ...Object.entries(SELF).flatMap(([k, v]) => [...v.before.flat(), ...v.after].map(t => [`themselves ${k}`, t])),
      ...Object.entries(TRIOS).flatMap(([k, v]) => v.map(x => [`before ${k}`, x[1]])),
      ...Object.entries(TRIO_ENDS).flatMap(([k, v]) => v.flat().map(x => [`after ${k}`, x[1]])),
    ]
    expect(all).toHaveLength(36 * 4 + 36 * 4 + 9 * 6 + 56 * 3 + 56 * 9)
    const seen = new Map<string, string>()
    const twice: string[] = []
    for (const [where, text] of all) {
      // The same words with other punctuation or capitals are still the same line.
      const key = text.toLowerCase().replace(/[^a-z]/g, '')
      if (seen.has(key)) twice.push(`"${text}" in ${seen.get(key)} and ${where}`)
      seen.set(key, where)
    }
    expect(twice).toEqual([])
    // Nor is one of them a line somebody says to anybody.
    const general = new Set([HELLO_LINES, WIN_LINES].flatMap(t => Object.values(t).flat()).concat([LOST_LINES, SKUNKED_LINES, DOUBLE_SKUNKED_LINES].flatMap(t => Object.values(t))))
    const plain = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '')
    const taken = new Set([...general].map(plain))
    expect(all.filter(([, t]) => taken.has(plain(t)))).toEqual([])
  })

  it('keeps every new line short enough for its bubble, and plain', () => {
    const fresh = [
      ...Object.values(AFTER).flatMap(v => v.flat()), ...Object.values(TRIOS).flatMap(v => v.map(x => x[1])),
      ...Object.values(TRIO_ENDS).flatMap(v => v.flat().map(x => x[1])), ...CAST.flatMap(c => [`${c}|themuggins`, `${c}|camandbert`].flatMap(k => BANTER[k]?.flat() ?? [])),
      ...Object.values(SELF).flatMap(v => [...v.before.flat(), ...v.after]),
    ]
    for (const t of fresh) {
      expect(t.length, t).toBeLessThan(50)
      expect(t, t).toMatch(/^[A-Z][A-Za-z ,.'?!:-]*[.!?]$/)
    }
    for (const table of [WIN_SKUNK_LINES, WIN_DOUBLE_LINES]) for (const t of Object.values(table)) {
      expect(t.split('{name}'), t).toHaveLength(2)
      expect(t.length, t).toBeLessThan(50)
    }
    for (const t of Object.values(DOUBLE_SKUNKED_LINES)) expect(t.length, t).toBeLessThan(50)
  })

  it('gives everyone a different opening line for each person they can sit down with', () => {
    for (const me of CAST) {
      const mine = CAST.filter(o => o !== me).flatMap(o => {
        const first = CAST.indexOf(me) < CAST.indexOf(o)
        const [x, y] = BANTER[first ? `${me}|${o}` : `${o}|${me}`]
        // In the first exchange the first of the key opens; in the second they reply.
        return first ? [x[0], y[1]] : [x[1], y[0]]
      })
      expect(new Set(mine).size, me).toBe(16)
    }
  })

  it('before a game for three all three speak, each as themselves, whatever seats they have', () => {
    for (const three of THREES) for (const o of ORDERS) {
      const seats = o.map(i => seat(three[i]))
      const said = openingLines(seats, 'g')!
      expect(said).toHaveLength(3)
      expect(said.map(l => l.seat).sort()).toEqual([0, 1, 2])
      for (const l of said) expect(l.id).toBe(seats[l.seat].id)
      expect(said.map(l => [l.id, l.text])).toEqual(TRIOS[three.join('|')])
      // The same on every phone and in every game: it belongs to the three, not to the game.
      expect(openingLines(seats, 'another game')).toEqual(said)
    }
  })

  it('after a game for three the winner speaks first and both of the others answer', () => {
    for (const three of THREES) for (const o of ORDERS) for (const winner of [0, 1, 2]) {
      const seats = o.map(i => seat(three[i]))
      const said = closingLines(seats, winner, [0, 0, 0], 'g')
      expect(said.map(l => l.seat)[0]).toBe(winner)
      expect(said.map(l => l.seat).sort()).toEqual([0, 1, 2])
      for (const l of said) expect(l.id).toBe(seats[l.seat].id)
      expect(said.map(l => [l.id, l.text])).toEqual(TRIO_ENDS[three.join('|')][three.indexOf(seats[winner].id as CastId)])
    }
  })

  it('after a game for two the winner speaks and the other answers, with the lines of that pair and that winner', () => {
    for (const [a, b] of PAIRS) for (const swap of [false, true]) for (const winner of [0, 1]) {
      const seats = swap ? [seat(b), seat(a)] : [seat(a), seat(b)]
      const said = closingLines(seats, winner, [0, 0], 'g')
      expect(said.map(l => l.seat)).toEqual([winner, 1 - winner])
      expect(said.map(l => l.text)).toEqual(AFTER[`${a}|${b}`][seats[winner].id === a ? 0 : 1])
    }
    // Also when one of them is the computer, and with somebody else's picture in the third seat.
    expect(closingLines([seat('alex'), seat('rachel', 'bot')], 1, [0, 0], 'g').map(l => l.text)).toEqual(AFTER['alex|rachel'][1])
    expect(closingLines([seat('jack'), seat('fox'), seat('adam')], 2, [0, 0, 0], 'g')).toEqual([
      { seat: 2, id: 'adam', text: AFTER['jack|adam'][1][0] }, { seat: 0, id: 'jack', text: AFTER['jack|adam'][1][1] },
    ])
    // The other picture wins: nobody has lines for that.
    expect(closingLines([seat('jack'), seat('fox'), seat('adam')], 1, [0, 0, 0], 'g')).toEqual([])
  })

  it('lets somebody play themselves: two lines before the game, and two after it whoever wins', () => {
    for (const id of CAST) {
      const seats = [seat(id), seat(id)]
      for (const g of ids) {
        const said = openingLines(seats, g)!
        expect(said.map(l => l.seat).sort(), id).toEqual([0, 1])
        expect(SELF[id].before, id).toContainEqual(said.map(l => l.text))
      }
      for (const winner of [0, 1]) {
        const said = closingLines(seats, winner, [0, 0], 'g')
        expect(said.map(l => l.seat)).toEqual([winner, 1 - winner])
        expect(said.map(l => l.text)).toEqual(SELF[id].after)
      }
    }
  })

  it('at a table for three with Cam and Bert, two people trade the lines of that pair', () => {
    const seats = [seat('jack'), seat('camandbert'), seat('rachel')]
    for (const g of ids) expect(openingLines(seats, g)).toHaveLength(2)
    for (const winner of [0, 1, 2]) {
      const said = closingLines(seats, winner, [0, 0, 0], 'g')
      expect(said).toHaveLength(2)
      expect(said[0].seat).toBe(winner)
    }
  })

  it('says something else when somebody is skunked, and something else again for a double skunk', () => {
    const two = [{ ...seat('rachel'), name: 'Rachel' }, { ...seat('jack'), name: 'Jack' }]
    const plain = closingLines(two, 0, [0, 0], 'g').map(l => l.text)
    const skunk = closingLines(two, 0, [0, 1], 'g').map(l => l.text)
    const double = closingLines(two, 0, [0, 2], 'g').map(l => l.text)
    expect(skunk).toEqual(['A skunk, Jack! I am framing the board.', SKUNKED_LINES.jack])
    expect(double).toEqual(['Double skunk! Nobody move. Photo, Jack.', DOUBLE_SKUNKED_LINES.jack])
    expect(new Set([...plain, ...skunk, ...double]).size).toBe(6)
    // The winner's own score never counts as a skunk.
    expect(closingLines(two, 0, [2, 0], 'g').map(l => l.text)).toEqual(plain)

    // Three at the table: the winner names the one who came off worst, and each of the others answers for themselves.
    const three = [...two, { ...seat('helena'), name: 'Helena' }]
    expect(closingLines(three, 2, [1, 2, 0], 'g')).toEqual([
      { seat: 2, id: 'helena', text: 'A double skunk, Jack? I am so sorry, dear.' },
      { seat: 0, id: 'rachel', text: SKUNKED_LINES.rachel },
      { seat: 1, id: 'jack', text: DOUBLE_SKUNKED_LINES.jack },
    ])
    expect(closingLines(three, 0, [0, 0, 1], 'g').map(l => l.text)).toEqual(['A skunk, Helena! I am framing the board.', LOST_LINES.jack, SKUNKED_LINES.helena])
    // Every person has all three kinds of line, and no two of them are the same.
    for (const id of [...CAST, 'santa' as const]) {
      expect(new Set([...WIN_LINES[id], WIN_SKUNK_LINES[id], WIN_DOUBLE_LINES[id], LOST_LINES[id], SKUNKED_LINES[id], DOUBLE_SKUNKED_LINES[id]]).size, id).toBe(7)
    }
  })
})

describe('lines about beans, which belong to the bean hat', () => {
  const strings = (x: unknown): string[] =>
    typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []
  const every = strings([BANTER, AFTER, SELF, TRIOS, TRIO_ENDS, HELLO_LINES, WIN_LINES, WIN_SKUNK_LINES, WIN_DOUBLE_LINES, LOST_LINES, SKUNKED_LINES, DOUBLE_SKUNKED_LINES])
  const beany = (t: string) => /bean/i.test(t)

  it('every line that mentions beans has one to say instead, with no beans in it, short, and unlike any other line', () => {
    const lines = new Set(every)
    for (const t of lines) if (beany(t)) expect(WITHOUT_BEANS[t], t).toBeTruthy()
    for (const [from, to] of Object.entries(WITHOUT_BEANS)) {
      expect(lines.has(from), `"${from}" is not a line any more`).toBe(true)
      expect(beany(to), to).toBe(false)
      expect(to.length, to).toBeLessThan(50)
      expect(lines.has(to), `"${to}" is already a line`).toBe(false)
    }
    const news = Object.values(WITHOUT_BEANS)
    expect(new Set(news.map(t => t.toLowerCase().replace(/[^a-z]/g, ''))).size).toBe(news.length)
    for (const [from, to] of Object.entries(NO_BEANS)) expect(WITHOUT_BEANS[from]).toBe(to)
  })

  it('with the bean hat off nobody mentions beans, before or after any game for two or three; with it on the lines are as written', () => {
    const tables = [...PAIRS, ...THREES].filter(t => t.includes('alex')).map(t => t.map(id => seat(id)))
    let swaps = 0
    for (const seats of tables) for (const g of ids.slice(0, 12)) {
      const scenes: [on: { text: string }[], off: { text: string }[]][] = [[openingLines(seats, g)!, openingLines(seats, g, false)!]]
      for (let w = 0; w < seats.length; w++) for (const level of [0, 1, 2]) {
        const skunks = seats.map((_, s) => (s === w ? 0 : level))
        scenes.push([closingLines(seats, w, skunks, g), closingLines(seats, w, skunks, g, false)])
      }
      for (const [on, off] of scenes) {
        expect(off).toHaveLength(on.length)
        for (const l of off) expect(beany(l.text) || l.text === 'Dinner.', l.text).toBe(false)
        on.forEach((l, i) => { if (l.text !== off[i].text) swaps++ })
      }
    }
    expect(swaps).toBeGreaterThan(50)
    // Alex alone against a computer opponent, greeting and winning.
    expect(sayable(WIN_LINES.alex[0], true)).toBe('Full of beans!')
    expect(sayable(WIN_LINES.alex[0], false)).toBe('That one felt good!')
    expect(closingLines([seat('alex', 'bot'), seat('fox')], 0, [0, 2], 'g', false)[0].text).toBe('A double skunk, fox! Tea all round.')
    expect(closingLines([seat('alex', 'bot'), seat('fox')], 0, [0, 2], 'g')[0].text).toBe('A double skunk, fox! Beans all round.')
  })
})
