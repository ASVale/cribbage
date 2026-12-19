import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryNet, type MemoryNet } from './memory'
import { hostSession, joinSession } from './session'
import { autoplay, CONFIG2, CONFIG3, finished, phone, tick, until, view } from './testkit'
import type { GameSession } from './types'

// The room before a game: who gets a seat after the host takes someone out, and starting with two or three.

let net: MemoryNet
beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

const seats = (s: GameSession) => s.getSnapshot().lobby!.seats.map(x => x?.id ?? null)
const inLobby = (s: GameSession) => s.getSnapshot().status === 'lobby'

describe('taking someone out of the room', () => {
  it('a phone that was out of reach when it was removed does not walk back in, and the seat goes to the next person', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    b.offline(true)
    await tick(8_000)
    host.removeSeat(1)
    expect(seats(host)).toEqual(['player1', null])
    // Its network comes back: it never heard it was removed, and asks for its seat again by itself.
    b.offline(false)
    await until(() => g1.getSnapshot().status === 'failed', 60_000)
    expect(g1.getSnapshot().error).toBe('kicked')
    expect(seats(host)).toEqual(['player1', null])
    const g2 = joinSession(c.deps, code)
    await until(() => inLobby(g2))
    expect(seats(host)).toEqual(['player1', 'player3'])
  })

  it('being removed is not a ban: the same person can ask to join again and is let in', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    host.removeSeat(1)
    await until(() => g1.getSnapshot().status === 'failed')
    expect(g1.getSnapshot().error).toBe('kicked')
    const again = joinSession(b.deps, code)
    await until(() => inLobby(again))
    expect(seats(host)).toEqual(['player1', 'player2'])
    // And having been let back in, a dropped connection gets its seat back like anyone else's.
    b.offline(true)
    await tick(3_000)
    b.offline(false)
    await tick(40_000)
    expect(again.getSnapshot().status).toBe('lobby')
    expect(seats(host)).toEqual(['player1', 'player2'])
  })

  it('someone turned away from a full room gets in when they ask again after a seat is freed', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    const early = joinSession(c.deps, code)
    await until(() => early.getSnapshot().status === 'failed')
    expect(early.getSnapshot().error).toBe('full')
    host.removeSeat(1)
    const g2 = joinSession(c.deps, code)
    await until(() => inLobby(g2))
    expect(seats(host)).toEqual(['player1', 'player3'])
  })
})

describe('starting with two or three', () => {
  it('nobody else in the room: the game does not start', async () => {
    const a = phone(net, 1)
    const host = hostSession(a.deps, CONFIG3)
    await until(() => inLobby(host))
    host.start()
    await tick(500)
    expect(host.getSnapshot().status).toBe('lobby')
  })

  it('two in a room for three: the open seat closes and they play a two-player game to the end', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    const g2 = joinSession(c.deps, code)
    await until(() => inLobby(g2))
    // The first guest goes, so the one who stays sits in the third seat with the second one open.
    g1.leave()
    await until(() => seats(host)[1] === null)
    expect(seats(host)).toEqual(['player1', null, 'player3'])
    host.start()                              // the guest is not ready yet
    await tick(300)
    expect(host.getSnapshot().status).toBe('lobby')
    g2.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready[2])
    host.start()
    await until(() => host.getSnapshot().status === 'playing' && g2.getSnapshot().status === 'playing')
    expect(view(host).seats.map(s => s.id)).toEqual(['player1', 'player3'])
    expect(view(host).config.players).toBe(2)
    expect(g2.getSnapshot().mySeats).toEqual([1])
    const p = autoplay([host, g2])
    await until(finished(host, g2), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect([a, c].map(x => x.records.length)).toEqual([1, 1])
    expect(c.records[0].mySeat).toBe(1)
  })

  it('three in the room: a three-player game', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    const g2 = joinSession(c.deps, code)
    await until(() => inLobby(g2))
    g1.setReady(true)
    g2.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready.every(Boolean))
    host.start()
    await until(() => host.getSnapshot().status === 'playing')
    expect(view(host).config.players).toBe(3)
  })

  it('a computer player in the second seat and nobody in the third: two players', async () => {
    const a = phone(net, 1)
    const host = hostSession(a.deps, CONFIG3)
    await until(() => inLobby(host))
    host.addBot(2, 'easy')
    host.start()
    await until(() => host.getSnapshot().status === 'playing')
    expect(view(host).seats.map(s => s.kind)).toEqual(['human', 'bot'])
  })
})
