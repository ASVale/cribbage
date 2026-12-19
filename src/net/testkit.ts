import { expect, vi } from 'vitest'
import { chooseAction } from '../ai/bot'
import type { Card, GameConfig, GameRecord, GameView, PlayerProfile } from '../engine/types'
import { memoryLock } from './lock'
import type { MemoryNet } from './memory'
import { memoryKV, type KV } from './saved'
import { hostSession, joinSession, type NetDeps } from './session'
import type { GameSession } from './types'
import { cleanView } from './validate'

/** Shared helpers for the net tests: simulated phones over the in-memory network, with fake timers. */

export const CONFIG2: GameConfig = { players: 2, target: 61, scoring: 'warn' }
export const CONFIG3: GameConfig = { players: 3, target: 61, scoring: 'warn' }

export interface Phone {
  deps: NetDeps
  kv: KV
  records: GameRecord[]
  peers: PlayerProfile[]
  /** Transport ids opened by the current page. */
  ids: Set<string>
  /** The page dies without a word: its connections drop and it can never connect again. */
  kill(): void
  /** Kills the page and returns deps for a fresh page on the same phone (same storage and identity). */
  reload(): NetDeps
  /** Verified identity of this phone. */
  user: string
  /** The phone loses its network (on) and gets a new one (off): its old connections die without a word. */
  offline(on: boolean): void
}

let phones = 0

/** Phone `n` plays as player n. Each call is a different device, even for the same player id. */
export function phone(net: MemoryNet, n: number): Phone {
  const records: GameRecord[] = []
  const peers: PlayerProfile[] = []
  const kv = memoryKV()
  const user = `device${++phones}`
  const lock = memoryLock()
  const ph = { kv, records, peers, user, offline: on => net.offline(user, on) } as Phone
  const page = () => {
    const ids = new Set<string>()
    const releases: (() => void)[] = []
    let dead = false
    ph.ids = ids
    ph.kill = () => {
      dead = true
      ids.forEach(id => net.cut(id))
      releases.forEach(r => r())
    }
    ph.deps = {
      profile: { id: `player${n}`, name: `Player ${n}`, avatar: 'preset:fox' },
      turn: null,
      dailyPicks: () => ({ '2026-12-15': [1, 2] }),
      onPeer: p => peers.push(p),
      onRecord: r => records.push(r),
      connect: (room, turn) => {
        const t = net.device(user)(room, turn)
        ids.add(t.selfId)
        if (dead) net.cut(t.selfId)
        return t
      },
      botPause: () => 15,
      storage: kv,
      lock: async () => {
        const r = await lock()
        if (r) releases.push(r)
        return r
      },
    }
    return ph.deps
  }
  ph.reload = () => {
    ph.kill()
    return page()
  }
  page()
  return ph
}

export const helloFrom = (net: MemoryNet, n: number) =>
  net.log.find(m => m.message.t === 'hello' && m.message.profile.id === `player${n}`)!.from
export const lobbyFrom = (net: MemoryNet) => net.log.find(m => m.message.t === 'lobby')!.from

export const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

export async function until(cond: () => boolean, max = 30_000, step = 25) {
  for (let t = 0; t < max; t += step) {
    if (cond()) return
    await tick(step)
  }
  if (!cond()) throw new Error('timed out')
}

/** Plays every seat of every given session with the medium bot, as fast as the sessions accept. `hold` pauses a seat. */
export function autoplay(sessions: GameSession[], hold?: (v: GameView) => boolean) {
  let on = true
  const errors: string[] = []
  const step = () => {
    if (!on) return
    for (const s of sessions) {
      const snap = s.getSnapshot()
      if (snap.status !== 'playing') continue
      for (const seat of snap.mySeats) {
        const v = snap.views[seat]
        if (!v || !v.waitingFor.includes(seat) || hold?.(v)) continue
        const a = chooseAction(v, 'medium')
        if (!a) continue
        const err = s.act(seat, a)
        if (err && err !== 'Waiting for the host') errors.push(err)
      }
    }
    setTimeout(step, 20)
  }
  setTimeout(step, 20)
  return { stop: () => void (on = false), errors }
}

export const finished = (...s: GameSession[]) => () => s.every(x => x.getSnapshot().status === 'finished' && x.getSnapshot().record)
export const view = (s: GameSession): GameView => {
  const snap = s.getSnapshot()
  return snap.views[snap.mySeats[0]]
}

/** Every view a guest received must hide other seats' cards until they are shown. */
export function checkNoLeaks(net: MemoryNet, seatOfPeer: Map<string, number>, record: GameRecord) {
  let checked = 0
  for (const { to, message } of net.log) {
    if (message.t !== 'view') continue
    const v = message.view
    const seat = seatOfPeer.get(to)
    if (seat === undefined) continue
    expect(v.seat).toBe(seat)
    for (const key of ['deck', 'hands', 'rng']) expect(Object.keys(v)).not.toContain(key)
    if (v.phase === 'gameOver' || v.phase === 'cutForDeal') continue
    const deal = record.history.find(d => v.hand.every(c => d.dealt[seat].includes(c)) && d.dealer === v.dealer)
    if (!deal) continue
    const played = new Set(v.played.map(p => p.card))
    for (let other = 0; other < record.seats.length; other++) {
      if (other === seat || v.shownHands[other]) continue
      const hidden = deal.dealt[other].filter(c => !played.has(c) && c !== v.starter)
      const visible: Card[] = [...v.hand, ...(v.crib ?? []), ...v.shownHands.flat().filter((c): c is Card => c !== null)]
      for (const c of hidden) expect(visible).not.toContain(c)
      if (v.phase !== 'reveal') expect(v.claim?.available ?? null).toBeNull()
    }
    checked++
  }
  expect(checked).toBeGreaterThan(20)
}

export async function lobbyOf(host: GameSession, guests: GameSession[]) {
  await until(() => guests.every(g => g.getSnapshot().status === 'lobby'))
  for (const g of guests) g.setReady(true)
  await until(() => host.getSnapshot().lobby!.ready.every(Boolean))
}

export const CONFIG6: GameConfig = { players: 6, target: 61, scoring: 'warn' }

export interface Room {
  host: GameSession
  code: string
  /** By place in the room as filled: the host first, null for a computer player. Player n + 1 is in place n. */
  people: (GameSession | null)[]
  phones: Phone[]
  /** The guests' sessions, in place order. */
  guests: GameSession[]
}

/**
 * A room for six with the host in place 0 and then, place by place, a guest ('g') or an easy computer player ('b').
 * Everyone is ready when it returns; the game is not started.
 */
export async function roomOf(net: MemoryNet, layout: ('g' | 'b')[], config: GameConfig = CONFIG6): Promise<Room> {
  const phones = [phone(net, 1)]
  const host = hostSession(phones[0].deps, config)
  const code = host.getSnapshot().lobby!.code
  const people: (GameSession | null)[] = [host]
  for (const [k, kind] of layout.entries()) {
    const place = k + 1
    if (kind === 'b') {
      host.addBot(place, 'easy')
      people.push(null)
      continue
    }
    const ph = phone(net, place + 1)
    phones.push(ph)
    const g = joinSession(ph.deps, code)
    people.push(g)
    await until(() => g.getSnapshot().status === 'lobby' && g.getSnapshot().mySeats[0] === place)
  }
  const guests = people.slice(1).filter((g): g is GameSession => g !== null)
  for (const g of guests) g.setReady(true)
  await until(() => everyoneReady(host))
  return { host, code, people, phones, guests }
}

/** Every taken place is ready; open ones never are. */
export const everyoneReady = (host: GameSession) => {
  const l = host.getSnapshot().lobby!
  return l.ready.every((r, i) => r || !l.seats[i])
}

/** Every view the host sent is one a phone accepts. */
export function checkViewsValid(net: MemoryNet) {
  const views = net.log.filter(m => m.message.t === 'view')
  expect(views.length).toBeGreaterThan(0)
  for (const { message } of views) if (message.t === 'view') expect(cleanView(message.view)).not.toBeNull()
}

