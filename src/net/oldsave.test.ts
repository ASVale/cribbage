import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, reduce, viewFor, waitingFor } from '../engine/game'
import type { GameRecord, GameState, SeatInfo } from '../engine/types'
import { memoryNet } from './memory'
import { writeSaved } from './saved'
import { memoryKV, resumeSaved } from './session'
import { autoplay, CONFIG2, phone, until } from './testkit'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

/** A pass-and-play game saved by the old app, waiting for the first card's pegging claim. */
function oldSave(): GameState {
  const seats: SeatInfo[] = [
    { id: 'a', name: 'A', avatar: '', kind: 'human' },
    { id: 'b', name: 'B', avatar: '', kind: 'human' },
  ]
  let s = createGame({ ...CONFIG2, scoring: 'lost' }, seats, 5, { now: 0 })
  while (s.played.length < 1) {
    const seat = waitingFor(s)[0]
    const v = viewFor(s, seat)
    const a = s.phase === 'cutForDeal' ? { type: 'cutForDeal' as const, index: 3 }
      : s.phase === 'discard' ? { type: 'discard' as const, cards: v.hand.slice(0, 2) }
        : s.phase === 'cutStarter' ? { type: 'cutStarter' as const, index: 0 }
          : s.phase === 'heels' ? { type: 'claim' as const, cards: [s.starter!] }
            : { type: 'play' as const, card: v.playable[0] }
    const r = reduce(s, seat, a)
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }
  const { gone: _, ...rest } = s
  const by = s.played[0].seat
  return {
    ...rest, phase: 'pegClaim', turn: by, pegMiss: null,
    claim: { seat: by, item: 'peg', claimed: [], warned: false, taken: [[], []], pending: [], available: [] },
  } as unknown as GameState
}

describe('a game saved before pegging scored itself', () => {
  it('resumes in play and finishes', async () => {
    const kv = memoryKV()
    const state = oldSave()
    writeSaved(kv, { v: 1, kind: 'local', at: 0, mode: 'local', state, mySeats: [0, 1] })
    const records: GameRecord[] = []
    const s = resumeSaved({ ...phone(memoryNet(), 1).deps, storage: kv, onRecord: r => records.push(r) })!
    await until(() => !!s.getSnapshot().views[0])
    const v = s.getSnapshot().views[0]
    expect(v.phase).toBe('play')
    expect(v.turn).not.toBe(state.played[0].seat)
    const p = autoplay([s])
    await until(() => records.length === 1, 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    s.leave()
  })
})

describe('a game saved while it waited for the dealer to take his heels', () => {
  it('gives the two points on coming back, with no tap, and plays on', async () => {
    const seats: SeatInfo[] = [
      { id: 'a', name: 'A', avatar: '', kind: 'human' },
      { id: 'b', name: 'B', avatar: '', kind: 'human' },
    ]
    // Find a game whose first starter is a jack, then put it back to where the old app stopped and waited.
    let cut: GameState | null = null
    for (let seed = 1; seed < 400 && !cut; seed++) {
      let g = createGame({ ...CONFIG2, scoring: 'lost' }, seats, seed, { now: 0 })
      while (g.starter === null) {
        const seat = waitingFor(g)[0]
        const a = g.phase === 'cutForDeal' ? { type: 'cutForDeal' as const, index: 3 + seat }
          : g.phase === 'discard' ? { type: 'discard' as const, cards: viewFor(g, seat).hand.slice(0, 2) }
            : { type: 'cutStarter' as const, index: 0 }
        const r = reduce(g, seat, a)
        if (!r.ok) throw new Error(r.error)
        g = r.state
      }
      if (g.history[g.history.length - 1].heels) cut = g
    }
    if (!cut) throw new Error('no jack turned up')
    const dealer = cut.dealer
    expect(cut.scores[dealer]).toBe(2)
    const state: GameState = {
      ...cut, phase: 'heels', turn: dealer, scores: cut.scores.map(() => 0), prevScores: cut.scores.map(() => 0),
      history: cut.history.map((d, i) => (i === cut!.history.length - 1 ? { ...d, heels: false } : d)),
    }
    const kv = memoryKV()
    writeSaved(kv, { v: 1, kind: 'local', at: 0, mode: 'local', state, mySeats: [0, 1] })
    const s = resumeSaved({ ...phone(memoryNet(), 1).deps, storage: kv })!
    await until(() => s.getSnapshot().views[0]?.phase === 'play')
    const v = s.getSnapshot().views[0]
    expect(v.scores[dealer]).toBe(2)
    expect(v.scores[1 - dealer]).toBe(0)
    s.leave()
  })
})
