import { describe, expect, it } from 'vitest'
import type { DealRecord, GameRecord } from '../engine/types'
import { game, human, bot, hp, NOW } from './fixtures'
import { compactRecord } from './persist'
import { computeStats } from './stats'

/** Uses the real discard analysis: dropping other seats' cards must not move a single figure. */

let seed = 12345
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32

function realDeal(n: 2 | 3, dealer: number): DealRecord {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const per = n === 2 ? 6 : 5
  const dealt = Array.from({ length: n }, (_, s) => deck.slice(s * per, (s + 1) * per))
  const thrown = dealt.map(h => (n === 2 ? [h[Math.floor(rnd() * 3)], h[3 + Math.floor(rnd() * 3)]] : [h[Math.floor(rnd() * 5)]]))
  return {
    dealer, dealt, thrown, cribExtra: n === 3 ? deck[40] : null, starter: deck[45],
    pegged: new Array(n).fill(0).map(() => Math.floor(rnd() * 8)), pegMissed: new Array(n).fill(1),
    heels: rnd() < 0.1, hands: new Array(n).fill(0).map(() => hp(10, 8)), crib: hp(6, 5),
    muggins: new Array(n).fill(0).map(() => Math.floor(rnd() * 3)), scoresAfter: new Array(n).fill(20),
  }
}

describe('compaction with the real discard analysis', () => {
  const two = (id: string, my: number): GameRecord => game({
    id, endedAt: NOW, mySeat: my, seats: my === 0 ? [human('me', 'Me'), bot('b', 'Bot')] : [bot('b', 'Bot'), human('me', 'Me')],
    scores: [121, 90], winner: 0, history: Array.from({ length: 4 }, (_, k) => realDeal(2, k % 2)),
  })
  const three = (id: string): GameRecord => game({
    id, endedAt: NOW, mySeat: 1, seats: [bot('a', 'A'), human('me', 'Me'), bot('b', 'B')],
    scores: [100, 121, 80], winner: 1, history: Array.from({ length: 3 }, (_, k) => realDeal(3, k % 3)),
  })

  it('gives identical statistics, including discard figures', () => {
    const full = [two('a', 0), two('b', 1), three('c')]
    const small = full.map(r => ({ ...compactRecord(r), id: 'compact-' + r.id })) // new ids so the cache cannot hide a difference
    const f = { mode: 'all', players: 'all', days: 'all' } as const
    const a = computeStats(full, f, NOW)
    const b = computeStats(small, f, NOW)
    expect(a.discardLoss).not.toBeNull()
    expect(b).toEqual(a)
    const once = compactRecord(full[0])
    expect(compactRecord(once)).toBe(once) // idempotent
    expect(small[0].history[0].dealt[1]).toEqual([])
  })
})

describe('fields added later', () => {
  it('keeps mugginsFrom through compacting and storage, and reads records without it', async () => {
    const { compactRecord, readRecord, serialize, readData, emptyData } = await import('./persist')
    const { deal, game, hp, human } = await import('./fixtures')
    const d = { ...deal(2, { dealer: 0, hands: [hp(4, 2), hp(3, 3)], crib: hp(2, 2), pegged: [1, 1], muggins: [0, 2] }), mugginsFrom: [2, 0] }
    const r = game({ id: 'x', endedAt: 1_800_000_000_000, seats: [human('me', 'Me'), human('o', 'Ann')], mySeat: 0, scores: [100, 121], winner: 1, history: [d] })
    expect(readRecord(JSON.parse(JSON.stringify(r))).history[0].mugginsFrom).toEqual([2, 0])
    const stored = readData(JSON.parse(serialize({ ...emptyData(), records: [compactRecord(r)] })))
    expect(stored.records[0].history[0].mugginsFrom).toEqual([2, 0])
    const { mugginsFrom: _, ...old } = d
    const plain = readData(JSON.parse(serialize({ ...emptyData(), records: [compactRecord({ ...r, id: 'y', history: [old] })] })))
    expect(plain.records[0].history[0].mugginsFrom).toBeUndefined()
  })
  it('reads daily results with and without playedOn', async () => {
    const { readData } = await import('./persist')
    const base = { date: '2026-12-10', thrown: [1, 2], rank: 3, loss: 1, playedOut: null }
    const d = readData({ v: 1, daily: { '2026-12-10': base, '2026-12-11': { ...base, date: '2026-12-11', playedOn: '2026-12-16' } } })
    expect(d.daily['2026-12-10'].playedOn).toBeUndefined()
    expect(d.daily['2026-12-11'].playedOn).toBe('2026-12-16')
    expect(() => readData({ v: 1, daily: { '2026-12-10': { ...base, playedOn: 'soon' } } })).toThrow()
  })
})
