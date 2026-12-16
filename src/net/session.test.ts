import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseAction } from '../ai/bot'
import type { Card, GameConfig, GameRecord, GameView, PlayerProfile, SeatInfo } from '../engine/types'
import { memoryNet, type MemoryNet } from './memory'
import {
  codeFromUrl, createLocalSession, hostSession, joinSession, joinUrl, memoryKV, normalizeCode, resumeSaved, savedGame,
  type KV, type NetDeps,
} from './session'
import { PROTOCOL, type GameSession, type WireMessage } from './types'

const CONFIG2: GameConfig = { players: 2, target: 61, scoring: 'warn' }
const CONFIG3: GameConfig = { players: 3, target: 61, scoring: 'warn' }

interface Phone {
  deps: NetDeps
  kv: KV
  records: GameRecord[]
  peers: PlayerProfile[]
  /** Transport ids opened by the current page. */
  ids: Set<string>
  /** The page dies without a word: its connections drop and it can never connect again. */
  kill(): void
  /** Kills the page and returns deps for a fresh page on the same phone (same storage). */
  reload(): NetDeps
}

function phone(net: MemoryNet, n: number): Phone {
  const records: GameRecord[] = []
  const peers: PlayerProfile[] = []
  const kv = memoryKV()
  const ph = { kv, records, peers } as Phone
  const page = () => {
    const ids = new Set<string>()
    let dead = false
    ph.ids = ids
    ph.kill = () => {
      dead = true
      ids.forEach(id => net.cut(id))
    }
    ph.deps = {
      profile: { id: `player${n}`, name: `Player ${n}`, avatar: 'preset:fox' },
      turn: null,
      dailyPicks: () => ({ '2026-12-15': [1, 2] }),
      onPeer: p => peers.push(p),
      onRecord: r => records.push(r),
      connect: (room, turn) => {
        const t = net.connect(room, turn)
        ids.add(t.selfId)
        if (dead) net.cut(t.selfId)
        return t
      },
      botPause: () => 15,
      storage: kv,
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

const helloFrom = (net: MemoryNet, n: number) =>
  net.log.find(m => m.message.t === 'hello' && m.message.profile.id === `player${n}`)!.from
const lobbyFrom = (net: MemoryNet) => net.log.find(m => m.message.t === 'lobby')!.from

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

async function until(cond: () => boolean, max = 30_000, step = 25) {
  for (let t = 0; t < max; t += step) {
    if (cond()) return
    await tick(step)
  }
  if (!cond()) throw new Error('timed out')
}

/** Plays every seat of every given session with the medium bot, as fast as the sessions accept. */
function autoplay(sessions: GameSession[]) {
  let on = true
  const errors: string[] = []
  const step = () => {
    if (!on) return
    for (const s of sessions) {
      const snap = s.getSnapshot()
      if (snap.status !== 'playing') continue
      for (const seat of snap.mySeats) {
        const v = snap.views[seat]
        if (!v || !v.waitingFor.includes(seat)) continue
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

const finished = (...s: GameSession[]) => () => s.every(x => x.getSnapshot().status === 'finished' && x.getSnapshot().record)
const view = (s: GameSession): GameView => {
  const snap = s.getSnapshot()
  return snap.views[snap.mySeats[0]]
}

/** Every view a guest received must hide other seats' cards until they are shown. */
function checkNoLeaks(net: MemoryNet, seatOfPeer: Map<string, number>, record: GameRecord) {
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

let net: MemoryNet

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

async function lobbyOf(host: GameSession, guests: GameSession[]) {
  await until(() => guests.every(g => g.getSnapshot().status === 'lobby'))
  for (const g of guests) g.setReady(true)
  await until(() => host.getSnapshot().lobby!.ready.every(Boolean))
}

describe('codes', () => {
  it('normalizes typed codes and links', () => {
    expect(normalizeCode(' bcd-fg ')).toBe('BCDFG')
    expect(normalizeCode('ABCDE')).toBeNull()
    expect(normalizeCode('BCDF')).toBeNull()
    expect(codeFromUrl(joinUrl('QRTVW'))).toBe('QRTVW')
    expect(normalizeCode('https://x.example/app/#join=qrtvw')).toBe('QRTVW')
    expect(codeFromUrl('https://x.example/')).toBeNull()
  })
})

describe('local session', () => {
  it('plays a bot game to the end and records it once', async () => {
    const records: GameRecord[] = []
    const kv = memoryKV()
    const seats: SeatInfo[] = [
      { id: 'me', name: 'Me', avatar: 'preset:fox', kind: 'human' },
      { id: 'b', name: 'Hard bot', avatar: 'preset:bot', kind: 'bot', botLevel: 'hard' },
    ]
    const s = createLocalSession({ mode: 'bot', config: CONFIG2, seats, mySeats: [0], onRecord: r => records.push(r), botPause: () => 10, storage: kv })
    const first = s.getSnapshot()
    expect(s.getSnapshot()).toBe(first)
    expect(savedGame(kv)?.kind).toBe('local')
    const p = autoplay([s])
    await until(finished(s), 120_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(records).toHaveLength(1)
    expect(records[0].mySeat).toBe(0)
    expect(savedGame(kv)).toBeNull()
    s.requestRematch()
    expect(s.getSnapshot().status).toBe('playing')
    expect(s.getSnapshot().views[0].id).not.toBe(records[0].id)
    s.leave()
  })

  it('resumes a saved pass-and-play game', async () => {
    const kv = memoryKV()
    const seats: SeatInfo[] = [
      { id: 'a', name: 'A', avatar: '', kind: 'human' },
      { id: 'b', name: 'B', avatar: '', kind: 'human' },
    ]
    const s = createLocalSession({ mode: 'local', config: CONFIG2, seats, mySeats: [0, 1], onRecord: () => {}, storage: kv })
    const p = autoplay([s])
    await until(() => s.getSnapshot().views[0].rev > 12)
    p.stop()
    s.leave()
    const rev = s.getSnapshot().views[0].rev
    const again = resumeSaved({ ...phone(net, 9).deps, storage: kv })!
    expect(again.getSnapshot().views[1].rev).toBe(rev)
    expect(again.getSnapshot().mySeats).toEqual([0, 1])
  })

  it('daily position starts at the discard with the given cards', () => {
    const seats: SeatInfo[] = [
      { id: 'me', name: 'Me', avatar: '', kind: 'human' },
      { id: 'b', name: 'Bot', avatar: '', kind: 'bot', botLevel: 'medium' },
    ]
    const cards = [0, 1, 2, 3, 4, 5]
    const s = createLocalSession({
      mode: 'daily', config: { ...CONFIG2, target: 121 }, seats, mySeats: [0], onRecord: () => {}, storage: memoryKV(),
      position: { dealer: 0, scores: [10, 20], seat0Cards: cards },
    })
    const v = s.getSnapshot().views[0]
    expect(v.phase).toBe('discard')
    expect([...v.hand].sort((a, b) => a - b)).toEqual(cards)
    s.leave()
  })
})

describe('online', () => {
  it('plays a 2-player game over the memory transport', async () => {
    const a = phone(net, 1)
    const b = phone(net, 2)
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    expect(code).toMatch(/^[BCDFGHJKMNPQRTVWXZ]{5}$/)
    const guest = joinSession(b.deps, code)
    await lobbyOf(host, [guest])
    expect(a.peers.map(p => p.id)).toContain('player2')
    expect(b.peers.map(p => p.id)).toContain('player1')
    host.start()
    await until(() => guest.getSnapshot().status === 'playing')
    const p = autoplay([host, guest])
    await until(finished(host, guest), 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(a.records).toHaveLength(1)
    expect(b.records).toHaveLength(1)
    expect(a.records[0].id).toBe(b.records[0].id)
    expect(a.records[0].mySeat).toBe(0)
    expect(b.records[0].mySeat).toBe(1)
    checkNoLeaks(net, new Map([[helloFrom(net, 2), 1]]), a.records[0])
    expect(savedGame(a.kv)).toBeNull()
    expect(savedGame(b.kv)).toBeNull()

    // Rematch: both agree, a new game with a new id starts.
    host.requestRematch()
    await tick(100)
    expect(guest.getSnapshot().rematch[0]).toBe(true)
    expect(host.getSnapshot().status).toBe('finished')
    guest.requestRematch()
    await until(() => guest.getSnapshot().status === 'playing' && host.getSnapshot().status === 'playing')
    expect(view(host).id).not.toBe(a.records[0].id)
    expect(view(guest).id).toBe(view(host).id)
    expect(host.getSnapshot().record).toBeNull()
    host.leave()
    await until(() => guest.getSnapshot().status === 'failed')
    expect(guest.getSnapshot().error).toBe('host-left')
  })

  it('plays a 3-player game with a bot, each guest seeing only its own cards', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => g1.getSnapshot().status === 'lobby')
    host.addBot(2, 'easy')
    await until(() => g1.getSnapshot().lobby!.seats[2]?.kind === 'bot')
    host.removeSeat(2)
    const g2 = joinSession(c.deps, code)
    await lobbyOf(host, [g1, g2])
    expect(host.getSnapshot().lobby!.seats.map(s => s?.id)).toEqual(['player1', 'player2', 'player3'])
    host.start()
    const p = autoplay([host, g1, g2])
    await until(finished(host, g1, g2), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect([a, b, c].map(x => x.records.length)).toEqual([1, 1, 1])
    expect([b, c].map(x => x.records[0].mySeat)).toEqual([1, 2])
    const seatOfPeer = new Map<string, number>()
    for (const { from, message } of net.log) if (message.t === 'hello' && message.profile.name) seatOfPeer.set(from, Number(message.profile.id.slice(-1)) - 1)
    checkNoLeaks(net, seatOfPeer, a.records[0])
  })

  it('plays with a bot seat and survives delayed and duplicated messages', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    net.delay = () => 5 + Math.floor(Math.random() * 120)
    // Every message from the guest arrives twice.
    const send = net.connect
    net.connect = (room, turn) => {
      const t = send(room, turn)
      const orig = t.send.bind(t)
      t.send = (m, p) => {
        orig(m, p)
        if (['act', 'emote', 'ready'].includes(m.t)) orig(m, p)
      }
      return t
    }
    b.deps.connect = net.connect
    const host = hostSession(a.deps, CONFIG3)
    host.addBot(2, 'medium')
    const guest = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await lobbyOf(host, [guest])
    host.start()
    const p = autoplay([host, guest])
    await until(finished(host, guest), 600_000)
    await until(() => view(guest).phase === 'gameOver')
    p.stop()
    expect(p.errors).toEqual([])
    expect(b.records).toHaveLength(1)
    expect(view(guest).scores).toEqual(view(host).scores)
  })

  it('a guest that drops out mid-game rejoins the same seat; the host can let a bot cover', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    let offline = false
    net.drop = (_m, from, to) => offline && (b.ids.has(from) || b.ids.has(to))
    const host = hostSession(a.deps, CONFIG2)
    const guest = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await lobbyOf(host, [guest])
    host.start()
    const p = autoplay([host])
    const gp = autoplay([guest])
    await until(() => view(host).rev > 15)
    gp.stop()
    offline = true
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    await until(() => guest.getSnapshot().status === 'reconnecting', 20_000)
    expect(guest.getSnapshot().links).toBeDefined()
    // The host lets a bot play the seat while the guest is away.
    const rev = view(host).rev
    host.substituteBot(1)
    await until(() => view(host).rev > rev + 5 || host.getSnapshot().status === 'finished')
    offline = false
    const gp2 = autoplay([guest])
    await until(() => ['playing', 'finished'].includes(guest.getSnapshot().status), 60_000)
    expect(guest.getSnapshot().mySeats).toEqual([1])
    await until(() => host.getSnapshot().links[1] === 'ok')
    await until(finished(host, guest), 300_000)
    p.stop()
    gp2.stop()
    expect(b.records).toHaveLength(1)
    expect(b.records[0].mySeat).toBe(1)
  })

  it('a guest whose phone reloads rejoins from its save, also after the game ended', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const guest = joinSession(b.deps, code)
    await lobbyOf(host, [guest])
    host.start()
    const p = autoplay([host, guest])
    await until(() => view(guest)?.rev > 10)
    p.stop()
    await tick(200)
    expect(savedGame(b.kv)).toMatchObject({ kind: 'guest', code, players: ['Player 1', 'Player 2'] })
    const again = resumeSaved(b.reload())!
    await until(() => again.getSnapshot().status === 'playing')
    expect(again.getSnapshot().mySeats).toEqual([1])
    const p2 = autoplay([host, again])
    await until(finished(host, again), 300_000)
    p2.stop()
    expect(b.records).toHaveLength(1)
    expect(savedGame(b.kv)).toBeNull()
    // Reconnecting after the end shows the result without recording it twice.
    const late = joinSession(b.reload(), code)
    await until(() => late.getSnapshot().status === 'finished' && !!late.getSnapshot().record)
    expect(b.records).toHaveLength(1)
    expect(late.getSnapshot().code).toBe(code)
    // Another phone using the same (public) player id gets nothing.
    const other = phone(net, 2)
    const g = joinSession(other.deps, code)
    await until(() => g.getSnapshot().status === 'failed')
    expect(g.getSnapshot().error).toBe('taken')
    expect(g.getSnapshot().record).toBeNull()
    expect(other.records).toHaveLength(0)
  })

  it('host reload resumes the same room and game', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const guest = joinSession(b.deps, code)
    await lobbyOf(host, [guest])
    host.start()
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 20)
    p.stop()
    await tick(300)
    const rev = view(host).rev
    const saved = savedGame(a.kv)!
    expect(saved).toMatchObject({ kind: 'host', code, players: ['Player 1', 'Player 2'] })
    // The host's page dies.
    const deps = a.reload()
    await until(() => guest.getSnapshot().status === 'reconnecting', 20_000)
    const resumed = resumeSaved(deps)!
    expect(resumed.getSnapshot().lobby!.code).toBe(code)
    expect(view(resumed).rev).toBe(rev)
    expect(resumed.getSnapshot().links[1]).toBe('lost')
    await until(() => guest.getSnapshot().status === 'playing', 60_000)
    await until(() => resumed.getSnapshot().links[1] === 'ok')
    expect(guest.getSnapshot().code).toBe(code)
    // The seat binding survived the host's reload.
    const impostor = joinSession(phone(net, 2).deps, code)
    await until(() => impostor.getSnapshot().status === 'failed')
    expect(impostor.getSnapshot().error).toBe('taken')
    expect(resumed.getSnapshot().links[1]).toBe('ok')
    const p2 = autoplay([resumed, guest])
    await until(finished(resumed, guest), 300_000)
    p2.stop()
    expect(a.records).toHaveLength(1)
    expect(b.records).toHaveLength(1)
  })

  it('refuses a full room, a started game, an old version and a duplicate of the host', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => g1.getSnapshot().status === 'lobby')
    const g2 = joinSession(c.deps, code)
    await until(() => g2.getSnapshot().status === 'failed')
    expect(g2.getSnapshot().error).toBe('full')

    const twin = joinSession({ ...c.deps, profile: { ...a.deps.profile } }, code)
    await until(() => twin.getSnapshot().status === 'failed')
    expect(twin.getSnapshot().error).toBe('full')

    // Old app version
    const t = net.connect(`game:${code}`, null)
    const replies: WireMessage[] = []
    t.onMessage(m => m.t === 'refuse' && replies.push(m))
    t.onPeerJoin(p => t.send({ t: 'hello', protocol: PROTOCOL + 1, profile: { id: 'x1', name: 'Old', avatar: '' } }, p))
    await until(() => replies.length > 0)
    expect(replies[0]).toEqual({ t: 'refuse', error: 'version' })
    const old = joinSession({ ...phone(net, 6).deps }, code)
    const realSend = net.drop
    net.drop = (m, from) => {
      if (m.t === 'hello' && m.profile.id === 'player6') (m as { protocol: number }).protocol = PROTOCOL - 1
      return realSend(m, from, '')
    }
    await until(() => old.getSnapshot().status === 'failed')
    expect(old.getSnapshot().error).toBe('version')
    net.drop = realSend

    g1.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready[1])
    host.start()
    await until(() => g1.getSnapshot().status === 'playing')
    const late = joinSession(phone(net, 4).deps, code)
    await until(() => late.getSnapshot().status === 'failed')
    expect(late.getSnapshot().error).toBe('started')
  })

  it('a guest may only act for its own seat, and hostile messages change nothing', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const guest = joinSession(b.deps, code)
    await lobbyOf(host, [guest])
    host.start()
    await until(() => guest.getSnapshot().status === 'playing')
    expect(guest.act(0, { type: 'cutForDeal', index: 3 })).toBe('Not your seat')
    expect(host.act(1, { type: 'cutForDeal', index: 3 })).toBe('Not your seat')

    const hostPeer = lobbyFrom(net)
    const guestPeer = helloFrom(net, 2)
    const before = view(host)
    const junk: unknown[] = [
      null, 42, 'hello', [], { t: 'act' }, { t: 'act', action: { type: 'cutForDeal', index: 3, __proto__: { x: 1 } } },
      { t: 'act', action: { type: 'discard', cards: [1, 1] }, rev: before.rev },
      { t: 'act', action: { type: 'cutForDeal', index: 1e9 }, rev: before.rev },
      { t: 'act', action: { type: 'cutForDeal', index: 3 }, rev: 'x' },
      { t: 'act', action: { type: 'cutForDeal', index: 3 }, rev: 10_000 },
      { t: 'emote', seat: 0, emote: 'gg' }, { t: 'emote', seat: 1, emote: '<script>' },
      { t: 'ready', ready: 'yes' }, { t: 'view', view: {} }, { t: 'end', record: {} },
      { t: 'hello', protocol: PROTOCOL, profile: { id: '../../etc', name: 'x', avatar: '' } },
      { t: 'hello', protocol: PROTOCOL, profile: { id: 'big', name: 'x', avatar: 'data:image/png;base64,' + 'A'.repeat(400_000) } },
      { t: 'act', action: { type: 'claim', cards: Array.from({ length: 5000 }, (_, i) => i % 52) }, rev: before.rev },
    ]
    for (const m of junk) net.inject(`game:${code}`, guestPeer, hostPeer, m)
    // A flood is cut off after the rate limit.
    for (let i = 0; i < 200; i++) net.inject(`game:${code}`, guestPeer, hostPeer, { t: 'ping' })
    await tick(500)
    const after = view(host)
    expect(after.rev).toBe(before.rev)
    expect(after.cuts).toEqual(before.cuts)
    expect(host.getSnapshot().emotes[0]).toBeNull()
    expect(host.getSnapshot().status).toBe('playing')

    // A stranger in the room, not seated, cannot act.
    const t = net.connect(`game:${code}`, null)
    await tick(50)
    t.send({ t: 'act', action: { type: 'cutForDeal', index: 4 }, rev: before.rev }, hostPeer)
    await tick(50)
    expect(view(host).rev).toBe(before.rev)

    // The real guest can, once; a duplicate is ignored.
    await tick(1_100)
    const waiting = view(guest).waitingFor.includes(1)
    expect(waiting).toBe(true)
    net.inject(`game:${code}`, guestPeer, hostPeer, { t: 'act', action: { type: 'cutForDeal', index: 5 }, rev: before.rev })
    net.inject(`game:${code}`, guestPeer, hostPeer, { t: 'act', action: { type: 'cutForDeal', index: 6 }, rev: before.rev })
    await tick(100)
    expect(view(host).rev).toBe(before.rev + 1)
    expect(view(host).cuts[1]).not.toBeNull()
  })

  it('re-sends an action whose message was lost, and it is applied once', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const guest = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await lobbyOf(host, [guest])
    host.start()
    await until(() => guest.getSnapshot().status === 'playing')
    let lost = 0
    net.drop = m => m.t === 'act' && lost++ === 0
    const rev = view(host).rev
    expect(guest.act(1, { type: 'cutForDeal', index: 7 })).toBeNull()
    expect(guest.act(1, { type: 'cutForDeal', index: 8 })).toBe('Waiting for the host')
    await tick(1_000)
    expect(view(host).rev).toBe(rev)
    await until(() => view(host).rev === rev + 1, 6_000)
    await tick(8_000)
    expect(view(host).rev).toBe(rev + 1)
    expect(net.log.filter(m => m.message.t === 'act').length).toBeGreaterThanOrEqual(1)
    expect(guest.act(1, { type: 'cutForDeal', index: 9 })).not.toBeNull()
  })

  it('a seat cannot be taken with the player id alone, in the lobby or mid-game', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const guest = joinSession(b.deps, code)
    await until(() => guest.getSnapshot().status === 'lobby')
    // Lobby: a second phone claims to be player2.
    const thief = phone(net, 2)
    const lobbyImpostor = joinSession(thief.deps, code)
    await until(() => lobbyImpostor.getSnapshot().status === 'failed')
    expect(lobbyImpostor.getSnapshot().error).toBe('taken')
    expect(host.getSnapshot().lobby!.seats.filter(s => s?.id === 'player2')).toHaveLength(1)
    expect(guest.getSnapshot().status).toBe('lobby')
    expect(guest.getSnapshot().mySeats).toEqual([1])

    const g3 = joinSession(c.deps, code)
    await lobbyOf(host, [guest, g3])
    host.start()
    const p = autoplay([host, guest, g3])
    await until(() => view(host).rev > 10)
    // Mid-game, while the real player is connected, and again while their link is lost.
    const midImpostor = joinSession(phone(net, 2).deps, code)
    await until(() => midImpostor.getSnapshot().status === 'failed')
    expect(midImpostor.getSnapshot().error).toBe('taken')
    p.stop()
    b.kill()
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    const takeover = joinSession(phone(net, 2).deps, code)
    await until(() => takeover.getSnapshot().status === 'failed')
    expect(takeover.getSnapshot().error).toBe('taken')
    expect(host.getSnapshot().links[1]).toBe('lost')
    // The real phone, after a reload, still gets back in.
    const back = resumeSaved(b.reload())!
    await until(() => back.getSnapshot().status === 'playing')
    expect(back.getSnapshot().mySeats).toEqual([1])
    expect(back.getSnapshot().code).toBe(code)

    // The token only ever went to the host, never to the other guest.
    const hostPeer = lobbyFrom(net)
    const withToken = net.log.filter(m => m.message.t === 'hello' && m.message.token)
    expect(withToken.length).toBeGreaterThan(0)
    for (const m of withToken) expect(m.to).toBe(hostPeer)
    // One token per room code on a phone, and different on another code.
    const tokens = JSON.parse(b.kv.getItem('cribbage.net.tokens')!)
    expect(Object.keys(tokens)).toEqual([code])
    const h2 = hostSession(phone(net, 5).deps, CONFIG2)
    const g2 = joinSession(b.deps, h2.getSnapshot().code!)
    await until(() => g2.getSnapshot().status === 'lobby')
    const both = JSON.parse(b.kv.getItem('cribbage.net.tokens')!)
    expect(both[code]).not.toBe(both[h2.getSnapshot().code!])
  })

  it('shows the room code in every status and a notice when the host rejects an action', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().code!
    expect(code).toBe(host.getSnapshot().lobby!.code)
    const guest = joinSession(b.deps, code.toLowerCase())
    expect(guest.getSnapshot()).toMatchObject({ status: 'connecting', code })
    await lobbyOf(host, [guest])
    expect(guest.getSnapshot().code).toBe(code)
    host.start()
    await until(() => guest.getSnapshot().status === 'playing')
    expect(guest.getSnapshot().code).toBe(code)
    expect(guest.getSnapshot().notice).toBeNull()
    expect(guest.act(1, { type: 'discard', cards: [0, 1] })).toBeNull()
    await until(() => guest.getSnapshot().notice !== null)
    expect(guest.getSnapshot().notice).toMatchObject({ text: 'rejected', n: 1 })
    expect(guest.act(1, { type: 'discard', cards: [0, 1] })).toBeNull()
    await until(() => guest.getSnapshot().notice?.n === 2)
    expect(guest.act(1, { type: 'cutForDeal', index: 4 })).toBeNull()
    await until(() => view(guest).cuts[1] !== null)
    expect(guest.getSnapshot().notice?.n).toBe(2)
    const local = createLocalSession({
      mode: 'local', config: CONFIG2, seats: [{ id: 'x', name: 'X', avatar: '', kind: 'human' }, { id: 'y', name: 'Y', avatar: '', kind: 'human' }],
      mySeats: [0, 1], onRecord: () => {}, storage: memoryKV(),
    })
    expect(local.getSnapshot().code).toBeNull()
    const lonely = joinSession(phone(net, 7).deps, 'BCDFG')
    await until(() => lonely.getSnapshot().status === 'failed', 25_000)
    expect(lonely.getSnapshot().code).toBe('BCDFG')
  })

  it('emotes reach the other phones', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    const g2 = joinSession(c.deps, code)
    await lobbyOf(host, [g1, g2])
    g1.emote(1, 'gg')
    await until(() => g2.getSnapshot().emotes[1]?.emote === 'gg')
    expect(host.getSnapshot().emotes[1]).toEqual({ emote: 'gg', n: 1 })
    host.emote(0, 'hello')
    await until(() => g1.getSnapshot().emotes[0]?.emote === 'hello')
  })

  it('changing the player count keeps seated players', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    host.addBot(1, 'hard')
    const g = joinSession(b.deps, code)
    await until(() => g.getSnapshot().status === 'lobby')
    expect(g.getSnapshot().mySeats).toEqual([2])
    host.setConfig(CONFIG2)
    await until(() => g.getSnapshot().lobby?.config.players === 2)
    expect(host.getSnapshot().lobby!.seats.map(s => s?.id)).toEqual(['player1', 'player2'])
    expect(g.getSnapshot().mySeats).toEqual([1])
    host.setConfig(CONFIG3)
    await until(() => g.getSnapshot().lobby?.config.players === 3)
    const g2 = joinSession(c.deps, code)
    await until(() => g2.getSnapshot().status === 'lobby')
    expect(g2.getSnapshot().mySeats).toEqual([2])
    // Back to 2 with two people seated: the later seat is asked to leave.
    host.setConfig(CONFIG2)
    await until(() => g2.getSnapshot().status === 'failed')
    expect(g2.getSnapshot().error).toBe('kicked')
    expect(g.getSnapshot().status).toBe('lobby')
  })

  it('reports no-host and blocked', async () => {
    const lonely = joinSession(phone(net, 2).deps, 'BCDFG')
    await until(() => lonely.getSnapshot().status === 'failed', 25_000)
    expect(lonely.getSnapshot().error).toBe('no-host')

    const a = phone(net, 1)
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    net.blockedRooms.add(`game:${code}`)
    const g = joinSession(phone(net, 3).deps, code)
    await until(() => g.getSnapshot().status === 'failed', 25_000)
    expect(g.getSnapshot().error).toBe('blocked')
  })

  it('picks a new code if another host already answers on it', async () => {
    const a = phone(net, 1)
    const first = hostSession(a.deps, CONFIG2)
    const code = first.getSnapshot().lobby!.code
    await tick(1_000)
    // Force the next host onto the same code by hosting in the same room through a fake.
    let used = false
    const b = phone(net, 2)
    b.deps.connect = (room, turn) => {
      if (!used) {
        used = true
        return net.connect(`game:${code}`, turn)
      }
      return net.connect(room, turn)
    }
    const second = hostSession(b.deps, CONFIG2)
    const initial = second.getSnapshot().lobby!.code
    await until(() => second.getSnapshot().lobby!.code !== initial, 5_000)
    // The second host saw the first answer, so it moved; the first host was not disturbed.
    expect(first.getSnapshot().lobby!.seats[1]).toBeNull()
    expect(first.getSnapshot().lobby!.code).toBe(code)
    expect(net.log.some(m => m.message.t === 'refuse' && m.message.error === 'full')).toBe(true)
  })

  it('a guest leaving the lobby frees its seat', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const g = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await until(() => host.getSnapshot().lobby!.seats[1] !== null)
    g.leave()
    await until(() => host.getSnapshot().lobby!.seats[1] === null)
  })

  it('snapshots stay the same object until something changes', async () => {
    const a = phone(net, 1)
    const host = hostSession(a.deps, CONFIG2)
    const s1 = host.getSnapshot()
    await tick(3_000)
    expect(host.getSnapshot()).toBe(s1)
    let calls = 0
    host.subscribe(() => calls++)
    host.addBot(1, 'easy')
    expect(calls).toBe(1)
    expect(host.getSnapshot()).not.toBe(s1)
    expect(s1.lobby!.seats[1]).toBeNull()
  })
})
