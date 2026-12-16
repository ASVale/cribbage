// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { memoryNet, type MemoryNet } from './memory'
import { hostSession, joinSession, memoryKV, memoryLock, type NetDeps } from './session'

let net: MemoryNet
const deps = (n: number, ids: string[]): NetDeps => ({
  profile: { id: `p${n}`, name: `P${n}`, avatar: '' }, turn: null, dailyPicks: () => ({}), onPeer: () => {}, onRecord: () => {},
  connect: (room, turn) => {
    const t = net.device(`device${n}`)(room, turn)
    ids.push(t.selfId)
    return t
  },
  storage: memoryKV(),
  lock: memoryLock(),
})

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => vi.useRealTimers())

it('checks the link as soon as the phone wakes, and reconnects if it is dead', async () => {
  const hostIds: string[] = []
  const guestIds: string[] = []
  const host = hostSession(deps(1, hostIds), { players: 2, target: 121, scoring: 'warn' })
  const guest = joinSession(deps(2, guestIds), host.getSnapshot().lobby!.code)
  await vi.advanceTimersByTimeAsync(200)
  expect(guest.getSnapshot().status).toBe('lobby')
  // The guest's connection died while the screen was off; no event said so.
  net.silence(guestIds[0], true)
  await vi.advanceTimersByTimeAsync(2_000)
  expect(guest.getSnapshot().status).toBe('lobby')
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(4_500)
  expect(guestIds.length).toBeGreaterThan(1)
  expect(guest.getSnapshot().status).toBe('lobby')
  expect(host.getSnapshot().lobby!.seats[1]?.id).toBe('p2')
  expect(net.log.some(m => m.from === guestIds[guestIds.length - 1] && m.message.t === 'hello')).toBe(true)
})
