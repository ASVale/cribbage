// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { viewFor } from '../../engine/game'
import type { GameState } from '../../engine/types'
import { fixtureSession, newGame, playUntil } from './fixtures'
import { GameScreen, SETTLE_MS } from './GameScreen'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** The last card of a deal played by seat 0, who must press Done for it, with seat 0's hand counted next (seat 1 deals). */
function lastCard(): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const s = playUntil(newGame(2, 'lost', seed), x => x.phase === 'play' && x.played.length === 8, seed)
    if (s.phase === 'play' && s.played.length === 8 && viewFor(s, 0).pegAction === 'last' && s.dealer === 1) return s
  }
  throw new Error('No position found')
}

/** Seat 0 holds cards but none fits. */
function cantGo(): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const s = playUntil(newGame(2, 'lost', seed), x => viewFor(x, 0).pegAction === 'go', seed)
    if (viewFor(s, 0).pegAction === 'go') return s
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
    const session = fixtureSession(lastCard(), [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    const main = host.querySelector<HTMLButtonElement>('.bar-main')!
    expect(main.textContent).toBe('Done')
    expect(host.querySelector('.table-prompt')!.textContent).toBe('Last card: 1 for you')
    const done = () => host.querySelector<HTMLButtonElement>('.bar-done')!

    act(() => main.click())                   // 1 for last card; the count begins
    expect(session.getSnapshot().views[0].scores[0]).toBeGreaterThan(viewFor(lastCard(), 0).scores[0])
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

  it("a seat that cannot play sees only Can't go, with every card unplayable", () => {
    const start = cantGo()
    const session = fixtureSession(start, [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('.bar-actions button')]
    expect(buttons().map(b => b.textContent)).toEqual(["Can't go"])
    expect(host.querySelector('.table-prompt')!.textContent).toBe("You can't play")
    expect(host.querySelector('[aria-live="assertive"]')!.textContent).toBe("You can't play")
    const cards = [...host.querySelectorAll('[data-hand-card] [aria-label]')].map(x => x.getAttribute('aria-label'))
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.every(l => l!.endsWith(', cannot play'))).toBe(true)
    act(() => buttons()[0].click())           // too soon after it appeared: ignored
    expect(session.getSnapshot().views[0].rev).toBe(viewFor(start, 0).rev)
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    act(() => buttons()[0].click())
    const v = session.getSnapshot().views[0]
    expect(v.events.some(e => e.type === 'go' && e.seat === 0)).toBe(true)
    expect(v.pegAction).not.toBe('go')
  })
})
