import { beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'cribbage.crown.v1'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => { data[k] = v },
    removeItem: (k: string) => { delete data[k] },
  }
}

async function load(initial: Record<string, string> = {}) {
  vi.resetModules()
  const storage = fakeStorage(initial)
  vi.stubGlobal('localStorage', storage)
  return { storage, ...(await import('./crown')) }
}

describe('crown', () => {
  beforeEach(() => { vi.unstubAllGlobals() })

  it('round trips through storage and keeps the same object', async () => {
    const m = await load()
    expect(m.getCrown()).toBeNull()
    const c = { id: 'p1', gameId: 'g1', at: 100 }
    m.setCrown(c)
    expect(m.getCrown()).toBe(c)
    expect(JSON.parse(m.storage.data[KEY])).toEqual(c)
    const again = await load({ [KEY]: JSON.stringify(c) })
    expect(again.getCrown()).toEqual(c)
    expect(again.getCrown()).toBe(again.getCrown())
    m.setCrown(null)
    expect(m.getCrown()).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('treats anything malformed as no crown', async () => {
    for (const raw of ['{', 'null', '5', '"x"', '{}', '{"id":1,"gameId":"g","at":1}', '{"id":"a","gameId":"g","at":"1"}']) {
      const m = await load({ [KEY]: raw })
      expect(m.getCrown()).toBeNull()
    }
  })

  it('survives storage that throws', async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
      removeItem: () => { throw new Error('blocked') },
    })
    const m = await import('./crown')
    expect(m.getCrown()).toBeNull()
    const c = { id: 'p', gameId: 'g', at: 1 }
    m.setCrown(c)
    expect(m.getCrown()).toBe(c)
  })

  it('tells subscribers, until they leave', async () => {
    const m = await load()
    const fn = vi.fn()
    const off = m.subscribeCrown(fn)
    m.setCrown({ id: 'p', gameId: 'g', at: 1 })
    m.setCrown(null)
    expect(fn).toHaveBeenCalledTimes(2)
    off()
    m.setCrown({ id: 'p', gameId: 'g', at: 2 })
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('picks a stable seat in range', async () => {
    const m = await load()
    for (const seats of [2, 3]) {
      const seen = new Set<number>()
      for (let i = 0; i < 60; i++) {
        const n = m.crownSeat(`game-${i}`, seats)
        expect(n).toBeGreaterThanOrEqual(0)
        expect(n).toBeLessThan(seats)
        expect(m.crownSeat(`game-${i}`, seats)).toBe(n)
        seen.add(n)
      }
      expect(seen.size).toBe(seats)
    }
  })

  it('is spent once a later game has ended', async () => {
    const m = await load()
    const c = { id: 'p', gameId: 'g1', at: 100 }
    expect(m.crownSpent(c, { id: 'g1', startedAt: 50 })).toBe(false)
    expect(m.crownSpent(c, { id: 'g1', startedAt: 200 })).toBe(false)
    expect(m.crownSpent(c, { id: 'g2', startedAt: 50 })).toBe(false)
    expect(m.crownSpent(c, { id: 'g2', startedAt: 100 })).toBe(true)
    expect(m.crownSpent(c, { id: 'g2', startedAt: 500 })).toBe(true)
  })
})
