import { describe, expect, it } from 'vitest'
import { viewFor } from './game'
import { mulberry32, shuffled } from './rng'
import { valueOf } from './score'
import { fail, FULL, simulate } from './simulate'
import type { Card, GameState } from './types'

/** Who has been counted so far: the rule the view must follow. */
function counted(s: GameState, seat: number) {
  if (!s.claim || !['count', 'muggins', 'reveal'].includes(s.phase)) return false
  const p = s.config.players
  const pos = (x: number) => (x - s.dealer - 1 + p) % p
  return pos(seat) <= (s.claim.item === 'crib' ? p : pos(s.claim.seat))
}

/**
 * Same state with every card the viewer cannot know swapped around, a different generator state, and
 * and claim.available changed. The view must not change.
 */
function scramble(s: GameState, v: number, r: () => number): GameState {
  const d = s.history[s.history.length - 1]
  const known = new Set<Card>(s.cuts.filter((c): c is Card => c !== null))
  if (d) {
    d.dealt[v].forEach(c => known.add(c))
    s.played.forEach(p => known.add(p.card))
    if (s.starter !== null) known.add(s.starter)
    s.hands.forEach((h, x) => counted(s, x) && h.forEach(c => known.add(c)))
    if (s.claim?.item === 'crib' && counted(s, s.dealer)) s.crib.forEach(c => known.add(c))
  }
  const hidden = FULL.filter(c => !known.has(c))
  const to = shuffled(hidden, Math.floor(r() * 1e9))[0]
  const map = new Map(hidden.map((c, i) => [c, to[i]]))
  const f = (c: Card) => map.get(c) ?? c
  const d2 = d && { ...d, dealt: d.dealt.map(h => h.map(f)), thrown: d.thrown.map(h => h.map(f)), cribExtra: d.cribExtra === null ? null : f(d.cribExtra) }
  const t: GameState = {
    ...s, rng: Math.floor(r() * 1e9), deck: s.deck.map(f), hands: s.hands.map(h => h.map(f)), crib: s.crib.map(f),
    history: d2 ? [...s.history.slice(0, -1), d2] : [],
  }
  if (s.claim && s.phase !== 'reveal') t.claim = { ...s.claim, available: r() < 0.5 ? [] : [{ kind: 'fifteen', cards: [3, 4], points: 2 }] }
  return t
}

/** Lets the vitest worker report between games. */
const breathe = () => new Promise(r => setTimeout(r, 0))

describe('views', () => {
  it('never leak hidden information', async () => {
    let checked = 0
    for (const players of [2, 3] as const)
      for (const scoring of ['warn', 'lost', 'muggins'] as const)
        for (let g = 0; g < 2; g++) {
          await breathe()
          const r = mulberry32(g + 1)
          simulate(players, scoring, 500 + g, 61, s => {
            if (s.phase === 'gameOver') return
            for (let v = 0; v < players; v++) {
              const view = viewFor(s, v)
              const text = JSON.stringify(view)
              if (/"(deck|rng|pegMiss|thrown|cribExtra|dealt)"/.test(text)) fail('state field in view')
              if (view.history !== null) fail('history before game over')
              if (view.claim && s.phase !== 'reveal' && view.claim.available !== null) fail('available before reveal')
              if (view.events.length > 40) fail('too many events')
              if (text !== JSON.stringify(viewFor(scramble(s, v, r), v))) fail(`leak in ${s.phase} for seat ${v}: ${text}`)
              checked++
            }
          })
        }
    expect(checked).toBeGreaterThan(1000)
  })
  it('show own playable cards and what the turn seat must do', () => {
    const seen = new Set<string>()
    for (const players of [2, 3] as const)
      simulate(players, 'muggins', 8, 121, s => {
        for (let x = 0; x < players; x++) if (x !== s.turn || s.phase !== 'play') expect(viewFor(s, x).pegAction).toBeNull()
        if (s.phase !== 'play') return
        const v = viewFor(s, s.turn)
        seen.add(v.pegAction!)
        expect(v.playable.every(c => v.hand.includes(c) && s.count + valueOf(c) <= 31)).toBe(true)
        if (v.pegAction === 'play') expect(v.playable.length).toBeGreaterThan(0)
        else expect(v.playable).toEqual([])
        if (v.pegAction === 'go') expect(v.hand.length).toBeGreaterThan(0)
        if (v.pegAction === 'last') {
          expect(s.played[s.played.length - 1]).toMatchObject({ seat: s.turn, series: s.series })
          expect(s.count).toBeLessThan(31)
        }
      })
    expect([...seen].sort()).toEqual(['go', 'last', 'play'])
  })
  it('the game log in state is trimmed to 200 events', () => {
    const { s, events } = simulate(2, 'warn', 3)
    expect(s.events.length).toBeLessThanOrEqual(200)
    expect(s.events[s.events.length - 1]).toEqual(events[events.length - 1])
  })
})
