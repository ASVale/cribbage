// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { FAMILY_IDS, opponentSeat, type OpponentId } from '../ai/family'
import type { GameRecord } from '../engine/types'
import { BADGES, CARD_BACK_CHOICES, CUT_CHOICES, PEG_CHOICES, SHUFFLE_CHOICES, evaluateBadges, isUnlocked, unlockedBy } from './badges'
import { CUT_STYLES, DEFAULT_SETTINGS, readSettings, SHUFFLE_STYLES } from './persist'
import { NOW, deal, game, hp, human } from './fixtures'
import { addRecord, bossUnlocked, deleteRecord, exportBackup, getData, importBackup, reloadStore, syncBadges } from './store'

const me = human('me', 'Me')
const ann = human('o1', 'Ann')
const none = { beaten: {}, boss: null }
let n = 0
const plain = (o: Partial<Parameters<typeof game>[0]> = {}): GameRecord => game({
  id: `g${n++}`, mode: 'local', endedAt: NOW + n * 60_000, seats: [me, ann], mySeat: 0, scores: [121, 95], winner: 0,
  history: [deal(2, { dealer: 1, hands: [hp(8, 8), hp(6, 6)], crib: hp(4, 4), pegged: [3, 3] })], ...o,
})
const earned = (records: GameRecord[]) => Object.keys(evaluateBadges(records, {}, none).earned).sort()
/** A win against these computer opponents. */
const beat = (...ids: OpponentId[]) => plain(ids.length === 2
  ? { mode: 'bot', seats: [me, ...ids.map(opponentSeat)], scores: [121, 90, 80], history: [deal(3, { dealer: 1, hands: [hp(8, 8), hp(6, 6), hp(5, 5)], crib: hp(4, 4), pegged: [3, 3, 2] })] }
  : { mode: 'bot', seats: [me, ...ids.map(opponentSeat)] })

beforeEach(() => {
  localStorage.clear()
  reloadStore()
})

describe('shuffles and cuts', () => {
  it('every style can be picked, the first of each is free and the rest are won', () => {
    expect(SHUFFLE_CHOICES.map(c => c.id).sort()).toEqual([...SHUFFLE_STYLES].sort())
    expect(CUT_CHOICES.map(c => c.id).sort()).toEqual([...CUT_STYLES].sort())
    for (const list of [SHUFFLE_CHOICES, CUT_CHOICES]) {
      expect(list[0].needs).toBeUndefined()
      for (const c of list.slice(1)) expect(isUnlocked(c, {}), c.id).toBe(false)
    }
    expect(DEFAULT_SETTINGS.shuffleStyle).toBe(SHUFFLE_CHOICES[0].id)
    expect(DEFAULT_SETTINGS.cutStyle).toBe(CUT_CHOICES[0].id)
  })
  it('a badge says what it opens', () => {
    expect(unlockedBy('skunked')).toBe('the wash shuffle')
    expect(unlockedBy('three')).toBe('the three piles cut')
    expect(unlockedBy('first-win')).toBe('the beans card back, the bean peg and the overhand shuffle')
    expect(unlockedBy('family')).toBe('the crown peg and the swing cut')
    expect(unlockedBy('hand-29')).toBeNull()
  })
  it('settings saved before there were styles get the plain ones, and a style that does not exist is refused', () => {
    const old = { ...DEFAULT_SETTINGS } as Record<string, unknown>
    delete old.shuffleStyle
    delete old.cutStyle
    expect(readSettings(old)).toEqual(DEFAULT_SETTINGS)
    expect(readSettings({ ...DEFAULT_SETTINGS, shuffleStyle: 'wash', cutStyle: 'swing' })).toMatchObject({ shuffleStyle: 'wash', cutStyle: 'swing' })
    expect(() => readSettings({ ...DEFAULT_SETTINGS, cutStyle: 'slap' })).toThrow()
  })
})

describe('badges', () => {
  it('have unique ids, and every look that is won names a real badge', () => {
    expect(new Set(BADGES.map(b => b.id)).size).toBe(BADGES.length)
    for (const u of [...CARD_BACK_CHOICES, ...PEG_CHOICES, ...SHUFFLE_CHOICES, ...CUT_CHOICES]) if (u.needs) expect(BADGES.some(b => b.id === u.needs), u.id).toBe(true)
    expect(isUnlocked(CARD_BACK_CHOICES[0], {})).toBe(true)
    expect(isUnlocked({ needs: 'first-win' }, {})).toBe(false)
    expect(isUnlocked({ needs: 'first-win' }, { 'first-win': 1 })).toBe(true)
  })

  it('come from winning, from streaks and from skunks', () => {
    expect(earned([plain({ winner: 1, scores: [100, 121] })])).toEqual([])
    expect(earned([plain()])).toEqual(['first-win'])
    expect(earned([plain(), plain(), plain()])).toEqual(['first-win', 'streak-3'])
    expect(earned([plain(), plain(), plain({ winner: 1, scores: [100, 121] }), plain()])).toEqual(['first-win'])
    expect(earned([plain({ scores: [121, 80], skunks: [0, 1] })])).toEqual(['first-win', 'skunk'])
    expect(earned([plain({ scores: [121, 50], skunks: [0, 2] })])).toEqual(['double-skunk', 'first-win', 'skunk'])
    expect(earned([plain({ winner: 1, scores: [80, 121], skunks: [1, 0] })])).toEqual(['skunked'])
    expect(earned([plain({ scores: [121, 119] })])).toEqual(['first-win', 'whisker'])
  })

  it('come from the hands held, win or lose, and say when', () => {
    const lost = (hand: number, crib = 4) => plain({
      winner: 1, scores: [100, 121],
      history: [deal(2, { dealer: 0, hands: [hp(hand, hand), hp(6, 6)], crib: hp(crib, crib), pegged: [3, 3] })],
    })
    expect(earned([lost(20)])).toEqual(['hand-20'])
    expect(earned([lost(24)])).toEqual(['hand-20', 'hand-24'])
    expect(earned([lost(29)])).toEqual(['hand-20', 'hand-24', 'hand-29'])
    expect(earned([lost(0)])).toEqual(['nineteen'])
    expect(earned([lost(8, 12)])).toEqual(['crib-12'])
    const first = lost(20), second = lost(20)
    expect(evaluateBadges([second, first], {}, none).earned['hand-20']).toBe(first.endedAt)
  })

  it('know a comeback from the scores after each deal, and leave daily play-outs out', () => {
    const d = (after: number[]) => ({ ...deal(2, { dealer: 1, hands: [hp(8, 8), hp(6, 6)], crib: hp(4, 4), pegged: [3, 3] }), scoresAfter: after })
    expect(earned([plain({ history: [d([20, 50]), d([121, 100])] })])).toEqual(['comeback', 'first-win'])
    expect(earned([plain({ history: [d([20, 49]), d([121, 100])] })])).toEqual(['first-win'])
    expect(earned([plain({ mode: 'daily' })])).toEqual([])
  })

  it('count how far along the counting badges are', () => {
    const p = evaluateBadges([plain(), plain()], {}, { beaten: { alex: 1, jack: 2 }, boss: null }).progress
    expect(p['wins-10']).toEqual([2, 10])
    expect(p['streak-3']).toEqual([2, 3])
    // Alex is not on the ladder, so a win over him is not a step.
    expect(p.family).toEqual([1, 6])
  })
})

describe('play the family, saved on the phone', () => {
  it('remembers who has been beaten, and only a win counts', () => {
    addRecord(beat('rachel'))
    addRecord({ ...beat('jack'), winner: 1, scores: [100, 121] })
    expect(Object.keys(getData().family.beaten)).toEqual(['rachel'])
    reloadStore()
    expect(Object.keys(getData().family.beaten)).toEqual(['rachel'])
    expect(getData().badges['first-win']).toBeDefined()
  })

  it('counts both opponents of a three-player win, and keeps the first time', () => {
    const first = beat('adam', 'simon')
    addRecord(first)
    addRecord(beat('adam'))
    expect(getData().family.beaten).toEqual({ adam: first.endedAt, simon: first.endedAt })
  })

  it('brings out the last opponent only when all seven are beaten, and keeps the win over him', () => {
    addRecord(beat('themuggins'))
    expect(getData().family.boss).toBeNull()
    for (const id of FAMILY_IDS.slice(0, 6)) addRecord(beat(id))
    expect(bossUnlocked(getData().family)).toBe(false)
    addRecord(beat(FAMILY_IDS[6]))
    expect(bossUnlocked(getData().family)).toBe(true)
    expect(getData().badges.family).toBeDefined()
    expect(getData().badges['beat-muggins']).toBeUndefined()
    const last = beat('themuggins')
    addRecord(last)
    expect(getData().family.boss).toBe(last.endedAt)
    expect(getData().badges['beat-muggins']).toBe(last.endedAt)
    reloadStore()
    expect(getData().family.boss).toBe(last.endedAt)
    expect(isUnlocked(CARD_BACK_CHOICES.find(c => c.id === 'mask')!, getData().badges)).toBe(true)
  })

  it('keeps progress and badges when the games are deleted, and through a backup', () => {
    const r = beat('helena')
    addRecord(r)
    deleteRecord(r.id)
    expect(getData().records).toEqual([])
    expect(getData().family.beaten.helena).toBe(r.endedAt)
    expect(getData().badges['first-win']).toBe(r.endedAt)
    const backup = exportBackup()
    localStorage.clear()
    reloadStore()
    expect(getData().family.beaten).toEqual({})
    expect(importBackup(backup)).toEqual({ ok: true })
    expect(getData().family.beaten.helena).toBe(r.endedAt)
    expect(getData().badges['first-win']).toBe(r.endedAt)
  })

  it('ignores progress it does not understand, and gives badges for games from before badges', () => {
    const old = plain()
    localStorage.setItem('cribbage.data.v1', JSON.stringify({
      v: 1, profile: null, friends: [], daily: {}, records: [old],
      family: { beaten: { rachel: 5, nobody: 5, jack: 'yes' }, boss: 'soon' }, badges: { 'first-win': 7, 'BAD ID': 1, x: -4 },
    }))
    reloadStore()
    expect(getData().family).toEqual({ beaten: { rachel: 5 }, boss: null })
    expect(getData().badges).toEqual({ 'first-win': 7 })
    localStorage.setItem('cribbage.data.v1', JSON.stringify({ v: 1, profile: null, friends: [], daily: {}, records: [old] }))
    reloadStore()
    expect(getData().badges).toEqual({})
    syncBadges()
    expect(getData().badges).toEqual({ 'first-win': old.endedAt })
  })
})
