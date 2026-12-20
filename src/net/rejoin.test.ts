import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SeatInfo } from '../engine/types'
import { memoryNet, type MemoryNet } from './memory'
import { createLocalSession, hostSession, joinSession, memoryKV } from './session'
import { openLater } from './transport'
import { CONFIG3, CONFIG6, phone, tick, until, view } from './testkit'
import type { GameSession } from './types'

// Finding the host on the first try, when that try meets nothing: after being removed and tapping Try again, a page's
// old connection can still be held by the host, and the first join is never answered.

let net: MemoryNet
beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

const seats = (s: GameSession) => s.getSnapshot().lobby!.seats.map(x => x?.id ?? null)
const hellosFrom = (user: string) => net.log.filter(m => m.message.t === 'hello' && net.userOf(m.from) === user).length

describe('finding the host', () => {
  it('a host that does not answer the first hello is asked again on the same join, without no-host', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG6)
    const code = host.getSnapshot().code!
    await tick(10)
    // The host hears nothing from this phone for the first five seconds.
    const t0 = Date.now()
    net.drop = (m, from) => m.t === 'hello' && net.userOf(from) === b.user && Date.now() - t0 < 5_000
    const guest = joinSession(b.deps, code)
    await until(() => guest.getSnapshot().status !== 'connecting', 20_000)
    expect(guest.getSnapshot().status).toBe('lobby')
    expect(Date.now() - t0).toBeLessThan(FIND)
    expect(seats(host).slice(0, 2)).toEqual(['player1', 'player2'])
    // Found on the one join, and no more hellos after it.
    const hellos = hellosFrom(b.user)
    const rooms = b.ids.size
    expect(rooms).toBe(1)
    await tick(30_000)
    expect(hellosFrom(b.user)).toBe(hellos)
    expect(b.ids.size).toBe(rooms)
    expect(guest.getSnapshot().status).toBe('lobby')
  })

  it('a slow first join is left to finish: no fresh join cuts it off', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG6)
    const code = host.getSnapshot().code!
    await tick(10)
    // On a bad connection the phones meet only after twelve seconds. Every join begun again would take as long again.
    const connect = b.deps.connect!
    let joins = 0
    b.deps.connect = (room, turn) => {
      joins++
      return openLater(room, turn, () => new Promise(done => { setTimeout(() => done({ openRoom: connect }), 12_000) }))
    }
    const t0 = Date.now()
    const guest = joinSession(b.deps, code)
    await until(() => guest.getSnapshot().status !== 'connecting', 30_000)
    expect(guest.getSnapshot().status).toBe('lobby')
    expect(Date.now() - t0).toBeLessThan(13_000)
    expect(joins).toBe(1)
  })

  it('back in a room this page was in before, a join that meets nobody is made afresh', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG6)
    const code = host.getSnapshot().code!
    const before = joinSession(b.deps, code)
    await until(() => before.getSnapshot().status === 'lobby')
    before.leave()
    await tick(1_000)
    b.ids.clear()
    const connect = b.deps.connect!
    let first = true
    b.deps.connect = (room, turn) => {
      const t = connect(room, turn)
      // The first join is swallowed: it never meets the host.
      if (first) net.cut(t.selfId)
      first = false
      return t
    }
    const guest = joinSession(b.deps, code)
    await until(() => guest.getSnapshot().status !== 'connecting', 20_000)
    expect(guest.getSnapshot().status).toBe('lobby')
    expect(b.ids.size).toBe(2)
  })

  it('a code with no host fails at twenty seconds with no-host, after one join', async () => {
    const b = phone(net, 2)
    const t0 = Date.now()
    const guest = joinSession(b.deps, 'BCDFG')
    await until(() => guest.getSnapshot().status === 'failed', 30_000)
    expect(guest.getSnapshot().error).toBe('no-host')
    expect(Date.now() - t0).toBeGreaterThanOrEqual(FIND)
    expect(Date.now() - t0).toBeLessThan(FIND + 200)
    expect(b.ids.size).toBe(1)
    await tick(30_000)
    expect(b.ids.size).toBe(1)
    expect(net.peers('game:BCDFG')).toHaveLength(0)
  })

  it('leaving while still looking stops the search', async () => {
    const b = phone(net, 2)
    const guest = joinSession(b.deps, 'BCDFG')
    await tick(1_000)
    guest.leave()
    await tick(30_000)
    expect(b.ids.size).toBe(1)
    expect(guest.getSnapshot().status).toBe('connecting')
  })
})

describe('removed, then Try again', () => {
  it('goes straight back into the room, once, even when the first hello of the new try is lost', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG6)
    const code = host.getSnapshot().code!
    const g1 = joinSession(b.deps, code)
    await until(() => g1.getSnapshot().status === 'lobby')
    const g2 = joinSession(c.deps, code)
    await until(() => g2.getSnapshot().status === 'lobby')
    host.removeSeat(1)
    await until(() => g1.getSnapshot().status === 'failed')
    expect(g1.getSnapshot().error).toBe('kicked')
    // The refused page leaves its room at once: nothing is left open behind it.
    await tick(1)
    expect([...b.ids].filter(id => net.peers(`game:${code}`).includes(id))).toHaveLength(0)
    // Try again, at once. The first hello of the new try goes missing, as when the host still holds the old link.
    let lost = 0
    net.drop = (m, from) => m.t === 'hello' && net.userOf(from) === b.user && lost++ === 0
    const again = joinSession(b.deps, code)
    await until(() => again.getSnapshot().status !== 'connecting', 20_000)
    expect(again.getSnapshot().status).toBe('lobby')
    expect(seats(host)).toEqual(['player1', 'player2', 'player3', null, null, null])
    await until(() => g2.getSnapshot().lobby!.seats[1]?.id === 'player2')
    expect(g2.getSnapshot().mySeats).toEqual([2])
  })
})

describe('a computer sharing a person\'s seat on one phone', () => {
  it('waits for the person; a seat of computers only plays itself', async () => {
    const me: SeatInfo = { id: 'me', name: 'Me', avatar: '', kind: 'human' }
    const bot = (id: string): SeatInfo => ({ id, name: 'Bot', avatar: 'preset:bot-easy', kind: 'bot', botLevel: 'easy' })
    const seats: SeatInfo[] = [
      me,
      { ...bot('b1'), mate: { id: 'friend', name: 'Friend', avatar: '', kind: 'human' } },
      { ...bot('b2'), mate: bot('b3') },
    ]
    const s = createLocalSession({ mode: 'local', config: CONFIG3, seats, mySeats: [0, 1], onRecord: () => {}, botPause: () => 10, storage: memoryKV() })
    await tick(1_000)
    const v = s.getSnapshot().views[0]
    expect(v.cuts[2]).not.toBeNull()
    expect(v.cuts[1]).toBeNull()
    expect(v.waitingFor).toContain(1)
    expect(s.act(1, { type: 'cutForDeal', index: 7 })).toBeNull()
    expect(view(s).cuts[1]).not.toBeNull()
    s.leave()
  })
})

const FIND = 20_000
