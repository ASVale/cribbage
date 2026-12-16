// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../../engine/game'
import type { GameRecord, SeatInfo } from '../../engine/types'
import { memoryLock } from '../../net/lock'
import { memoryNet } from '../../net/memory'
import { readSaved, type Saved } from '../../net/saved'
import { createLocalSession, hostSession, joinSession, memoryKV, resumeSaved } from '../../net/session'
import { autoplay, CONFIG2, finished, lobbyOf, phone, tick, until } from '../../net/testkit'
import type { LobbyState, SessionSnapshot } from '../../net/types'
import { riskOfSaved, riskOfSession, routeOfSaved, routeOfSession, sameRoom, startRisk } from './startRisk'
import { dueForCheck, safeToReload, CHECK_EVERY_MS } from './updatePolicy'

// active.ts reaches the store through deps.ts, which also pulls in the game screen; only the store is needed here.
vi.mock('./deps', async () => {
  const store = await import('../../store/store')
  return { addRecord: store.addRecord, getData: store.getData, saveDaily: store.saveDaily, updatePeer: store.updatePeer }
})

const me: SeatInfo = { id: 'me', name: 'Me', avatar: 'preset:fox', kind: 'human' }
const ann: SeatInfo = { id: 'ann', name: 'Ann', avatar: 'preset:owl', kind: 'human' }
const bot: SeatInfo = { id: 'b', name: 'Otto', avatar: 'preset:bot-medium', kind: 'bot', botLevel: 'medium' }
const lobby = (seats: (SeatInfo | null)[]): LobbyState => ({ code: 'KTRBW', config: CONFIG2, seats, ready: seats.map(() => true) })
const host = (o: Partial<Extract<Saved, { kind: 'host' }>>): Saved => ({
  v: 1, kind: 'host', at: Date.now(), code: 'KTRBW', profileId: 'me', lobby: lobby([me, null]), state: null, subs: [], lastActRev: [0, 0], endedAt: null, users: {}, ...o,
})
const guest = (o: Partial<Extract<Saved, { kind: 'guest' }>> = {}): Saved => ({
  v: 1, kind: 'guest', at: Date.now(), code: 'KTRBW', players: ['Ann', 'Me'], scores: [10, 20], host: 'u1', ...o,
})
const snapshot = (o: Partial<SessionSnapshot>): SessionSnapshot => ({
  mode: 'online', isHost: true, code: 'KTRBW', status: 'lobby', error: null, lobby: null, mySeats: [0], views: {}, links: ['ok', 'ok'],
  emotes: [null, null], rematch: [false, false], record: null, notice: null, ...o,
})

describe('warning before a new game replaces the saved one', () => {
  it('warns for an unfinished saved game, not a finished one', () => {
    const playing = createGame(CONFIG2, [me, ann], 1)
    expect(riskOfSaved({ v: 1, kind: 'local', at: Date.now(), mode: 'local', state: playing, mySeats: [0, 1] }))
      .toMatchObject({ stage: 'game', players: ['Me', 'Ann'], endsForOthers: false })
    const over = { ...playing, phase: 'gameOver' as const, winner: 0 }
    expect(riskOfSaved({ v: 1, kind: 'local', at: Date.now(), mode: 'local', state: over, mySeats: [0, 1] })).toBeNull()
    expect(riskOfSaved(host({ state: over, lobby: lobby([me, ann]) }))).toBeNull()
    expect(riskOfSaved(null)).toBeNull()
  })

  it('a host warns that it ends the game for the others; an empty room costs nothing', () => {
    expect(riskOfSaved(host({}))).toBeNull()
    expect(riskOfSaved(host({ lobby: lobby([me, bot]) }))).toBeNull()
    expect(riskOfSaved(host({ lobby: lobby([me, ann]) }))).toMatchObject({ stage: 'lobby', isHost: true, endsForOthers: true, code: 'KTRBW' })
    const g = createGame(CONFIG2, [me, ann], 1)
    expect(riskOfSaved(host({ lobby: lobby([me, ann]), state: g }))).toMatchObject({ stage: 'game', endsForOthers: true })
    expect(riskOfSaved(host({ lobby: lobby([me, bot]), state: createGame(CONFIG2, [me, bot], 1) }))).toMatchObject({ endsForOthers: false })
  })

  it('a guest save warns, but does not claim to end the game for others', () => {
    expect(riskOfSaved(guest())).toMatchObject({ stage: 'game', scores: [10, 20], endsForOthers: false })
    expect(riskOfSaved(guest({ stage: 'lobby' }))).toMatchObject({ stage: 'lobby', scores: [] })
    expect(riskOfSaved(guest({ at: Date.now() - 2 * 86_400_000 }))).toBeNull() // too old to continue
  })

  it('a live session wins over the save, and a finished, failed or still connecting one costs nothing', () => {
    expect(riskOfSession(snapshot({ status: 'finished' }))).toBeNull()
    expect(riskOfSession(snapshot({ status: 'failed', error: 'no-host' }))).toBeNull()
    expect(riskOfSession(snapshot({ status: 'connecting' }))).toBeNull()
    expect(riskOfSession(snapshot({ lobby: lobby([me, null]) }))).toBeNull()
    expect(riskOfSession(snapshot({ lobby: lobby([me, ann]) }))).toMatchObject({ stage: 'lobby', endsForOthers: true })
    expect(riskOfSession(snapshot({ isHost: false, mySeats: [1], lobby: lobby([ann, me]) }))).toMatchObject({ stage: 'lobby', endsForOthers: false })
    expect(startRisk(snapshot({ status: 'connecting' }), guest())).toMatchObject({ stage: 'game' })
  })

  it('a real local game: saved while playing, nothing to lose once finished', async () => {
    vi.useFakeTimers()
    const kv = memoryKV()
    const s = createLocalSession({ mode: 'bot', config: CONFIG2, seats: [me, bot], mySeats: [0], onRecord: () => {}, botPause: () => 10, storage: kv, lock: memoryLock() })
    await tick(20)
    expect(riskOfSession(s.getSnapshot())).toMatchObject({ stage: 'game', players: ['Me', 'Otto'] })
    expect(riskOfSaved(readSaved(kv))).toMatchObject({ stage: 'game' })
    const p = autoplay([s])
    await until(finished(s), 120_000)
    p.stop()
    expect(riskOfSession(s.getSnapshot())).toBeNull()
    expect(riskOfSaved(readSaved(kv))).toBeNull()
    s.leave()
    vi.useRealTimers()
  })
})

describe('rejoining the same room', () => {
  it('continues instead of warning', () => {
    expect(sameRoom(snapshot({ code: 'KTRBW' }), null, 'KTRBW')).toBe('active')
    expect(sameRoom(snapshot({ code: 'KTRBW', status: 'failed' }), null, 'KTRBW')).toBeNull()
    expect(sameRoom(null, guest(), 'KTRBW')).toBe('saved')
    expect(sameRoom(null, host({ lobby: lobby([me, ann]) }), 'KTRBW')).toBe('saved')
    expect(sameRoom(null, guest(), 'QRTVW')).toBeNull()
  })
})

describe('where Continue goes', () => {
  it('a saved room goes to the lobby, a game to the game', () => {
    expect(routeOfSaved(host({}))).toBe('#/lobby')
    expect(routeOfSaved(guest({ stage: 'lobby' }))).toBe('#/lobby')
    expect(routeOfSaved(guest())).toBe('#/game')
    expect(routeOfSaved(host({ state: createGame(CONFIG2, [me, ann], 1) }))).toBe('#/game')
    expect(routeOfSession(snapshot({ status: 'connecting' }))).toBe('#/lobby')
    expect(routeOfSession(snapshot({ mode: 'bot', status: 'playing' }))).toBe('#/game')
  })

  it('a guest save made in the room says so, so Continue can go back to the room', async () => {
    vi.useFakeTimers()
    const net = memoryNet()
    const a = phone(net, 1)
    const h = hostSession(a.deps, CONFIG2)
    const b = phone(net, 2)
    const g = joinSession(b.deps, h.getSnapshot().code!)
    await lobbyOf(h, [g])
    expect(readSaved(b.kv)).toMatchObject({ kind: 'guest', stage: 'lobby' })
    h.leave()
    g.leave()
    vi.useRealTimers()
  })
})

describe('updates', () => {
  it('reloads only with nothing to lose', () => {
    const ok = { route: '', live: false, typing: false, dialog: false }
    expect(safeToReload(ok)).toBe(true)
    expect(safeToReload({ ...ok, live: true })).toBe(false)
    expect(safeToReload({ ...ok, typing: true })).toBe(false)
    expect(safeToReload({ ...ok, dialog: true })).toBe(false)
    expect(safeToReload({ ...ok, route: 'game' })).toBe(false)
    expect(safeToReload({ ...ok, route: 'lobby' })).toBe(false)
    expect(dueForCheck(0, CHECK_EVERY_MS - 1)).toBe(false)
    expect(dueForCheck(0, CHECK_EVERY_MS)).toBe(true)
  })
})

describe('a daily play-out records won or lost after a reload', () => {
  beforeEach(async () => {
    localStorage.clear()
    const { reloadStore } = await import('../../store/store')
    reloadStore()
  })
  afterEach(() => { vi.useRealTimers() })

  it('marks the day from the game id even when the game was resumed from the save', async () => {
    vi.useFakeTimers()
    const store = await import('../../store/store')
    const { dailyGameId, recordGame } = await import('./active')
    store.saveDaily({ date: '2026-12-10', thrown: [0, 1], rank: 3, loss: 1, playedOut: null })
    const kv = memoryKV()
    const { dailyHand } = await import('../../daily/daily')
    const hand = dailyHand('2026-12-10')
    const first = createLocalSession({
      mode: 'daily', config: { players: 2, target: 121, scoring: 'warn' }, seats: [me, bot], mySeats: [0],
      position: { dealer: hand.isDealer ? 0 : 1, scores: [...hand.scores], seat0Cards: [...hand.cards] },
      id: dailyGameId('2026-12-10'), onRecord: recordGame, botPause: () => 10, storage: kv, lock: memoryLock(),
    })
    await tick(20)
    first.leave() // the page closes
    const records: GameRecord[] = []
    const resumed = resumeSaved({
      profile: me, turn: null, dailyPicks: () => ({}), onPeer: () => {},
      onRecord: r => { records.push(r); recordGame(r) }, botPause: () => 10, storage: kv, lock: memoryLock(),
    })!
    const p = autoplay([resumed])
    await until(finished(resumed), 120_000)
    p.stop()
    expect(records).toHaveLength(1)
    expect(records[0].id.startsWith('daily-2026-12-10-')).toBe(true)
    expect(store.getData().daily['2026-12-10'].playedOut).toBe(records[0].winner === 0 ? 'won' : 'lost')
    resumed.leave()
  })

  it('ignores other games', async () => {
    const store = await import('../../store/store')
    const { recordGame } = await import('./active')
    store.saveDaily({ date: '2026-12-10', thrown: [0, 1], rank: 3, loss: 1, playedOut: null })
    const fake = { id: 'abc', mode: 'bot', winner: 0, mySeat: 0 } as unknown as GameRecord
    recordGame(fake)
    expect(store.getData().daily['2026-12-10'].playedOut).toBeNull()
  })
})
