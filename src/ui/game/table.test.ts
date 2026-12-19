import { describe, expect, it } from 'vitest'
import { viewFor } from '../../engine/game'
import { sameSide, sideOf } from '../../engine/sides'
import { seatTable } from '../../engine/table'
import type { GameView, SeatInfo } from '../../engine/types'
import { DOUBLE_SKUNKED_LINES, LOST_LINES, SKUNKED_LINES } from './voices'
import { newGame, newTable5p } from './fixtures'
import { fewNames, headline, myTeamName, seatName, sideResults, throwCount, throwLabel, waitText } from './model'
import { isTable, lastWords, sidesOf, tableClosing, tableOpening, versusMoment } from './talk'

const person = (id: string, kind: 'human' | 'bot' = 'human'): SeatInfo => ({ id, name: id[0].toUpperCase() + id.slice(1), avatar: `preset:${id}`, kind })
const games = Array.from({ length: 60 }, (_, i) => `game-${i * 7919}`)
const skunkOf = (s: number) => (s < 61 ? 2 : s < 91 ? 1 : 0) as 0 | 1 | 2

/** A view of a fresh game with these people seated by seatTable (so pairs and shared seats are as in a real game). */
function tableView(people: SeatInfo[], pairs: boolean, seat = 0): GameView {
  const t = seatTable({ target: 121, scoring: 'lost', pairs }, people)
  const v = viewFor(newGame(t.config.players, 'lost', 7, 121, !!t.config.pairs), seat)
  return { ...v, config: t.config, seats: t.seats }
}

/** The same table as seen from the phone of the person sharing `seat`: they hold it on their own phone. */
const swapped = (v: GameView, seat: number): GameView =>
  ({ ...v, seats: v.seats.map((s, i) => (i === seat && s.mate ? { ...s.mate, mate: { ...s, mate: undefined } } : s)) })

const family6 = ['alex', 'jack', 'simon', 'rachel', 'adam', 'helena'].map(x => person(x))
// seatTable pairs people off in the order given: Alex with Rachel, Jack with Adam. They sit Alex, Jack, Rachel, Adam.
const family4 = ['alex', 'rachel', 'jack', 'adam'].map(x => person(x))
const family5 = ['alex', 'rachel', 'jack', 'adam', 'helena'].map(x => person(x))

describe('throwing at bigger tables', () => {
  it('the throw count comes from the deal: none for a seat dealt four', () => {
    const six = { ...viewFor(newGame(6), 0), dealer: 0 }
    expect([0, 1, 2, 3, 4, 5].map(s => throwCount(six, s))).toEqual([0, 1, 1, 1, 1, 0])
    const sixPairs = { ...viewFor(newGame(6, 'lost', 7, 121, true), 0), dealer: 0 }
    expect([0, 1, 2, 3, 4, 5].map(s => throwCount(sixPairs, s))).toEqual([0, 1, 1, 0, 1, 1])
    const five = { ...viewFor(newGame(5), 0), dealer: 2 }
    expect([0, 1, 2, 3, 4].map(s => throwCount(five, s))).toEqual([1, 1, 0, 1, 1])
    expect(throwCount(viewFor(newGame(2), 0), 0)).toBe(2)
    expect(throwCount(viewFor(newGame(4), 0), 0)).toBe(1)
  })
  it('the throw button names the crib: yours, ours when a partner deals, or the dealer\'s', () => {
    const v = viewFor(newGame(4, 'lost', 7, 121, true), 0)
    expect(throwLabel({ ...v, dealer: 0 }, 0)).toBe('Throw to your crib')
    expect(throwLabel({ ...v, dealer: 2 }, 0)).toBe('Throw to our crib')
    expect(throwLabel({ ...v, dealer: 1 }, 0)).toBe(`Throw to ${v.seats[1].name}'s crib`)
    const five = tableView(family5, true, 2)
    expect(throwLabel({ ...five, dealer: 1 }, 2)).toBe("Throw to Jack and Adam's crib")
  })
})

describe('names at a table with pairs', () => {
  it('a shared seat goes by both names, and its holder is "You and" the other', () => {
    const v = tableView(family5, true)
    expect(seatName(v, 1)).toBe('Jack and Adam')
    expect(myTeamName(v, 0)).toBe('You and Rachel')
    expect(myTeamName(v, 2)).toBe('You')
    expect(myTeamName(tableView(family4, true), 0)).toBe('You and Rachel')
    expect(myTeamName(tableView(family4, false), 0)).toBe('You')
  })
  it('waiting for four or more names says how many others', () => {
    expect(fewNames(['Jo', 'Kit', 'Nell'])).toBe('Jo, Kit and Nell')
    expect(fewNames(['Jo', 'Kit', 'Nell', 'Bea', 'Sam'])).toBe('Jo, Kit and 3 others')
    const v = { ...viewFor(newGame(6), 0), phase: 'discard' as const, waitingFor: [1, 2, 3, 4] }
    expect(waitText(v, 0)).toBe('Waiting for Sam, Jo and 2 others to throw')
  })
})

describe('the result at a table', () => {
  const over = (v: GameView, winner: number, scores: number[]) => ({ ...v, winner, scores })
  it('names the winning side, one score a side, and never skunks the winner\'s partner', () => {
    const v = tableView(family4, true)
    // Seats: 0 Alex, 1 Jack, 2 Rachel, 3 Adam. Alex and Rachel are a side.
    const won = sideResults(over(v, 2, [121, 70, 121, 70]), 0, skunkOf)
    expect(won).toHaveLength(2)
    expect(headline(won[0])).toBe('You and Rachel win')
    expect(won.map(r => [r.score, r.skunk])).toEqual([[121, 0], [70, 1]])
    const lost = sideResults(over(v, 1, [80, 121, 80, 121]), 0, skunkOf)
    expect(headline(lost[0])).toBe('Jack and Adam win')
    expect(lost[1].names).toEqual(['You', 'Rachel'])
    // Pass and play: nobody is "you".
    expect(headline(sideResults(over(v, 1, [80, 121, 80, 121]), -1, skunkOf)[1])).toBe('Alex and Rachel win')
  })
  it('alone it is "You win" or one name, and five in pairs names both on a shared seat', () => {
    const v = viewFor(newGame(6), 0)
    expect(headline(sideResults(over(v, 0, [121, 1, 2, 3, 4, 5]), 0, skunkOf)[0])).toBe('You win')
    expect(headline(sideResults(over(v, 3, [1, 2, 3, 121, 4, 5]), 0, skunkOf)[0])).toBe(`${v.seats[3].name} wins`)
    const five = tableView(family5, true, 1)
    expect(headline(sideResults(over(five, 1, [100, 121, 90]), 1, skunkOf)[0])).toBe('You and Adam win')
    expect(headline(sideResults(over(five, 0, [121, 100, 90]), 1, skunkOf)[0])).toBe('Alex and Rachel win')
  })
})

describe('the screen before the first cut, at four to six', () => {
  const kinds = [
    ['four in pairs', tableView(family4, true)],
    ['four', tableView(family4, false)],
    ['five in pairs', tableView(family5, true)],
    ['five', tableView(family5, false)],
    ['six in pairs', tableView(family6, true)],
    ['six', tableView(family6, false)],
  ] as const

  for (const [what, base] of kinds)
    it(`${what}: everybody once, by side; three speak with three or more sides and two with two, each from a different side, the same on every phone`, () => {
      expect(isTable(base)).toBe(true)
      for (const g of games) {
        const v = { ...base, id: g }
        const m = versusMoment(v, [0])
        if (m?.kind !== 'versus' || !m.sides) throw new Error('no table shown')
        const everyone = m.sides.flatMap(s => s.people.map(p => p.profile.id))
        expect(everyone.sort()).toEqual(sidesOf(v).flat().map(p => p.profile.id).sort())
        expect(new Set(everyone).size).toBe(everyone.length)
        // Three sides or more: exactly three speak, never more. Two sides: two.
        expect(m.lines).toHaveLength(m.sides.length >= 3 ? 3 : 2)
        for (const l of m.lines) expect(l.text).toMatch(/\w/)
        expect(new Set(m.lines.map(l => l.profile.id)).size).toBe(m.lines.length)
        expect(new Set(m.lines.map(l => l.side)).size).toBe(m.lines.length)
        // Every phone at the table hears the same two lines.
        const said = m.lines.map(l => `${l.profile.id}:${l.text}`)
        for (let seat = 0; seat < v.seats.length; seat++) {
          expect(tableOpening({ ...v, seat } as GameView, g, [seat]).map(l => `${l.profile.id}:${l.text}`)).toEqual(said)
          expect(tableOpening(swapped(v, seat), g, [seat]).map(l => `${l.profile.id}:${l.text}`)).toEqual(said)
        }
      }
    })

  it('nobody speaks at a table with no lines for each other, and the scene is still shown', () => {
    const quiet = tableView(['fox', 'owl', 'bear', 'cat', 'penguin', 'heart'].map(x => person(x)), false)
    const m = versusMoment(quiet, [0])
    expect(m).toMatchObject({ kind: 'versus', lines: [] })
    expect(m?.kind === 'versus' && m.sides?.length).toBe(6)
  })

  it('a phone never reads out its own holder\'s line, but does read the person sharing its seat', () => {
    for (const g of games) {
      const v = tableView(family5, true)
      for (const l of tableOpening(v, g, [0])) {
        const holder = l.seat === 0 && l.profile.id === v.seats[0].id
        expect(l.aloud).toBe(!holder)
      }
    }
  })

  it('two or three at the table are drawn as before', () => {
    expect(isTable(viewFor(newGame(3), 0))).toBe(false)
    expect(isTable(viewFor(newGame(2), 0))).toBe(false)
    expect(isTable(viewFor(newTable5p(), 0))).toBe(true)
  })
})

describe('the last words at four to six', () => {
  const kinds = [
    ['four in pairs', tableView(family4, true)],
    ['five in pairs', tableView(family5, true)],
    ['six in pairs', tableView(family6, true)],
    ['six', tableView(family6, false)],
  ] as const
  const loserLines = new Set([LOST_LINES, SKUNKED_LINES, DOUBLE_SKUNKED_LINES].flatMap(t => Object.values(t)))

  for (const [what, v] of kinds)
    it(`${what}: a winner first, then one from each of two sides that lost with three or more sides, and never a losing line from the winners' side`, () => {
      for (const g of games) for (let winner = 0; winner < v.seats.length; winner++) for (const level of [0, 1, 2]) {
        const skunks = v.seats.map((_, s) => (sameSide(v.config, s, winner) ? 0 : level))
        const lines = tableClosing(v, winner, skunks, g, [0])
        const won = sideOf(v.config, winner)
        // Three sides or more: exactly three speak, one from each of three sides. Two sides: the winner and one or two who lost.
        const sides = new Set(v.seats.map((_, s) => sideOf(v.config, s))).size
        if (sides >= 3) {
          expect(lines).toHaveLength(3)
          expect(new Set(lines.map(l => l.side)).size).toBe(3)
        } else {
          expect(lines.length).toBeLessThanOrEqual(3)
          expect(lines.length).toBeGreaterThanOrEqual(2)
        }
        expect(lines[0].side).toBe(won)
        for (const l of lines.slice(1)) {
          expect(l.side).not.toBe(won)
          expect(l.text).toMatch(/\w/)
        }
        for (const l of lines) if (l.side === won) expect(loserLines.has(l.text)).toBe(false)
        expect(new Set(lines.map(l => l.profile.id)).size).toBe(lines.length)
        if (level) expect(lines[0].text).toMatch(/skunk/i)
        // The same on every phone.
        expect(tableClosing(v, winner, skunks, g, [1]).map(l => l.text)).toEqual(lines.map(l => l.text))
      }
    })

  it('the one who pegged out speaks for the winners when they have lines', () => {
    const v = tableView(family4, true)
    for (const g of games) {
      expect(tableClosing(v, 2, [0, 0, 0, 0], g, [0])[0].profile.id).toBe('rachel')
      expect(tableClosing(v, 0, [0, 0, 0, 0], g, [0])[0].profile.id).toBe('alex')
    }
  })

  it('a winner\'s partner without lines leaves it to the other; with nobody to answer nobody speaks', () => {
    const v = tableView([person('fox'), person('rachel'), person('jack'), person('owl')], true)
    for (const g of games) expect(tableClosing(v, 0, [0, 0, 0, 0], g, [0]).map(l => l.profile.id)).toEqual(['rachel', 'jack'])
    const alone = tableView([person('alex'), person('fox'), person('owl'), person('bear')], true)
    expect(tableClosing(alone, 0, [0, 0, 0, 0], 'g', [0])).toEqual([])
  })

  it('lastWords keeps the old lines for two and three', () => {
    const v = { ...viewFor(newGame(2), 0), seats: [person('rachel'), person('richard')] }
    expect(lastWords(v, 0, [0, 0], [0]).map(l => l.seat)).toEqual([0, 1])
  })
})

describe('waiting on two people sharing a seat', () => {
  it('says they are, not is', () => {
    const v = { ...tableView(family5, true, 0), phase: 'count' as const, waitingFor: [1] }
    expect(waitText(v, 0)).toBe('Jack and Adam are counting')
    expect(waitText({ ...v, waitingFor: [2] }, 0)).toBe('Helena is counting')
  })
})

describe('beans at a bigger table', () => {
  it('with the bean hat off nobody mentions beans, and the same people still speak', () => {
    let swaps = 0
    for (const [people, pairs] of [[family4, true], [family4, false], [family5, true], [family5, false], [family6, true], [family6, false]] as const) {
      const v = tableView([...people], pairs)
      for (const g of games) {
        const scenes = [[tableOpening(v, g, [0]), tableOpening(v, g, [0], false)]]
        for (let winner = 0; winner < v.seats.length; winner++) for (const level of [0, 1, 2]) {
          const skunks = v.seats.map((_, s) => (sameSide(v.config, s, winner) ? 0 : level))
          scenes.push([tableClosing(v, winner, skunks, g, [0]), tableClosing(v, winner, skunks, g, [0], false)])
        }
        for (const [on, off] of scenes) {
          expect(off.map(l => l.profile.id)).toEqual(on.map(l => l.profile.id))
          for (const l of off) expect(/bean/i.test(l.text) || l.text === 'Dinner.', l.text).toBe(false)
          on.forEach((l, i) => { if (l.text !== off[i].text) swaps++ })
        }
      }
    }
    expect(swaps).toBeGreaterThan(50)
  })
})
