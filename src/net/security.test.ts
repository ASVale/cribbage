import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, viewFor } from '../engine/game'
import type { SeatInfo } from '../engine/types'
import { memoryNet, type MemoryNet } from './memory'
import { createLocalSession, hostSession, joinSession, resumeSaved, savedGame } from './session'
import { autoplay, CONFIG2, finished, helloFrom, lobbyFrom, lobbyOf, phone, tick, until, view } from './testkit'
import { PROTOCOL, type Transport, type WireMessage } from './types'

let net: MemoryNet

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

/** A stranger who knows only the room code, recording everything it receives. */
function stranger(code: string, onMessage?: (m: WireMessage, from: string, t: Transport) => void) {
  const t = net.device('stranger')(`game:${code}`, null)
  const got: { m: WireMessage; from: string }[] = []
  t.onMessage((m, from) => {
    got.push({ m, from })
    onMessage?.(m, from, t)
  })
  return { t, got }
}

async function playing() {
  const [a, b] = [phone(net, 1), phone(net, 2)]
  const host = hostSession(a.deps, CONFIG2)
  await tick(10)
  const code = host.getSnapshot().code!
  const guest = joinSession(b.deps, code)
  await lobbyOf(host, [guest])
  host.start()
  await until(() => guest.getSnapshot().status === 'playing')
  return { a, b, host, guest, code }
}

describe('a stranger with the room code', () => {
  it('cannot take a seat, see a hand, or pose as the host', async () => {
    const { host, guest, code, b } = await playing()
    const hostPeer = lobbyFrom(net)
    const guestPeer = helloFrom(net, 2)
    // Answers every hello as if it were the host.
    const s = stranger(code, (m, from, t) => {
      if (m.t === 'hello') t.send({ t: 'pong' }, from)
    })
    await tick(200)
    // Takes the guest's public profile to the host.
    s.t.send({ t: 'hello', protocol: PROTOCOL, profile: { ...b.deps.profile } }, hostPeer)
    await tick(100)
    expect(s.got.some(x => x.m.t === 'view' || x.m.t === 'lobby')).toBe(false)
    expect(s.got.find(x => x.from === hostPeer && x.m.t === 'refuse')?.m).toEqual({ t: 'refuse', error: 'taken' })
    // Pretends to be the host towards the guest.
    const v = view(guest)
    const fake: WireMessage[] = [
      { t: 'refuse', error: 'kicked' },
      { t: 'view', view: { ...v, scores: [60, 0], rev: v.rev + 50 }, links: ['ok', 'ok'], rematch: [false, false] },
      { t: 'lobby', lobby: host.getSnapshot().lobby!, yourSeat: 1 },
      { t: 'nack', error: 'x', rev: v.rev },
    ]
    for (const m of fake) s.t.send(m, guestPeer)
    await tick(100)
    expect(guest.getSnapshot().status).toBe('playing')
    expect(guest.getSnapshot().notice).toBeNull()
    expect(view(guest).scores).toEqual(view(host).scores)
    // The game goes on normally between the real phones.
    const p = autoplay([host, guest])
    await until(finished(host, guest), 300_000)
    p.stop()
  })

  it('cannot win over a guest that rejoins from its save, even when it answers first', async () => {
    const { host, b, code } = await playing()
    const p = autoplay([host])
    const deps = b.reload()
    const s = stranger(code, (m, from, t) => {
      if (m.t === 'hello') t.send({ t: 'refuse', error: 'host-left' }, from)
    })
    await tick(5)
    const again = resumeSaved(deps)!
    await until(() => again.getSnapshot().status === 'playing')
    expect(again.getSnapshot().error).toBeNull()
    // It never even hears from the guest, which only talks to the host it met first.
    expect(s.got.some(x => x.m.t === 'hello')).toBe(false)
    p.stop()
  })
})

describe('results', () => {
  it("accepts 'end' only for the finished game on screen, once", async () => {
    // A hostile host, trusted on first join, floods results.
    const g = phone(net, 2)
    const seats: SeatInfo[] = [
      { id: 'evil', name: 'Evil', avatar: 'preset:fox', kind: 'human' }, { id: 'player2', name: 'Player 2', avatar: 'preset:fox', kind: 'human' },
    ]
    let state = createGame(CONFIG2, seats, 7, { id: 'game1', now: 1 })
    const evil = net.device('evil')('game:BCDFG', null)
    const junk = (i: number) => ({
      t: 'end', record: { id: 'junk' + i, mode: 'online', startedAt: 1, endedAt: 2, config: CONFIG2, seats, mySeat: 1, scores: [0, 61], winner: 1, skunks: [2, 0], history: [] },
    }) as unknown as WireMessage
    evil.onMessage((m, from) => {
      if (m.t !== 'hello') return
      evil.send({ t: 'lobby', lobby: { code: 'BCDFG', config: CONFIG2, seats, ready: [true, false] }, yourSeat: 1 }, from)
      for (let i = 0; i < 30; i++) evil.send(junk(i), from)
    })
    const guest = joinSession(g.deps, 'BCDFG')
    await until(() => guest.getSnapshot().status === 'lobby')
    await tick(100)
    expect(g.records).toHaveLength(0)

    // A finished game: only the matching result counts, and only once.
    state = { ...state, phase: 'gameOver', scores: [40, 61], winner: 1, rev: 9 }
    const to = net.peers('game:BCDFG').find(p => p !== evil.selfId)!
    evil.send({ t: 'view', view: viewFor(state, 1), links: ['ok', 'ok'], rematch: [false, false] }, to)
    await until(() => guest.getSnapshot().status === 'finished')
    const real = { id: 'game1', mode: 'online', startedAt: 1, endedAt: 5, config: CONFIG2, seats, mySeat: 1, scores: [40, 61], winner: 1, skunks: [0, 0], history: [] }
    evil.send({ t: 'end', record: { ...real, scores: [0, 61] } } as unknown as WireMessage, to)
    evil.send({ t: 'end', record: { ...real, id: 'other' } } as unknown as WireMessage, to)
    await tick(50)
    expect(g.records).toHaveLength(0)
    for (let i = 0; i < 5; i++) evil.send({ t: 'end', record: real } as unknown as WireMessage, to)
    await tick(50)
    expect(g.records).toHaveLength(1)
    expect(guest.getSnapshot().record?.id).toBe('game1')
  })

  it('a guest keeps its save until the result arrives, and a rematch clears the old result', async () => {
    const { host, guest, b } = await playing()
    let holdEnd = true
    net.drop = m => holdEnd && m.t === 'end'
    const p = autoplay([host, guest])
    await until(() => view(guest)?.phase === 'gameOver', 300_000)
    p.stop()
    await tick(100)
    expect(guest.getSnapshot().record).toBeNull()
    expect(savedGame(b.kv)?.kind).toBe('guest')
    // The guest's phone reloads; the result arrives on rejoining.
    holdEnd = false
    const again = resumeSaved(b.reload())!
    await until(() => !!again.getSnapshot().record)
    expect(b.records).toHaveLength(1)
    expect(savedGame(b.kv)).toBeNull()
    host.requestRematch()
    again.requestRematch()
    await until(() => again.getSnapshot().status === 'playing')
    expect(again.getSnapshot().record).toBeNull()
  })
})

describe('one session per phone', () => {
  it('a second tab cannot continue the same hosted game', async () => {
    const { a, host, guest } = await playing()
    const tab2 = resumeSaved({ ...a.deps })!
    await until(() => tab2.getSnapshot().status === 'failed', 5_000)
    expect(tab2.getSnapshot().error).toBe('other-tab')
    expect(savedGame(a.kv)?.kind).toBe('host')
    const p = autoplay([host, guest])
    await until(() => view(guest).rev > 10)
    p.stop()
    await until(() => view(host).rev === view(guest).rev)
    tab2.leave()
  })

  it('a second tab cannot start or continue a local game either, until the first leaves', async () => {
    const a = phone(net, 1)
    const seats: SeatInfo[] = [
      { id: 'a', name: 'A', avatar: '', kind: 'human' }, { id: 'b', name: 'B', avatar: '', kind: 'bot', botLevel: 'easy' },
    ]
    const one = createLocalSession({ mode: 'bot', config: CONFIG2, seats, mySeats: [0], onRecord: () => {}, storage: a.kv, lock: a.deps.lock })
    await tick(10)
    const id = view(one).id
    const two = createLocalSession({ mode: 'bot', config: CONFIG2, seats, mySeats: [0], onRecord: () => {}, storage: a.kv, lock: a.deps.lock })
    await until(() => two.getSnapshot().status === 'failed', 5_000)
    expect(two.getSnapshot().error).toBe('other-tab')
    expect(two.getSnapshot().views).toEqual({})
    // The first game's save was not overwritten.
    one.leave()
    const back = resumeSaved({ ...a.deps })!
    await until(() => back.getSnapshot().status === 'playing')
    expect(view(back).id).toBe(id)
  })
})

describe('reloads and lost hosts', () => {
  it('host reload in the lobby reopens the same room with the same seats', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    await tick(10)
    const code = host.getSnapshot().code!
    const guest = joinSession(b.deps, code)
    await until(() => guest.getSnapshot().status === 'lobby')
    expect(savedGame(a.kv)).toMatchObject({ kind: 'host', code, players: ['Player 1', 'Player 2'] })
    const resumed = resumeSaved(a.reload())!
    await tick(10)
    expect(resumed.getSnapshot()).toMatchObject({ status: 'lobby', code })
    expect(resumed.getSnapshot().lobby!.seats[1]?.id).toBe('player2')
    await until(() => resumed.getSnapshot().links[1] === 'ok', 30_000)
    guest.setReady(true)
    await until(() => resumed.getSnapshot().lobby!.ready[1])
    resumed.start()
    await until(() => guest.getSnapshot().status === 'playing')
  })

  it('host reload at game over keeps the room for a rematch', async () => {
    const { a, host, guest } = await playing()
    const p = autoplay([host, guest])
    await until(finished(host, guest), 300_000)
    p.stop()
    const id = view(host).id
    const resumed = resumeSaved(a.reload())!
    await tick(10)
    expect(resumed.getSnapshot().status).toBe('finished')
    await until(() => resumed.getSnapshot().links[1] === 'ok', 30_000)
    guest.requestRematch()
    resumed.requestRematch()
    await until(() => guest.getSnapshot().status === 'playing')
    expect(view(guest).id).not.toBe(id)
    expect(resumed.getSnapshot().record).toBeNull()
  })

  it('a guest gives up after about three minutes without the host', async () => {
    const { a, guest, b } = await playing()
    a.kill()
    await until(() => guest.getSnapshot().status === 'reconnecting', 20_000)
    await tick(150_000)
    expect(guest.getSnapshot().status).toBe('reconnecting')
    await until(() => guest.getSnapshot().status === 'failed', 60_000)
    expect(guest.getSnapshot().error).toBe('host-left')
    expect(savedGame(b.kv)).toBeNull()
  })
})

describe('bot cover', () => {
  it('hands the seat back when the player is back on the same connection, even mid-pause', async () => {
    const { host, guest, b } = await playing()
    host.act(0, { type: 'cutForDeal', index: 5 })
    await until(() => view(guest).waitingFor.includes(1))
    const ids = [...b.ids]
    ids.forEach(id => net.silence(id, true))
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    const rev = view(host).rev
    // A slow bot: it is still thinking when the player comes back.
    host.substituteBot(1)
    ids.forEach(id => net.silence(id, false))
    await until(() => host.getSnapshot().links[1] === 'ok', 10_000)
    await tick(3_000)
    expect(view(host).rev).toBe(rev)
    expect(view(guest).waitingFor).toContain(1)
    expect(guest.act(1, { type: 'cutForDeal', index: 9 })).toBeNull()
    await until(() => view(host).rev === rev + 1)
  })

  it('ignores an act older than the last move made for that seat', async () => {
    const { host, guest, b, code } = await playing()
    const hostPeer = lobbyFrom(net)
    const guestPeer = helloFrom(net, 2)
    expect(view(guest).waitingFor).toContain(1)
    const old = view(guest).rev
    b.ids.forEach(id => net.silence(id, true))
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    host.substituteBot(1)
    await until(() => view(host).cuts[1] !== null)
    const rev = view(host).rev
    b.ids.forEach(id => net.silence(id, false))
    // The guest's act from before the bot moved arrives late.
    net.inject(`game:${code}`, guestPeer, hostPeer, { t: 'act', action: { type: 'cutForDeal', index: 30 }, rev: old })
    await tick(200)
    expect(view(host).rev).toBeLessThanOrEqual(rev + 1)
    expect(view(host).cuts[1]).not.toBe(30 % 52)
  })
})

describe('host messages are checked', () => {
  it('ignores a malformed lobby or view, and strips unsafe characters from names', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    b.deps.profile = { ...b.deps.profile, name: 'Bo‮b​\u0007 ' }
    const host = hostSession(a.deps, CONFIG2)
    await tick(10)
    const code = host.getSnapshot().code!
    const guest = joinSession(b.deps, code)
    await lobbyOf(host, [guest])
    expect(host.getSnapshot().lobby!.seats[1]!.name).toBe('Bob')
    host.start()
    await until(() => guest.getSnapshot().status === 'playing')
    const hostPeer = lobbyFrom(net)
    const guestPeer = helloFrom(net, 2)
    const v = view(guest)
    const bad: unknown[] = [
      { t: 'view', view: { ...v, seats: [v.seats[0]] }, links: ['ok', 'ok'], rematch: [false, false] },
      { t: 'view', view: { ...v, rev: v.rev + 1, hand: 'x' }, links: ['ok', 'ok'], rematch: [false, false] },
      { t: 'view', view: { ...v, rev: v.rev + 1, scores: [1] }, links: ['ok', 'ok'], rematch: [false, false] },
      { t: 'view', view: { ...v, rev: v.rev + 1 }, links: ['ok'], rematch: [false, false] },
      { t: 'view', view: { ...v, rev: v.rev + 1, seats: [{ ...v.seats[0], name: 'x'.repeat(500) }, v.seats[1]] }, links: ['ok', 'ok'], rematch: [false, false] },
      { t: 'lobby', lobby: { code, config: CONFIG2, seats: [null, null], ready: [true, true] }, yourSeat: 1 },
      { t: 'lobby', lobby: { code, config: CONFIG2, seats: [v.seats[0]], ready: [true] }, yourSeat: 5 },
    ]
    for (const m of bad) net.inject(`game:${code}`, hostPeer, guestPeer, m)
    await tick(100)
    expect(view(guest)).toBe(v)
    expect(guest.getSnapshot().lobby!.seats).toHaveLength(2)
    // A host sending an unsafe name has it cleaned on the guest too.
    const named = { ...v, rev: v.rev, seats: [{ ...v.seats[0], name: '‮evil⁦' }, v.seats[1]] }
    net.inject(`game:${code}`, hostPeer, guestPeer, { t: 'view', view: named, links: ['ok', 'ok'], rematch: [false, false] })
    await tick(50)
    expect(view(guest).seats[0].name).toBe('evil')
  })
})

describe('new-host check', () => {
  it('moves to a new code at most once, however often something answers', async () => {
    const a = phone(net, 1)
    const nuisances: Transport[] = []
    const device = net.device(a.user)
    a.deps.connect = (room, turn) => {
      // Something answers in every room this host opens.
      const n = net.device('nuisance')(room, null)
      n.onMessage((m, from) => m.t === 'hello' && n.send({ t: 'refuse', error: 'full' }, from))
      nuisances.push(n)
      return device(room, turn)
    }
    const host = hostSession(a.deps, CONFIG2)
    const first = host.getSnapshot().code
    await tick(5_000)
    const second = host.getSnapshot().code
    expect(second).not.toBe(first)
    await tick(20_000)
    expect(host.getSnapshot().code).toBe(second)
    expect(nuisances).toHaveLength(2)
    // Still a working room.
    const guest = joinSession(phone(net, 2).deps, second!)
    await until(() => guest.getSnapshot().status === 'lobby' || guest.getSnapshot().status === 'failed')
  })
})
