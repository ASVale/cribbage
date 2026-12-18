import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryNet, type MemoryNet } from './memory'
import { hostSession, joinSession, resumeSaved } from './session'
import { autoplay, CONFIG2, CONFIG3, finished, lobbyOf, phone, tick, until, view } from './testkit'
import type { GameSession } from './types'

/**
 * A phone changing network (mobile data to Wi-Fi), going offline, or on a poor connection, mid game.
 * `offline` kills the phone's connections without any leave event, the hardest case: nothing says they are gone.
 */

let net: MemoryNet

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

async function twoPlayers() {
  const [a, b] = [phone(net, 1), phone(net, 2)]
  const host = hostSession(a.deps, CONFIG2)
  const guest = joinSession(b.deps, host.getSnapshot().lobby!.code)
  await lobbyOf(host, [guest])
  host.start()
  await until(() => guest.getSnapshot().status === 'playing')
  return { a, b, host, guest }
}

const status = (s: GameSession) => s.getSnapshot().status

describe('network changes mid game', () => {
  it('a guest that swaps network carries on, and the game ends in step', async () => {
    const { a, b, host, guest } = await twoPlayers()
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 15)
    b.offline(true)
    await tick(3_000)
    b.offline(false)
    await until(() => status(guest) === 'reconnecting', 20_000)
    await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 60_000)
    await until(finished(host, guest), 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(view(guest).scores).toEqual(view(host).scores)
    expect([a.records.length, b.records.length]).toEqual([1, 1])
  })

  it('a host that swaps network keeps the game, and its guest waits and comes back', async () => {
    const { a, b, host, guest } = await twoPlayers()
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 15)
    a.offline(true)
    await tick(3_000)
    a.offline(false)
    await until(() => status(guest) === 'reconnecting', 20_000)
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 90_000)
    await until(finished(host, guest), 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(view(guest).scores).toEqual(view(host).scores)
    expect([a.records.length, b.records.length]).toEqual([1, 1])
  })

  it('an action made while the link is dead is applied exactly once, even if the host moved first', async () => {
    const { b, host, guest } = await twoPlayers()
    const p = autoplay([host, guest], v => v.phase === 'discard')
    await until(() => view(host).phase === 'discard' && view(guest).phase === 'discard')
    p.stop()
    await tick(200)
    const rev = view(host).rev
    // The guest's network goes; nothing has noticed yet when the guest throws to the crib.
    b.offline(true)
    const g = view(guest)
    expect(guest.act(1, { type: 'discard', cards: g.hand.slice(0, 2) })).toBeNull()
    await tick(500)
    // Meanwhile the host throws too.
    const h = view(host)
    expect(host.act(0, { type: 'discard', cards: h.hand.slice(0, 2) })).toBeNull()
    expect(view(host).rev).toBe(rev + 1)
    await tick(4_000)
    b.offline(false)
    await until(() => view(host).phase !== 'discard', 60_000)
    await until(() => status(guest) === 'playing' && view(guest).phase !== 'discard', 30_000)
    await tick(10_000)
    expect(view(host).rev).toBe(rev + 2)
    expect(view(guest).hand).toHaveLength(4)
    expect(guest.getSnapshot().notice).toBeNull()
    // Nothing is left waiting: the guest can act again when its turn comes.
    const q = autoplay([host, guest])
    await until(() => view(host).rev > rev + 8)
    q.stop()
    expect(q.errors).toEqual([])
  })

  it('an action whose reply was lost is not sent twice into the game', async () => {
    const { host, guest } = await twoPlayers()
    const p = autoplay([host, guest], v => v.phase === 'discard')
    await until(() => view(host).phase === 'discard' && view(guest).phase === 'discard')
    p.stop()
    await tick(200)
    const rev = view(host).rev
    // Every view to the guest is lost for a while: the host takes the throw but the guest cannot see it.
    let deaf = true
    net.drop = m => deaf && m.t === 'view'
    expect(guest.act(1, { type: 'discard', cards: view(guest).hand.slice(0, 2) })).toBeNull()
    await tick(200)
    expect(view(host).rev).toBe(rev + 1)
    expect(host.act(0, { type: 'discard', cards: view(host).hand.slice(0, 2) })).toBeNull()
    // The guest resends; the host knows it already has that throw.
    await tick(7_000)
    deaf = false
    host.emote(0, 'hello')
    await tick(4_000)
    expect(view(host).rev).toBe(rev + 2)
    expect(net.log.filter(m => m.message.t === 'act').length).toBeGreaterThan(1)
    expect(net.log.some(m => m.message.t === 'nack')).toBe(false)
  })

  it('survives two minutes offline, on either phone', async () => {
    const { a, b, host, guest } = await twoPlayers()
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 15)
    b.offline(true)
    await tick(120_000)
    expect(status(guest)).toBe('reconnecting')
    expect(host.getSnapshot().links[1]).toBe('lost')
    b.offline(false)
    await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 60_000)
    const rev = view(host).rev
    await until(() => view(host).rev > rev + 5)
    a.offline(true)
    await tick(120_000)
    expect(status(guest)).toBe('reconnecting')
    a.offline(false)
    await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 90_000)
    await until(finished(host, guest), 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(view(guest).scores).toEqual(view(host).scores)
    expect(b.records).toHaveLength(1)
  })

  it('a host that keeps swapping network on a slow, jittery link still gets the game played', async () => {
    net.delay = () => 30 + Math.floor(Math.random() * 1_500)
    const { a, host, guest } = await twoPlayers()
    const p = autoplay([host, guest])
    for (let i = 0; i < 3; i++) {
      const rev = view(host).rev
      await until(() => view(host).rev > rev + 10, 120_000)
      a.offline(true)
      await tick(1_000 + i * 4_000)
      a.offline(false)
      await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 120_000)
    }
    await until(finished(host, guest), 600_000)
    await until(() => view(guest).phase === 'gameOver')
    p.stop()
    expect(p.errors).toEqual([])
    expect(view(guest).scores).toEqual(view(host).scores)
  })

  it('with three players, when one drops the other two are told and can wait, then all carry on', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    const g2 = joinSession(c.deps, code)
    await lobbyOf(host, [g1, g2])
    host.start()
    const p = autoplay([host, g1, g2])
    await until(() => view(host).rev > 15)
    c.offline(true)
    await until(() => host.getSnapshot().links[2] === 'lost', 20_000)
    await until(() => g1.getSnapshot().links[2] === 'lost', 5_000)
    expect(status(g1)).toBe('playing')
    expect(host.getSnapshot().links[1]).toBe('ok')
    await tick(20_000)
    expect(status(host)).toBe('playing')
    expect(status(g1)).toBe('playing')
    c.offline(false)
    await until(() => status(g2) === 'playing' && host.getSnapshot().links[2] === 'ok', 60_000)
    await until(() => g1.getSnapshot().links[2] === 'ok')
    await until(finished(host, g1, g2), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(view(g1).scores).toEqual(view(host).scores)
    expect(view(g2).scores).toEqual(view(host).scores)
  })

  it('with three players, a host that swaps network gets both guests back', async () => {
    const [a, b, c] = [phone(net, 1), phone(net, 2), phone(net, 3)]
    const host = hostSession(a.deps, CONFIG3)
    const code = host.getSnapshot().lobby!.code
    const g1 = joinSession(b.deps, code)
    const g2 = joinSession(c.deps, code)
    await lobbyOf(host, [g1, g2])
    host.start()
    const p = autoplay([host, g1, g2])
    await until(() => view(host).rev > 15)
    a.offline(true)
    await tick(5_000)
    a.offline(false)
    await until(() => [g1, g2].every(g => status(g) === 'reconnecting'), 20_000)
    await until(() => [g1, g2].every(g => status(g) === 'playing') && host.getSnapshot().links.every(l => l === 'ok'), 90_000)
    await until(finished(host, g1, g2), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
  })

  it('a host whose phone changes network in the lobby keeps its guest', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const host = hostSession(a.deps, CONFIG2)
    const guest = joinSession(b.deps, host.getSnapshot().lobby!.code)
    await lobbyOf(host, [guest])
    a.offline(true)
    await tick(5_000)
    a.offline(false)
    await until(() => host.getSnapshot().lobby!.seats[1] === null, 30_000)
    await until(() => host.getSnapshot().lobby!.seats[1]?.id === 'player2' && host.getSnapshot().links[1] === 'ok', 90_000)
    expect(status(guest)).toBe('lobby')
    guest.setReady(true)
    await until(() => host.getSnapshot().lobby!.ready.every(Boolean))
    host.start()
    await until(() => status(guest) === 'playing')
  })

  it('a stranger with the same player id still cannot take the seat while its owner is away', async () => {
    const { b, host, guest } = await twoPlayers()
    const code = host.getSnapshot().code!
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 10)
    p.stop()
    b.offline(true)
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    const thief = joinSession(phone(net, 2).deps, code)
    await until(() => status(thief) === 'failed', 30_000)
    expect(thief.getSnapshot().error).toBe('taken')
    expect(thief.getSnapshot().views).toEqual({})
    b.offline(false)
    await until(() => status(guest) === 'playing' && host.getSnapshot().links[1] === 'ok', 60_000)
    expect(guest.getSnapshot().mySeats).toEqual([1])
  })

  it('a guest that reloads while its network is down gets back in once it returns', async () => {
    const { b, host, guest } = await twoPlayers()
    const p = autoplay([host, guest])
    await until(() => view(host).rev > 10)
    p.stop()
    b.offline(true)
    const again = resumeSaved(b.reload())!
    await tick(5_000)
    b.offline(false)
    await until(() => status(again) === 'playing', 30_000)
    expect(again.getSnapshot().mySeats).toEqual([1])
  })
})
