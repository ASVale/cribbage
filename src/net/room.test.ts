import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryNet, type MemoryNet } from './memory'
import { hostSession, joinSession } from './session'
import { autoplay, CONFIG2, CONFIG3, finished, phone, tick, until, view } from './testkit'
import type { ShuffleStyle } from '../engine/types'
import type { GameSession } from './types'
import { cleanSeat } from './validate'

// The room before a game: who gets a seat after the host takes someone out, starting with two or three, and whose shuffle is shown.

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

describe('whose shuffle the others watch', () => {
  const shuffles = (seats: ({ shuffle?: ShuffleStyle } | null)[]) => seats.map(x => x?.shuffle ?? null)
  const inRoom = (s: GameSession) => shuffles(s.getSnapshot().lobby!.seats)
  const inGame = (s: GameSession) => shuffles(view(s).seats)

  it('each phone is told the shuffle every player chose, in the room and in the game; a phone that says nothing has none', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    a.deps.shuffle = () => 'bridge'
    b.deps.shuffle = () => 'wash'
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    const g2 = joinSession(c.deps, code)             // an older phone: it sends no shuffle
    await until(() => inLobby(g2))
    await until(() => g1.getSnapshot().lobby!.seats[2] !== null)
    for (const s of [host, g1, g2]) expect(inRoom(s)).toEqual(['bridge', 'wash', null])
    g1.setReady(true)
    g2.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready.every(Boolean))
    host.start()
    await until(() => [host, g1, g2].every(s => s.getSnapshot().status === 'playing'))
    for (const s of [host, g1, g2]) expect(inGame(s)).toEqual(['bridge', 'wash', null])
  })

  it('a shuffle changed after joining reaches the others, in the room and in the middle of a game, from a guest and from the host', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    let mine: ShuffleStyle = 'riffle'
    let theirs: ShuffleStyle = 'riffle'
    a.deps.shuffle = () => mine
    b.deps.shuffle = () => theirs
    const host = hostSession(a.deps, CONFIG2)
    const g1 = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await until(() => inLobby(g1))
    expect(inRoom(g1)).toEqual(['riffle', 'riffle'])
    theirs = 'overhand'
    await until(() => inRoom(host)[1] === 'overhand')
    mine = 'wash'
    await until(() => inRoom(g1)[0] === 'wash')
    g1.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready[1])
    host.start()
    await until(() => [host, g1].every(s => s.getSnapshot().status === 'playing'))
    expect(inGame(g1)).toEqual(['wash', 'overhand'])
    const rev = view(g1).rev
    theirs = 'bridge'
    await until(() => inGame(host)[1] === 'bridge')
    mine = 'overhand'
    await until(() => inGame(g1)[0] === 'overhand')
    expect(inGame(g1)).toEqual(['overhand', 'bridge'])
    // It is not a move in the game: nothing else about the game changed.
    expect(view(g1).rev).toBe(rev)
    // And the game still plays to the end.
    const p = autoplay([host, g1])
    await until(finished(host, g1), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
  })

  it('a phone that reloads in the middle of a game comes back with the shuffle it has now', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    a.deps.shuffle = () => 'riffle'
    b.deps.shuffle = () => 'riffle'
    const host = hostSession(a.deps, CONFIG2)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    await until(() => inLobby(g1))
    g1.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready[1])
    host.start()
    await until(() => [host, g1].every(s => s.getSnapshot().status === 'playing'))
    const again = b.reload()
    again.shuffle = () => 'wash'
    const back = joinSession(again, code)
    await until(() => back.getSnapshot().status === 'playing')
    await until(() => inGame(host)[1] === 'wash')
    expect(inGame(back)).toEqual(['riffle', 'wash'])
  })

  it('only a known shuffle is taken from another phone, and never one for a computer player', () => {
    const seat = { id: 'player2', name: 'Player 2', avatar: 'preset:fox' }
    expect(cleanSeat({ ...seat, kind: 'human', shuffle: 'wash' })?.shuffle).toBe('wash')
    expect(cleanSeat({ ...seat, kind: 'human', shuffle: 'spin' })).toEqual({ ...seat, kind: 'human' })
    expect(cleanSeat({ ...seat, kind: 'human', shuffle: { toString: () => 'wash' } })).toEqual({ ...seat, kind: 'human' })
    expect(cleanSeat({ ...seat, kind: 'bot', botLevel: 'easy', shuffle: 'wash' })).toEqual({ ...seat, kind: 'bot', botLevel: 'easy' })
  })
})
