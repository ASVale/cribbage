import { describe, expect, it, vi } from 'vitest'
import { openLater } from './transport'
import type { Transport, WireMessage } from './types'

/** A room that records what was asked of it. */
function fakeRoom() {
  const on: Record<string, (...a: never[]) => void> = {}
  const sent: WireMessage[] = []
  const t: Transport = {
    selfId: 'me', send: m => { sent.push(m) }, close: vi.fn(),
    onMessage: h => { on.message = h as never }, onPeerJoin: h => { on.join = h as never },
    onPeerLeave: h => { on.leave = h as never }, onBlocked: h => { on.blocked = h as never },
  }
  return { t, on, sent }
}
const ready: WireMessage = { t: 'ready', ready: true }

describe('opening a room while the online code is still loading', () => {
  it('passes on handlers set before and after the room opens', async () => {
    const room = fakeRoom()
    const t = openLater('game:BCDFG', null, () => Promise.resolve({ openRoom: () => room.t }))
    const joined = vi.fn(), left = vi.fn()
    t.onPeerJoin(joined)
    t.send(ready)   // nobody there yet
    await vi.waitFor(() => expect(room.on.join).toBeDefined())
    t.onPeerLeave(left)
    room.on.join('p1' as never, 'u1' as never)
    room.on.leave('p1' as never)
    expect(joined).toHaveBeenCalledWith('p1', 'u1')
    expect(left).toHaveBeenCalledWith('p1')
    t.send(ready)
    expect(room.sent).toEqual([ready])
    t.close()
    expect(room.t.close).toHaveBeenCalledOnce()
  })

  it('never opens a room that was closed first', async () => {
    const openRoom = vi.fn()
    const t = openLater('game:BCDFG', null, async () => ({ openRoom }))
    t.close()
    await new Promise(r => setTimeout(r, 20))
    expect(openRoom).not.toHaveBeenCalled()
  })

  it('tries once more, then reports a blocked network', async () => {
    vi.useFakeTimers()
    const load = vi.fn(() => Promise.reject(new Error('offline')))
    const blocked = vi.fn()
    openLater('game:BCDFG', null, load).onBlocked(blocked)
    await vi.advanceTimersByTimeAsync(1000)
    expect(blocked).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    vi.useRealTimers()
    expect(load).toHaveBeenCalledTimes(2)
    expect(blocked).toHaveBeenCalledOnce()
  })
})

const lib = vi.hoisted(() => ({ joins: [] as string[], leaves: [] as (() => void)[] }))
vi.mock('trystero', () => ({
  joinRoom: (_config: unknown, id: string) => {
    lib.joins.push(id)
    return {
      makeAction: () => ({ send: () => Promise.resolve(), onMessage: () => {} }),
      onError: () => {}, onPeerJoin: () => {}, onPeerLeave: () => {},
      leave: () => new Promise<void>(r => lib.leaves.push(r)),
    }
  },
}))

describe('joining a room this page is still leaving', () => {
  it('waits for the leave to finish, and only for that room', async () => {
    const { openRoom } = await import('./room')
    const first = openRoom('game:BCDFG', null)
    expect(lib.joins).toEqual(['crib-game:BCDFG'])
    first.close()
    // Try again straight away: the old room is not gone yet, so nothing is joined.
    const again = openRoom('game:BCDFG', null)
    openRoom('game:QRTVW', null)
    expect(lib.joins).toEqual(['crib-game:BCDFG', 'crib-game:QRTVW'])
    lib.leaves[0]()
    await vi.waitFor(() => expect(lib.joins).toEqual(['crib-game:BCDFG', 'crib-game:QRTVW', 'crib-game:BCDFG']))
    // Once it is gone, the next join is immediate.
    again.close()
    lib.leaves[1]()
    await new Promise(r => setTimeout(r, 0))
    openRoom('game:BCDFG', null)
    expect(lib.joins).toHaveLength(4)
  })
})
