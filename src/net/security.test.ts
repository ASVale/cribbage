import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, viewFor } from '../engine/game'
import type { SeatInfo } from '../engine/types'
import { memoryNet, type MemoryNet } from './memory'
import { createLocalSession, hostSession, joinSession, resumeSaved, savedGame } from './session'
import {
  autoplay, CONFIG2, CONFIG3, CONFIG6, finished, helloFrom, lobbyFrom, lobbyOf, phone, roomOf, tick, until, view,
} from './testkit'
import { PROTOCOL, type GameSession, type Transport, type WireMessage } from './types'
import { cleanConfig, cleanLobby, cleanSeat, cleanView } from './validate'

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

  it('a guest gives up after about ten minutes without the host', async () => {
    const { a, guest, b } = await playing()
    a.kill()
    await until(() => guest.getSnapshot().status === 'reconnecting', 20_000)
    // Long enough for a host's phone to change network or sit in a pocket for a while.
    await tick(570_000)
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
    const cut = view(host).cuts[1]
    b.ids.forEach(id => net.silence(id, false))
    // The guest's act from before the bot moved arrives late.
    net.inject(`game:${code}`, guestPeer, hostPeer, { t: 'act', action: { type: 'cutForDeal', index: 30 }, rev: old })
    await tick(200)
    expect(view(host).rev).toBeLessThanOrEqual(rev + 1)
    expect(view(host).cuts[1]).toBe(cut)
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

describe('pairs and shared seats from the wire', () => {
  const person = { id: 'player2', name: 'Player 2', avatar: 'preset:fox', kind: 'human' }
  const mate = { id: 'player4', name: 'Player 4', avatar: 'preset:fox', kind: 'human' }
  const ids = (s: GameSession) => s.getSnapshot().lobby!.seats.map(x => x?.id ?? null)
  const all = (people: (GameSession | null)[]) => people.filter((p): p is GameSession => p !== null)
  const playing = (...s: GameSession[]) => () => s.every(x => x.getSnapshot().status === 'playing')

  it('configs: two to six players, pairs a true or false or nothing', () => {
    for (const players of [2, 3, 4, 5, 6]) expect(cleanConfig({ ...CONFIG6, players })).toEqual({ ...CONFIG6, players })
    for (const players of [1, 7, 4.5, '4']) expect(cleanConfig({ ...CONFIG6, players })).toBeNull()
    expect(cleanConfig({ ...CONFIG6, pairs: true })).toEqual({ ...CONFIG6, pairs: true })
    expect(cleanConfig({ ...CONFIG6, pairs: false })).toEqual({ ...CONFIG6, pairs: false })
    for (const pairs of ['yes', 1, null, {}]) expect(cleanConfig({ ...CONFIG6, pairs })).toBeNull()
  })

  it('a mate is checked like a seat, never nested, and never in the room', () => {
    expect(cleanSeat({ ...person, mate })).toEqual({ ...person, mate })
    expect(cleanSeat({ ...person, mate: { ...mate, mate: person } })).toEqual({ ...person, mate })
    expect(cleanSeat({ ...person, mate: { ...mate, id: '../x' } })).toBeNull()
    expect(cleanSeat({ ...person, mate: null })).toBeNull()
    expect(cleanSeat({ ...person, mate: { ...mate, kind: 'god' } })).toBeNull()
    expect(cleanSeat({ ...person, mate }, false)).toEqual(person)
    const lobby = { code: 'BCDFG', config: CONFIG3, seats: [{ ...person, id: 'h' }, { ...person, mate }, null], ready: [true, true, false] }
    expect(cleanLobby(lobby, 1)!.seats[1]).toEqual(person)
  })

  it('a view of more than six people, or with too many cards played, is refused', async () => {
    const { host, people } = await roomOf(net, ['g', 'b', 'g', 'b', 'g'])
    host.start()
    await until(playing(...all(people)))
    const v = view(people[1]!)
    expect(cleanView(v)).not.toBeNull()
    const crowded = { ...v, seats: v.seats.map((s, i) => (i === 0 ? { ...s, mate } : s)) }
    expect(cleanView(crowded)).toBeNull()
    expect(cleanView({ ...v, played: Array.from({ length: 25 }, (_, i) => ({ card: i, seat: 0, series: 0 })) })).toBeNull()
  })

  it('a mate cannot act for another pair\'s seat, whatever the message says', async () => {
    // Five in pairs: the host shares seat 0 with player 2, players 3 and 4 share seat 1, player 5 plays seat 2.
    const { host, people, code } = await roomOf(net, ['g', 'g', 'g', 'g'])
    host.setConfig({ ...CONFIG6, pairs: true })
    host.start()
    await until(playing(...all(people)))
    const [, , g3, g4, g5] = people as GameSession[]
    const p = autoplay([host, g3, g5], v => v.phase === 'discard' && v.seat !== 1)
    await until(() => view(host).phase === 'discard' && view(host).discarded[1])
    p.stop()
    await tick(100)
    const rev = view(host).rev
    const card = view(host).hand[0]
    expect(g4.act(0, { type: 'discard', cards: [card] })).toBe('Not your seat')
    // Player 4's phone names seat 0 and a card from seat 0's hand.
    net.inject(`game:${code}`, helloFrom(net, 4), lobbyFrom(net), { t: 'act', seat: 0, action: { type: 'discard', cards: [card] }, rev })
    await tick(300)
    expect(view(host).rev).toBe(rev)
    expect(view(host).discarded[0]).toBe(false)
    // Nor did player 5, alone on seat 2, ever see seat 0's or seat 1's hand.
    expect(view(g5).hand.some(c => view(host).hand.includes(c) || view(g3).hand.includes(c))).toBe(false)
  })

  it('a guest cannot swap places, or set pairs, and the host ignores a bad config', async () => {
    const { host, people, code } = await roomOf(net, ['g', 'g'])
    const before = ids(host)
    const guestPeer = helloFrom(net, 2)
    const hostPeer = lobbyFrom(net)
    for (const m of [
      { t: 'swapSeats', a: 1, b: 2 }, { t: 'swap', a: 1, b: 2 }, { t: 'config', config: { ...CONFIG6, pairs: true } },
      { t: 'lobby', lobby: { ...host.getSnapshot().lobby!, seats: [...before].reverse() }, yourSeat: 1 },
    ]) net.inject(`game:${code}`, guestPeer, hostPeer, m)
    people[1]!.swapSeats(1, 2)
    people[1]!.setConfig({ ...CONFIG6, pairs: true })
    await tick(300)
    expect(ids(host)).toEqual(before)
    expect(host.getSnapshot().lobby!.config.pairs).toBeUndefined()
    host.setConfig({ ...CONFIG6, pairs: 'yes' } as unknown as typeof CONFIG6)
    expect(host.getSnapshot().lobby!.config.pairs).toBeUndefined()
  })
})
