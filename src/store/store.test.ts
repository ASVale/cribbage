// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setClock } from './season'
import type { GameRecord, PlayerProfile } from '../engine/types'
import { NOW, R1, R2, R3, R5, deal, game, hp, human, bot } from './fixtures'

vi.mock('../ai/discard', () => ({
  throwLoss: (d: { thrown: number[][] }, seat: number) => d.thrown[seat][0] / 10,
}))

import {
  FULL_RECORDS, addFriend, addRecord, exportBackup, friendCode, friendFromUrl, friendUrl, getData, importBackup, isStored,
  newId, nameError, parseFriendCode, reloadStore, removeFriend, saveDaily, saveProfile, subscribe, updatePeer, updateSettings,
} from './store'
import { computeStats } from './stats'

const KEY = 'cribbage.data.v1'
const all = { mode: 'all', players: 'all', days: 'all' } as const

beforeEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  reloadStore()
})

/** A realistic 2-player game: 14 deals with every field filled in. */
function bigGame(i: number, photo?: string): GameRecord {
  const seats = [human('me', 'Me', photo ?? 'preset:fox'), bot('b' + (i % 5), 'Robin')]
  const history = Array.from({ length: 14 }, (_, k) => deal(2, {
    dealer: k % 2, hands: [hp(8 + (k % 5), 6 + (k % 5)), hp(4, 4)], crib: hp(7, 7), pegged: [3 + (k % 4), 5],
    thrown: [(k * 3) % 40, (k * 3) % 40 + 1], heels: k % 7 === 0, muggins: [0, k % 3],
  }))
  return game({ id: 'g' + i, endedAt: NOW - (2000 - i) * 60_000, seats, mySeat: 0, scores: [121, 100 - (i % 30)], winner: i % 4 === 0 ? 1 : 0, history })
}

describe('profile and settings', () => {
  it('starts with the default settings and no profile', () => {
    const d = getData()
    expect(d.profile).toBeNull()
    expect(d.settings).toEqual({
      sound: true, haptics: true, speed: 'normal', fourColour: false, familyDeck: true, shuffle: true, shuffleStyle: 'riffle', cutStyle: 'straight', board: 'walnut', cardBack: 'green', peg: 'classic', turn: null, festive: true, hat: false, boater: false, cribName: 'crib',
      lastConfig: { players: 2, target: 121, scoring: 'warn' },
    })
  })

  it('an old save without a crib name loads as crib, and the box round-trips', () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, settings: { sound: false } }))
    reloadStore()
    expect(getData().settings.cribName).toBe('crib')
    updateSettings({ cribName: 'box' })
    reloadStore()
    expect(getData().settings.cribName).toBe('box')
  })

  it('creates the id once, keeps it when the profile changes, and asks to keep storage once', () => {
    const persist = vi.fn(() => Promise.resolve(true))
    vi.stubGlobal('navigator', { storage: { persist } })
    const a = saveProfile({ name: '  Sam  ', avatar: 'preset:owl' })
    expect(a.name).toBe('Sam')
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/)
    const b = saveProfile({ name: 'Samuel', avatar: 'preset:fox' })
    expect(b.id).toBe(a.id)
    expect(persist).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('checks names and avatars', () => {
    expect(nameError('A')).not.toBeNull()
    expect(nameError('x'.repeat(17))).not.toBeNull()
    expect(nameError('bad\u0007name')).not.toBeNull()
    expect(nameError('  ok  ')).toBeNull()
    expect(nameError('Zoe')).toBeNull()
    expect(() => saveProfile({ name: 'A', avatar: 'preset:fox' })).toThrow()
    expect(() => saveProfile({ name: 'Sam', avatar: 'javascript:alert(1)' })).toThrow()
    expect(() => saveProfile({ name: 'Sam', avatar: 'data:image/svg+xml;base64,AAAA' })).toThrow()
    expect(() => saveProfile({ name: 'Sam', avatar: 'data:image/png;base64,iVBORw0KGgo=' })).not.toThrow()
  })

  it('id fallback works without randomUUID', () => {
    vi.stubGlobal('crypto', {})
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    vi.unstubAllGlobals()
  })

  it('updates settings, keeps the same object when nothing changes, ignores bad values', () => {
    const before = getData()
    updateSettings({ sound: true })
    expect(getData()).toBe(before)
    updateSettings({ board: 'slate', fourColour: true })
    expect(getData().settings.board).toBe('slate')
    expect(getData().settings.fourColour).toBe(true)
    updateSettings({ board: 'neon' as never })
    expect(getData().settings.board).toBe('slate')
    updateSettings({ lastConfig: { players: 3, target: 61, scoring: 'muggins' } })
    reloadStore()
    expect(getData().settings.lastConfig).toEqual({ players: 3, target: 61, scoring: 'muggins' })
  })
})

describe('subscription', () => {
  it('gives stable references and notifies on change only', () => {
    const fn = vi.fn()
    const off = subscribe(fn)
    const a = getData()
    expect(getData()).toBe(a)
    updateSettings({ sound: false })
    expect(fn).toHaveBeenCalledTimes(1)
    expect(getData()).not.toBe(a)
    expect(a.settings.sound).toBe(true) // the old snapshot is untouched
    off()
    updateSettings({ sound: true })
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('friends', () => {
  const ann: PlayerProfile = { id: 'o1', name: 'Ann', avatar: 'preset:owl' }
  it('adds, refreshes and removes', () => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addFriend(ann)
    expect(getData().friends).toHaveLength(1)
    addFriend({ ...ann, name: 'Annie' })
    expect(getData().friends).toHaveLength(1)
    expect(getData().friends[0].name).toBe('Annie')
    addFriend({ id: getData().profile!.id, name: 'Me', avatar: 'preset:fox' })
    expect(getData().friends).toHaveLength(1) // not yourself
    removeFriend('o1')
    expect(getData().friends).toHaveLength(0)
  })
  it('updatePeer only refreshes friends and merges daily picks', () => {
    updatePeer(ann, { '2026-12-16': [1, 2] })
    expect(getData().friends).toHaveLength(0)
    addFriend(ann)
    updatePeer(ann, { '2026-12-16': [1, 2] })
    expect(getData().friends[0].daily).toEqual({ '2026-12-16': [1, 2] })
    const before = getData()
    updatePeer(ann, { '2026-12-16': [1, 2] })
    expect(getData()).toBe(before)
    updatePeer(ann, { 'not a date': [1, 2] } as never)
    expect(getData()).toBe(before)
  })
  it('cleans names from other devices', () => {
    addFriend({ id: 'z', name: '  Ev\u0000il‮  ', avatar: 'preset:fox' })
    expect(getData().friends[0].name).toBe('Evil')
    addFriend({ id: 'y', name: 'Bo', avatar: 'http://evil/x.png' })
    expect(getData().friends[1].avatar).toMatch(/^preset:/)
  })
})

describe('records and daily', () => {
  it('ignores duplicate ids and invalid records', () => {
    addRecord(R1)
    addRecord(R1)
    expect(getData().records).toHaveLength(1)
    addRecord({ ...R2, mySeat: 5 })
    addRecord({ ...R2, scores: ['x'] } as never)
    expect(getData().records).toHaveLength(1)
  })
  it('keeps records in time order', () => {
    addRecord(R3)
    addRecord(R5)
    addRecord(R2)
    expect(getData().records.map(r => r.id)).toEqual(['r5', 'r2', 'r3'])
  })
  it('saves the first daily result and later only adds the play-out', () => {
    const base = { date: '2026-12-16', thrown: [3, 4] as [number, number], rank: 2, loss: 0.4, playedOut: null, playedOn: '2026-12-16' }
    saveDaily(base)
    saveDaily({ ...base, rank: 1, loss: 0 })
    expect(getData().daily['2026-12-16'].rank).toBe(2)
    saveDaily({ ...base, playedOut: 'won' })
    expect(getData().daily['2026-12-16']).toEqual({ ...base, playedOut: 'won' })
    saveDaily({ ...base, date: 'nonsense' })
    expect(Object.keys(getData().daily)).toHaveLength(1)
  })
})

describe('Christmas', () => {
  const santa = { id: 'bot-family-santa', name: 'Father Christmas', avatar: 'preset:santa', kind: 'bot' as const, botLevel: 'hard' as const }
  const boxingDay = new Date(2026, 11, 26, 15).getTime()
  afterEach(() => setClock(new Date(2026, 6, 1, 12)))

  it('beating Father Christmas is kept, gives a badge, and puts his hat on', () => {
    saveProfile({ name: 'Me', avatar: 'preset:fox' })
    const me = getData().profile!
    addRecord(game({ id: 'lost', endedAt: NOW, seats: [human(me.id, 'Me'), santa], mySeat: 0, scores: [90, 121], winner: 1, history: [] }))
    expect(getData().family.beaten.santa).toBeUndefined()
    expect(getData().settings.hat).toBe(false)
    addRecord(game({ id: 'won', endedAt: NOW + 1, seats: [human(me.id, 'Me'), santa], mySeat: 0, scores: [121, 90], winner: 0, history: [] }))
    expect(getData().family.beaten.santa).toBe(NOW + 1)
    expect(getData().family.boss).toBeNull()
    expect(getData().settings.hat).toBe(true)
    expect(getData().badges['beat-santa']).toBe(NOW + 1)
    // Taking the hat off is the owner's choice, and a second win does not put it back.
    updateSettings({ hat: false })
    addRecord(game({ id: 'again', endedAt: NOW + 2, seats: [human(me.id, 'Me'), santa], mySeat: 0, scores: [121, 90], winner: 0, history: [] }))
    expect(getData().settings.hat).toBe(false)
    reloadStore()
    expect(getData().family.beaten.santa).toBe(NOW + 1)
  })

  it('a game on one of the twelve days marks that day done, and it lasts through a reload and a backup', () => {
    setClock(new Date(2026, 11, 26, 16))
    addRecord(game({ id: 'x', endedAt: boxingDay, seats: [human('me', 'Me'), bot('b', 'Robin')], mySeat: 0, scores: [121, 90], winner: 0, history: [] }))
    expect(getData().twelve).toEqual({ '2026-1': boxingDay })
    expect(getData().badges.christmas).toBe(boxingDay)
    reloadStore()
    expect(getData().twelve).toEqual({ '2026-1': boxingDay })
    const text = exportBackup()
    localStorage.clear()
    reloadStore()
    expect(importBackup(text).ok).toBe(true)
    expect(getData().twelve).toEqual({ '2026-1': boxingDay })
  })

  it('in summer a game marks nothing', () => {
    addRecord(game({ id: 'x', endedAt: NOW, seats: [human('me', 'Me'), bot('b', 'Robin')], mySeat: 0, scores: [121, 90], winner: 0, history: [] }))
    expect(getData().twelve).toEqual({})
    expect(getData().badges.christmas).toBeUndefined()
  })
})

describe('storage trouble', () => {
  it('survives a round trip through storage', () => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addFriend({ id: 'o1', name: 'Ann', avatar: 'preset:owl' })
    addRecord(R1)
    saveDaily({ date: '2026-12-16', thrown: [3, 4], rank: 2, loss: 0.4, playedOut: null })
    updateSettings({ speed: 'fast' })
    const before = getData()
    reloadStore()
    expect(getData()).not.toBe(before)
    expect(getData()).toEqual(before)
  })

  it('keeps corrupt text under a second key and starts clean', () => {
    localStorage.setItem(KEY, '{"v":1,"profile":')
    reloadStore()
    expect(getData().profile).toBeNull() // reload leaves unreadable text alone
    expect(localStorage.getItem(KEY)).toBe('{"v":1,"profile":')
  })

  it('first load of corrupt storage copies it aside', async () => {
    localStorage.setItem(KEY, 'not json at all')
    vi.resetModules()
    const fresh = await import('./store')
    expect(fresh.getData().records).toEqual([])
    expect(localStorage.getItem(KEY + '.corrupt')).toBe('not json at all')
    fresh.updateSettings({ sound: false })
    expect(localStorage.getItem(KEY + '.corrupt')).toBe('not json at all')
    expect(JSON.parse(localStorage.getItem(KEY)!).settings.sound).toBe(false)
  })

  it('valid json of the wrong shape counts as corrupt too', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 2, records: [{ id: 'x' }] }))
    vi.resetModules()
    const fresh = await import('./store')
    expect(fresh.getData().records).toEqual([])
    expect(localStorage.getItem(KEY + '.corrupt')).toContain('"id":"x"')
  })

  it('skips one bad record, friend or daily entry on load and keeps the rest', async () => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addFriend({ id: 'o1', name: 'Ann', avatar: 'preset:owl' })
    addFriend({ id: 'o2', name: 'Bob', avatar: 'preset:owl' })
    addRecord(R1)
    addRecord(R2)
    saveDaily({ date: '2026-12-15', thrown: [3, 4], rank: 2, loss: 0.4, playedOut: null })
    saveDaily({ date: '2026-12-16', thrown: [3, 4], rank: 2, loss: 0.4, playedOut: null })
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    saved.records[0].winner = 'nobody'
    saved.friends[0].addedAt = -5
    saved.daily['2026-12-15'].rank = 99
    localStorage.setItem(KEY, JSON.stringify(saved))
    vi.resetModules()
    const fresh = await import('./store')
    const d = fresh.getData()
    expect(d.profile?.name).toBe('Sam')
    expect(d.records.map(r => r.id)).toEqual([saved.records[1].id])
    expect(d.friends.map(f => f.id)).toEqual(['o2'])
    expect(Object.keys(d.daily)).toEqual(['2026-12-16'])
    expect(localStorage.getItem(KEY + '.corrupt')).toBeNull()
    // A backup file stays strict.
    expect(fresh.importBackup(JSON.stringify({ format: 'cribbage-backup', version: 1, data: saved })).ok).toBe(false)
  })

  it('brings back what can be read from data kept aside', async () => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addRecord(R1)
    const old = JSON.parse(localStorage.getItem(KEY)!)
    old.settings = 'broken'
    old.records.push({ id: 'bad' })
    localStorage.setItem(KEY, JSON.stringify(old))
    vi.resetModules()
    const fresh = await import('./store')
    expect(fresh.getData().records).toEqual([])
    expect(fresh.corruptText()).not.toBeNull()
    fresh.saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    const r = fresh.recoverCorrupt()
    expect(r).toEqual({ ok: true, added: 1 })
    expect(fresh.getData().records.map(x => x.id)).toEqual([R1.id])
    expect(fresh.corruptText()).toBeNull()
    expect(fresh.recoverCorrupt()).toEqual({ ok: false })
  })

  it('cannot bring back text that is not json', async () => {
    localStorage.setItem(KEY, '{"v":1,"profile":')
    vi.resetModules()
    const fresh = await import('./store')
    expect(fresh.recoverCorrupt()).toEqual({ ok: false })
    expect(fresh.corruptText()).toBe('{"v":1,"profile":')
    fresh.dropCorrupt()
    expect(fresh.corruptText()).toBeNull()
  })

  it('says data is not stored when storage is blocked from the start', async () => {
    vi.resetModules()
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
    const fresh = await import('./store')
    fresh.getData()
    expect(fresh.isStored()).toBe(false)
    blocked.mockRestore()
  })

  it('keeps working in memory when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    addRecord(R1)
    updateSettings({ sound: false })
    expect(getData().records).toHaveLength(1)
    expect(getData().settings.sound).toBe(false)
    expect(isStored()).toBe(false)
  })

  it('keeps working when storage is blocked', async () => {
    vi.resetModules()
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
    const fresh = await import('./store')
    expect(fresh.getData().records).toEqual([])
    fresh.addRecord(R1)
    fresh.saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    expect(fresh.getData().records).toHaveLength(1)
    blocked.mockRestore()
  })

  it('picks up changes made in another tab', () => {
    const fn = vi.fn()
    subscribe(fn)
    const other = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? JSON.parse(exportBackup()).data
    other.settings.board = 'maple'
    localStorage.setItem(KEY, JSON.stringify(other))
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
    expect(getData().settings.board).toBe('maple')
    expect(fn).toHaveBeenCalled()
  })
})

describe('backup', () => {
  it('round trips everything', () => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addFriend({ id: 'o1', name: 'Ann', avatar: 'preset:owl' })
    updatePeer({ id: 'o1', name: 'Ann', avatar: 'preset:owl' }, { '2026-12-16': [1, 2] })
    for (const r of [R1, R2, R3, R5]) addRecord(r)
    saveDaily({ date: '2026-12-16', thrown: [3, 4], rank: 2, loss: 0.4, playedOut: 'lost' })
    updateSettings({ board: 'maple', turn: { url: 'turn:x.example', username: 'u', credential: 'c' } })
    const snapshot = getData()
    const text = exportBackup()
    expect(JSON.parse(text).format).toBe('cribbage-backup')

    localStorage.clear()
    reloadStore()
    expect(getData().profile).toBeNull()
    expect(importBackup(text)).toEqual({ ok: true })
    expect(getData()).toEqual(snapshot)
    reloadStore()
    expect(getData()).toEqual(snapshot) // and it was saved
  })

  it('stores a photo once however many records use it', () => {
    const photo = 'data:image/jpeg;base64,' + 'QUJD'.repeat(2000)
    saveProfile({ name: 'Sam', avatar: photo })
    for (let i = 0; i < 10; i++) addRecord(bigGame(i, photo))
    const text = localStorage.getItem(KEY)!
    expect(text.split(photo).length - 1).toBe(2) // once in the profile, once in the table
    reloadStore()
    expect(getData().records[3].seats[0].avatar).toBe(photo)
  })

  const hostile: [string, (d: any) => void][] = [
    ['unknown avatar scheme', d => { d.data.profile = { id: 'x', name: 'Sam', avatar: 'https://evil.example/a.png' } }],
    ['svg avatar', d => { d.data.profile = { id: 'x', name: 'Sam', avatar: 'data:image/svg+xml;base64,PHN2Zz4=' } }],
    ['script avatar', d => { d.data.profile = { id: 'x', name: 'Sam', avatar: 'data:text/html;base64,PHNjcmlwdD4=' } }],
    ['huge avatar', d => { d.data.profile = { id: 'x', name: 'Sam', avatar: 'data:image/png;base64,' + 'A'.repeat(300_000) } }],
    ['control characters in the name', d => { d.data.profile = { id: 'x', name: 'Sa\u0000m', avatar: 'preset:fox' } }],
    ['name too long', d => { d.data.profile = { id: 'x', name: 'x'.repeat(40), avatar: 'preset:fox' } }],
    ['wrong settings type', d => { d.data.settings.sound = 'yes' }],
    ['unknown board', d => { d.data.settings.board = 'neon' }],
    ['records not an array', d => { d.data.records = {} }],
    ['too many records', d => { d.data.records = new Array(6000).fill(0) }],
    ['bad record', d => { d.data.records[0].scores = [999, 1] }],
    ['winner out of range', d => { d.data.records[0].winner = 7 }],
    ['card out of range', d => { d.data.records[0].history[0].dealt[0][0] = 99 }],
    ['taken above available', d => { d.data.records[0].history[0].hands[0] = { available: 4, taken: 9 } }],
    ['negative score', d => { d.data.records[0].scores[0] = -5 }],
    ['non-integer', d => { d.data.records[0].scores[0] = 1.5 }],
    ['avatar reference to nothing', d => { d.data.records[0].seats[0].avatar = '@missing' }],
    ['photo table with a script', d => { d.data.avatars = { abc: 'javascript:alert(1)' } }],
    ['daily key not a date', d => { d.data.daily = { evil: { date: 'evil', thrown: [0, 1], rank: 1, loss: 0, playedOut: null } } }],
    ['daily rank out of range', d => { d.data.daily = { '2026-12-16': { date: '2026-12-16', thrown: [0, 1], rank: 99, loss: 0, playedOut: null } } }],
    ['proto key', d => { d.data.daily = JSON.parse('{"__proto__":{"date":"__proto__"}}') }],
    ['friend id repeated', d => { const f = { id: 'o1', name: 'Ann', avatar: 'preset:fox', addedAt: 1, daily: {} }; d.data.friends = [f, f] }],
    ['friend picks not cards', d => { d.data.friends = [{ id: 'o1', name: 'Ann', avatar: 'preset:fox', addedAt: 1, daily: { '2026-12-16': [70, 1] } }] }],
    ['wrong format marker', d => { d.format = 'something-else' }],
    ['wrong version', d => { d.version = 2 }],
  ]

  it.each(hostile)('rejects %s and changes nothing', (_name, tamper) => {
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    addRecord(R1)
    const before = getData()
    const stored = localStorage.getItem(KEY)
    const file = JSON.parse(exportBackup())
    tamper(file)
    const result = importBackup(JSON.stringify(file))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0)
    expect(getData()).toBe(before)
    expect(localStorage.getItem(KEY)).toBe(stored)
  })

  it('rejects text that is not a backup', () => {
    const before = getData()
    for (const text of ['', 'nope', '[]', '{}', 'null', '{"format":"cribbage-backup"}', '"x"', 'x'.repeat(31_000_000)]) {
      expect(importBackup(text).ok, text.slice(0, 20)).toBe(false)
    }
    expect(getData()).toBe(before)
  })

  it('does not replace data when storage cannot hold the import', () => {
    addRecord(R1)
    const text = exportBackup()
    addRecord(R2)
    const before = getData()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    expect(importBackup(text).ok).toBe(false)
    expect(getData()).toBe(before)
  })

  it('drops duplicate record ids and sanitises names from the file', () => {
    addRecord(R1)
    const file = JSON.parse(exportBackup())
    file.data.records.push(file.data.records[0])
    file.data.records[0].seats[1].name = '  Ann‮  '
    expect(importBackup(JSON.stringify(file)).ok).toBe(true)
    expect(getData().records).toHaveLength(1)
    expect(getData().records[0].seats[1].name).toBe('Ann')
  })
})

describe('friend codes', () => {
  const sam: PlayerProfile = { id: '6f1c2b1e-9a3d-4c55-8d0e-7a1b2c3d4e5f', name: 'Sam O’Neil', avatar: 'preset:fox' }

  it('round trips and leaves the photo out', () => {
    const code = friendCode({ ...sam, avatar: 'data:image/png;base64,iVBORw0KGgo=' })
    const back = parseFriendCode(code)
    expect(back).toMatchObject({ id: sam.id, name: sam.name })
    expect(back!.avatar).toMatch(/^preset:/)
    expect(code.length).toBeLessThan(80)
    expect(code).toMatch(/^[0-9A-Z-]+$/)
  })

  it('is forgiving about case, spaces and look-alike letters', () => {
    const code = friendCode(sam)
    expect(parseFriendCode(code.toLowerCase())?.id).toBe(sam.id)
    expect(parseFriendCode(' ' + code.replace(/-/g, ' ') + ' ')?.id).toBe(sam.id)
    expect(parseFriendCode(code.replace(/0/g, 'O').replace(/1/g, 'l'))?.id).toBe(sam.id)
  })

  it('catches every single wrong character and every swapped pair', () => {
    const code = friendCode(sam).replace(/-/g, '')
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
    let tried = 0
    for (let i = 0; i < code.length; i++) {
      for (const ch of alphabet) {
        if (ch === code[i]) continue
        tried++
        expect(parseFriendCode(code.slice(0, i) + ch + code.slice(i + 1)), `${i}:${ch}`).toBeNull()
      }
      if (i + 1 < code.length && code[i] !== code[i + 1]) {
        const swapped = code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2)
        expect(parseFriendCode(swapped), `swap ${i}`).toBeNull()
      }
    }
    expect(tried).toBeGreaterThan(1000)
  })

  it('catches a dropped or added character', () => {
    const code = friendCode(sam).replace(/-/g, '')
    for (let i = 0; i < code.length; i++) {
      expect(parseFriendCode(code.slice(0, i) + code.slice(i + 1)), `drop ${i}`).toBeNull()
      expect(parseFriendCode(code.slice(0, i) + '7' + code.slice(i)), `add ${i}`).toBeNull()
    }
  })

  it('handles ids that are not uuids and rejects junk', () => {
    expect(parseFriendCode(friendCode({ id: 'legacy-7', name: 'Bo', avatar: 'preset:fox' }))).toMatchObject({ id: 'legacy-7', name: 'Bo' })
    for (const junk of ['', 'hello', '12345', 'U'.repeat(30), '#/add/', 'x'.repeat(5000)]) expect(parseFriendCode(junk)).toBeNull()
  })

  it('builds and reads links', () => {
    const url = friendUrl(sam)
    expect(url).toContain('#/add/')
    expect(friendFromUrl(url)).toMatchObject({ id: sam.id, name: sam.name })
    expect(friendFromUrl('https://x.example/app/?a=1#/add/' + encodeURIComponent(friendCode(sam)))?.id).toBe(sam.id)
    expect(friendFromUrl('https://x.example/#/join/ABCDE')).toBeNull()
    expect(parseFriendCode(url)?.id).toBe(sam.id) // pasting the link works too
  })
})

describe('size and speed', () => {
  it('works out the real size of a record', () => {
    const r = bigGame(1)
    const full = JSON.stringify(r).length
    addRecord(r)
    const stored = localStorage.getItem(KEY)!.length
    // eslint-disable-next-line no-console
    console.log(`full record JSON: ${full} chars; whole store with 1 record: ${stored} chars`)
    expect(full).toBeGreaterThan(1000)
  })

  it('1,000 records fit in storage and compute quickly', () => {
    const photo = 'data:image/jpeg;base64,' + 'QUJD'.repeat(4000) // 16 KB photo
    const records = Array.from({ length: 1000 }, (_, i) => bigGame(i, photo))
    saveProfile({ name: 'Sam', avatar: 'preset:fox' })
    const file = JSON.parse(exportBackup())
    file.data.records = records
    const t0 = performance.now()
    expect(importBackup(JSON.stringify(file)).ok).toBe(true)
    const tImport = performance.now() - t0
    const size = localStorage.getItem(KEY)!.length
    const compactSize = JSON.stringify(getData().records[0]).length
    // eslint-disable-next-line no-console
    console.log(`1000 records: ${size} chars stored (limit about 5,000,000); import ${tImport.toFixed(0)} ms`)
    expect(size).toBeLessThan(2_500_000)
    expect(compactSize).toBeGreaterThan(0)

    reloadStore()
    expect(getData().records).toHaveLength(1000)
    const t1 = performance.now()
    const s = computeStats(getData().records, all, NOW)
    const tStats = performance.now() - t1
    // eslint-disable-next-line no-console
    console.log(`computeStats over 1000 records: ${tStats.toFixed(0)} ms`)
    expect(s.games).toBe(1000)
    expect(tStats).toBeLessThan(1000)
    expect(getData().records.slice(0, 1000 - FULL_RECORDS).every(r => r.history[0].dealt[1].length === 0)).toBe(true)
    expect(getData().records.slice(-FULL_RECORDS).every(r => r.history[0].dealt[1].length === 6)).toBe(true)
  })

  it('adding a record is cheap with a big history', () => {
    const file = JSON.parse(exportBackup())
    file.data.records = Array.from({ length: 1000 }, (_, i) => bigGame(i))
    importBackup(JSON.stringify(file))
    const t = performance.now()
    for (let i = 0; i < 20; i++) addRecord(bigGame(5000 + i))
    expect(performance.now() - t).toBeLessThan(2000)
    expect(getData().records).toHaveLength(1020)
  })

  it('statistics do not change when old records are compacted', () => {
    const records = Array.from({ length: FULL_RECORDS + 60 }, (_, i) => bigGame(i))
    const before = computeStats(records, all, NOW)
    for (const r of records) addRecord(r)
    expect(getData().records[0].history[0].dealt[1]).toEqual([])
    expect(computeStats(getData().records, all, NOW)).toEqual(before)
    reloadStore()
    expect(computeStats(getData().records, all, NOW)).toEqual(before)
  })

  it('drops the oldest compacted games when storage runs out', () => {
    for (let i = 0; i < FULL_RECORDS + 30; i++) addRecord(bigGame(i))
    const ids = getData().records.map(r => r.id)
    const real = Storage.prototype.setItem
    const limit = Math.floor((localStorage.getItem(KEY) ?? '').length * 0.2)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (v.length > limit) throw new DOMException('full', 'QuotaExceededError')
      real.call(this, k, v)
    })
    addRecord(bigGame(9999))
    const after = getData().records.map(r => r.id)
    expect(isStored()).toBe(true)
    expect(after).toContain(bigGame(9999).id)
    expect(after[0]).not.toBe(ids[0]) // the oldest went
    expect(after.length).toBeLessThan(ids.length + 1)
    expect(after.slice(-20)).toEqual([...ids, bigGame(9999).id].slice(-20)) // newest kept
    expect((localStorage.getItem(KEY) ?? '').length).toBeLessThanOrEqual(limit)
  })

  it('does not drop games when storage refuses everything', () => {
    for (let i = 0; i < 20; i++) addRecord(bigGame(i))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    addRecord(bigGame(99))
    expect(getData().records).toHaveLength(21)
    expect(isStored()).toBe(false)
  })

  it('shrinks when storage is nearly full rather than losing a game', () => {
    let calls = 0
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (v.length > 400_000) { calls++; throw new DOMException('full', 'QuotaExceededError') }
      real.call(this, k, v)
    })
    const file = JSON.parse(exportBackup())
    file.data.records = Array.from({ length: 100 }, (_, i) => bigGame(i))
    const result = importBackup(JSON.stringify(file))
    expect(calls).toBeGreaterThan(0)
    expect(result.ok).toBe(true)
    expect(getData().records).toHaveLength(100)
    expect(isStored()).toBe(true)
  })
})
