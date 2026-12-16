// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameState } from '../../engine/types'
import { fixtureSession, newGame, playUntil } from './fixtures'
import { GameScreen, SETTLE_MS } from './GameScreen'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** The last play of a deal, scored by seat 0, with seat 0's hand counted next (seat 1 deals). */
function lastPegClaim(): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const s = playUntil(newGame(2, 'lost', seed), x => x.phase === 'pegClaim' && x.played.length === 8, seed)
    if (s.phase === 'pegClaim' && s.played.length === 8 && s.claim?.seat === 0 && s.dealer === 1) return s
  }
  throw new Error('No position found')
}

describe('GameScreen Done guard', () => {
  let root: Root
  let host: HTMLDivElement
  beforeEach(() => {
    vi.useFakeTimers()
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver
    window.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.useRealTimers()
  })

  it('a double tap on Done at the end of pegging leaves the next count open', () => {
    const session = fixtureSession(lastPegClaim(), [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    const done = () => host.querySelector<HTMLButtonElement>('.bar-done')!

    act(() => done().click())                 // finishes the pegging claim
    let v = session.getSnapshot().views[0]
    expect(v.phase).toBe('count')
    expect(v.claim).toMatchObject({ seat: 0, item: 'hand', claimed: [] })

    act(() => done().click())                 // the second tap of a double tap: ignored
    act(() => { vi.advanceTimersByTime(200) })
    act(() => done().click())                 // still too soon after the count appeared
    v = session.getSnapshot().views[0]
    expect(v.phase).toBe('count')
    expect(v.claim).toMatchObject({ seat: 0, item: 'hand' })

    act(() => { vi.advanceTimersByTime(SETTLE_MS) })
    act(() => done().click())                 // a deliberate tap later works
    expect(session.getSnapshot().views[0].phase).toBe('reveal')
  })
})
