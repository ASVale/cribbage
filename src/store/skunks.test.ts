import { describe, expect, it } from 'vitest'
import { opponentSeat, SKUNKS_ID, styleOf, OPPONENTS } from '../ai/family'
import type { GameRecord, SeatInfo } from '../engine/types'
import { afterGame, NO_SKUNKS, readSkunks } from './skunks'
import type { SkunkProgress } from './types'
import { again, first, lose, LOSE, LOSE_SKUNKED, WIN, WIN_AGAIN, type Beat } from '../ui/skunk/script'

const me: SeatInfo = { id: 'me', name: 'Jack', avatar: 'preset:jack', kind: 'human' }
const rachel = opponentSeat('rachel'), pair = opponentSeat(SKUNKS_ID)
const game = (won: boolean, mine: number, against = rachel, over: Partial<GameRecord> = {}): GameRecord => ({
  id: 'g', mode: 'bot', startedAt: 1, endedAt: 1000, config: { players: 2, target: 121, scoring: 'warn' }, seats: [me, against], mySeat: 0,
  scores: won ? [121, mine] : [mine, 121], winner: won ? 0 : 1, skunks: won ? [0, 0] : [mine < 61 ? 2 : mine < 91 ? 1 : 0, 0], history: [], ...over,
})
const play = (s: SkunkProgress, ...gs: GameRecord[]) => gs.reduce(afterGame, s)

describe('skunked twice over', () => {
  it('locks the player in with what they scored, in any kind of game but the daily hand', () => {
    for (const mode of ['bot', 'online', 'local'] as const)
      expect(play(NO_SKUNKS, game(false, 58, rachel, { mode }))).toEqual({ ...NO_SKUNKS, visits: 1, scene: 'first', stunk: { at: 1000, score: 58, tries: 0, wear: false } })
    expect(play(NO_SKUNKS, game(false, 58, rachel, { mode: 'daily' }))).toBe(NO_SKUNKS)
  })

  it('leaves everybody else alone: a win, a close game, one skunk, or somebody else skunked twice', () => {
    for (const g of [game(true, 58), game(false, 100), game(false, 61), game(true, 30, rachel, { skunks: [0, 2] })]) expect(play(NO_SKUNKS, g)).toBe(NO_SKUNKS)
  })

  it('only beating the two of them opens the door, and only the first time is the hat new', () => {
    const locked = play(NO_SKUNKS, game(false, 58))
    expect(play(locked, game(true, 90))).toBe(locked)
    expect(play(locked, game(false, 40))).toBe(locked)
    const lost = play(locked, game(false, 100, pair), game(false, 70, pair))
    expect(lost).toMatchObject({ scene: 'lose', stunk: { tries: 2, skunked: true, score: 58 } })
    const out = play(lost, game(true, 90, pair, { endedAt: 5000 }))
    expect(out).toEqual({ stunk: null, visits: 1, beaten: 5000, smelly: 0, scene: 'win' })
    const back = play({ ...out, scene: null }, game(false, 44), game(true, 90, pair, { endedAt: 9000 }))
    expect(back).toMatchObject({ stunk: null, visits: 2, beaten: 5000, scene: 'winAgain' })
  })

  it('a double skunk from the two of them, while locked in, is only another loss', () => {
    expect(play(NO_SKUNKS, game(false, 58), game(false, 20, pair))).toMatchObject({ visits: 1, scene: 'lose', stunk: { tries: 1, score: 58 } })
  })

  it('offers to let it be worn home from the second time, but not to somebody who still smells', () => {
    const once: SkunkProgress = { ...NO_SKUNKS, visits: 1, beaten: 5 }
    expect(play(once, game(false, 58)).stunk?.wear).toBe(true)
    expect(play({ ...once, smelly: 2 }, game(false, 58))).toMatchObject({ smelly: 0, stunk: { wear: false } })
  })

  it('the smell lasts as many finished games as it was given', () => {
    let s: SkunkProgress = { ...NO_SKUNKS, visits: 2, smelly: 3 }
    for (const left of [2, 1, 0, 0]) { s = play(s, game(true, 100)); expect(s.smelly).toBe(left) }
  })

  it('reads back what it wrote, and drops a scene or a lock that makes no sense', () => {
    const all = [NO_SKUNKS, play(NO_SKUNKS, game(false, 58)), play(NO_SKUNKS, game(false, 58), game(false, 70, pair)), play(NO_SKUNKS, game(false, 58), game(true, 90, pair))]
    for (const s of all) expect(readSkunks(JSON.parse(JSON.stringify(s)))).toEqual(s)
    for (const bad of [undefined, null, 4, 'x', [], { stunk: { at: 'now' }, scene: 'first' }, { scene: 'lose', smelly: 99, visits: -1, beaten: 'yes' }]) expect(readSkunks(bad)).toEqual(NO_SKUNKS)
    expect(readSkunks({ stunk: { at: 5, score: 58, tries: 0, wear: false }, scene: 'win' })).toMatchObject({ scene: null, visits: 1 })
  })

  it('they play a step easier after each loss to them, and never easier than Jack', () => {
    const slips = [0, 1, 2, 3, 9].map(ease => styleOf(opponentSeat(SKUNKS_ID, ease))!.hasty!)
    expect([...slips].sort((a, b) => a - b)).toEqual(slips)
    expect(slips[0]).toBeGreaterThanOrEqual(OPPONENTS.rachel.style.hasty!)
    expect(slips[4]).toBeLessThanOrEqual(OPPONENTS.jack.style.hasty!)
  })
})

describe('what is said in the shop', () => {
  const texts = (b: Beat[]): string[] => b.flatMap(x => ('ask' in x ? x.ask.flatMap(([r, then]) => [r, ...then.map(t => t[1])]) : [x[1]]))
  const scenes: Record<string, Beat[]> = { first: first(58), again: again(44, true), smelly: again(44, false), WIN, WIN_AGAIN, LOSE_SKUNKED, ...Object.fromEntries(LOSE.map((l, i) => [`lose${i}`, l])) }

  it('is short enough for a bubble, plain, and ends with one of the two of them', () => {
    for (const [k, b] of Object.entries(scenes)) {
      for (const t of texts(b)) {
        expect(t.length, t).toBeLessThanOrEqual(60)
        expect(t, t).toMatch(/^[A-Z][A-Za-z ,.'?!-]*[.!?]$/)
        expect(t, t).not.toMatch(/bean/i)
      }
      const last = b[b.length - 1]
      expect('ask' in last ? 'you' : last[0], k).not.toBe('you')
    }
  })

  it('says the real score in words, whatever it was', () => {
    expect(texts(first(58))).toContain('Three more and we\'d have stayed at home.')
    expect(texts(first(60))).toContain('One more and we\'d have stayed at home.')
    expect(texts(first(0))).toContain('Nought.')
    expect(texts(again(44, true))).toContain('Forty-four this time.')
  })

  it('says something else after each loss, until they have all been heard', () => {
    const heard = LOSE.map((_, i) => lose(i + 1, false))
    expect(new Set(heard).size).toBe(LOSE.length)
    expect(lose(LOSE.length + 1, false)).toBe(heard[0])
    expect(lose(2, true)).toBe(LOSE_SKUNKED)
  })

  it('every scene leaves the player clean after a win and pegged after anything else', () => {
    const cues = (b: Beat[]) => b.flatMap(x => ('ask' in x ? [] : x.slice(2))).map(c => (Array.isArray(c) ? c[0] : c))
    for (const b of [WIN, WIN_AGAIN]) expect(cues(b)).toEqual(expect.arrayContaining(['given', 'off', '-sick', '-reek', 'clean']))
    for (const b of [first(58), again(44, true), again(44, false)]) expect(cues(b)).toEqual(expect.arrayContaining(['in-cam', 'in-bert', 'in-me', 'reek', 'sick', 'pegged', 'has-key', 'has-slate']))
  })
})
