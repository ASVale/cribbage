import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openInbox, sendInvite, setInGame, type Invite } from './invites'
import { memoryNet, type MemoryNet } from './memory'
import { memoryKV, type NetDeps } from './session'

let net: MemoryNet
const me = { id: 'friendA', name: 'Ann', avatar: 'preset:owl' }
const them = { id: 'friendB', name: 'Bo', avatar: 'preset:fox' }
/** How Ann has Bo saved in her friends list. */
const stored = { id: 'friendB', name: 'Bo from work', avatar: 'preset:crown' }
const friend = (id: string) => (id === stored.id ? stored : null)
const deps = (): NetDeps => ({
  profile: them, turn: null, dailyPicks: () => ({}), onPeer: () => {}, onRecord: () => {}, connect: net.connect, storage: memoryKV(),
})

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => vi.useRealTimers())

describe('invites', () => {
  it('delivers an invite and the reply', async () => {
    const got: Invite[] = []
    const close = openInbox(me, null, i => got.push(i), { friend, connect: net.connect })
    const answer = sendInvite(deps(), me.id, 'bcdfg', { players: 3, target: 121, scoring: 'warn' })
    await vi.advanceTimersByTimeAsync(100)
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ from: stored, code: 'BCDFG', players: 3, target: 121 })
    got[0].reply(true)
    got[0].reply(false)
    await vi.advanceTimersByTimeAsync(100)
    await expect(answer).resolves.toBe('accepted')
    close()
    expect(net.peers('inbox:friendA')).toEqual([])
  })

  it('times out with no answer, and declines', async () => {
    const none = sendInvite(deps(), 'nobody', 'BCDFG', { players: 2, target: 121, scoring: 'warn' }, 5_000)
    await vi.advanceTimersByTimeAsync(5_100)
    await expect(none).resolves.toBe('no-answer')
    const close = openInbox(me, null, i => i.reply(false), { friend, connect: net.connect })
    const no = sendInvite(deps(), me.id, 'BCDFG', { players: 2, target: 121, scoring: 'warn' })
    await vi.advanceTimersByTimeAsync(100)
    await expect(no).resolves.toBe('declined')
    close()
  })

  it('ignores bad and repeated invites', async () => {
    const got: Invite[] = []
    const close = openInbox(me, null, i => got.push(i), { friend, connect: net.connect })
    const t = net.connect('inbox:friendA', null)
    const target = net.peers('inbox:friendA')[0]
    const bad: unknown[] = [
      { t: 'invite', from: them, code: 'AEIOU', players: 2, target: 121 },
      { t: 'invite', from: them, code: 'BCDFG', players: 7, target: 121 },
      { t: 'invite', from: them, code: 'BCDFG', players: 1, target: 121 },
      { t: 'invite', from: them, code: 'BCDFG', players: 4.5, target: 121 },
      { t: 'invite', from: { id: 'x', name: '', avatar: '' }, code: 'BCDFG', players: 2, target: 121 },
      { t: 'invite', from: me, code: 'BCDFG', players: 2, target: 121 },
      { t: 'invite', from: them, code: 'BCDFG', players: 2, target: 61, extra: 'x'.repeat(100_000) },
      // Not a friend, however it presents itself.
      { t: 'invite', from: { id: 'stranger', name: 'Bo', avatar: 'preset:fox' }, code: 'BCDFG', players: 2, target: 61 },
      'invite', null,
    ]
    for (const m of bad) net.inject('inbox:friendA', t.selfId, target, m)
    await vi.advanceTimersByTimeAsync(50)
    expect(got).toHaveLength(0)
    for (let i = 0; i < 10; i++) net.inject('inbox:friendA', t.selfId, target, { t: 'invite', from: them, code: 'BCDFG', players: 2, target: 61 })
    await vi.advanceTimersByTimeAsync(50)
    expect(got).toHaveLength(1)
    expect(got[0].from).toEqual(stored)
    close()
  })

  it('closes the inbox during an online game and reopens after', async () => {
    const close = openInbox(me, null, () => {}, { friend, connect: net.connect })
    expect(net.peers('inbox:friendA')).toHaveLength(1)
    setInGame(true)
    expect(net.peers('inbox:friendA')).toHaveLength(0)
    setInGame(false)
    expect(net.peers('inbox:friendA')).toHaveLength(1)
    close()
    expect(net.peers('inbox:friendA')).toHaveLength(0)
  })
})
