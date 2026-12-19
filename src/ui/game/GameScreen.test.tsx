// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { viewFor } from '../../engine/game'
import { rankOf } from '../../engine/score'
import type { GameState, ScoringMode } from '../../engine/types'
import { updateSettings } from '../../store/store'
import { fixtureSession, newGame, playUntil } from './fixtures'
import { HELD_UP_MS } from './CountPanel'
import { ASK_MS, GameScreen, SETTLE_MS } from './GameScreen'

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
    act(() => done().click())                 // a deliberate tap later: nothing is scored yet, so it asks first
    expect(session.getSnapshot().views[0].phase).toBe('count')
    expect(done().textContent).toBe('Score nothing')
    act(() => { vi.advanceTimersByTime(ASK_MS + 50) })
    act(() => done().click())
    expect(session.getSnapshot().views[0].phase).toBe('reveal')
  })

  /** Seat 0's own crib, just opened, with one pair in it (and no three of a kind). */
  function crib(scoring: ScoringMode): GameState {
    for (let seed = 1; seed < 400; seed++) {
      const s = playUntil(newGame(2, scoring, seed), x => x.phase === 'count' && x.claim?.item === 'crib' && x.claim.seat === 0, seed)
      if (s.phase === 'count' && s.claim?.item === 'crib' && s.claim.available!.filter(c => c.kind === 'pair').length === 1) return s
    }
    throw new Error('No position found')
  }
  const hint = () => host.querySelector('.count-hint')!.textContent
  const bar = () => [...host.querySelectorAll<HTMLButtonElement>('.bar-actions button')].map(b => b.textContent)

  it('the crib is shown as the crib, and after the dealer\'s hand the button says it is next', () => {
    const before = playUntil(newGame(2, 'lost', 9), x => x.phase === 'reveal' && x.claim?.item === 'hand' && x.claim.seat === 0 && x.dealer === 0, 9)
    const session = fixtureSession(before, [0], { pause: 10 })
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    expect(host.querySelector('.count-panel')!.getAttribute('data-count')).toBe('hand')
    expect(host.querySelector('.count-flag')).toBeNull()
    expect(host.querySelector('.count-tray-cap')).toBeNull()
    expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('You')
    expect(bar()).toEqual(['Next: your crib'])
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    act(() => host.querySelector<HTMLButtonElement>('.bar-main')!.click())
    act(() => { vi.advanceTimersByTime(6000) })   // the computer player moves on too

    expect(session.getSnapshot().views[0].claim).toMatchObject({ seat: 0, item: 'crib' })
    expect(host.querySelector('.count-panel')!.getAttribute('data-count')).toBe('crib')
    expect(host.querySelector('.count-title')!.textContent).toBe('Your crib')
    expect(host.querySelector('.count-flag')!.textContent).toBe('Now your crib')
    expect(host.querySelector('.count-tray-cap')!.textContent).toBe('Crib')
    expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('Crib')
    expect([...host.querySelectorAll('.count-step')].map(x => x.className.includes('is-done'))).toEqual([true, true, false])
  })

  it('points lost: a crib with nothing scored is not given up by two taps in a row', () => {
    const start = crib('lost')
    const session = fixtureSession(start, [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    expect(bar()).toEqual(['Done', 'Score'])
    const done = () => host.querySelector<HTMLButtonElement>('.bar-done')!
    const score0 = session.getSnapshot().views[0].scores[0]

    act(() => done().click())                 // asks; nothing is sent to the game
    expect(bar()).toEqual(['Score nothing', 'Score'])
    expect(hint()).toBe('Nothing scored for your crib yet. Tap the cards, then Score. Or tap Score nothing.')
    expect(session.getSnapshot().views[0].claim).toMatchObject({ item: 'crib', warned: false })
    act(() => { vi.advanceTimersByTime(300) })
    act(() => done().click())                 // the second of two taps in a row: ignored
    expect(session.getSnapshot().views[0].phase).toBe('count')

    // Scoring something puts the plain Done back.
    const pair = start.claim!.available!.find(c => c.kind === 'pair')!
    for (const c of pair.cards) act(() => host.querySelector<HTMLButtonElement>(`.count-cards button[data-card="${c}"]`)!.click())
    act(() => host.querySelector<HTMLButtonElement>('.bar-main')!.click())
    expect(rankOf(pair.cards[0])).toBe(rankOf(pair.cards[1]))
    expect(session.getSnapshot().views[0].claim!.claimed).toHaveLength(1)
    expect(bar()).toEqual(['Done', 'Score'])
    act(() => { vi.advanceTimersByTime(ASK_MS + 50) })
    act(() => done().click())                 // with something scored, Done is just Done
    expect(session.getSnapshot().views[0].phase).toBe('reveal')
    expect(session.getSnapshot().views[0].scores[0]).toBe(score0 + 2)
    expect(bar()).toEqual(['Next deal'])
  })

  it('points lost: Score nothing, pressed after a pause, does give the crib up', () => {
    const session = fixtureSession(crib('lost'), [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    const done = () => host.querySelector<HTMLButtonElement>('.bar-done')!
    act(() => done().click())
    act(() => { vi.advanceTimersByTime(ASK_MS + 50) })
    act(() => done().click())
    expect(session.getSnapshot().views[0].phase).toBe('reveal')
  })

  it('warn me: the game\'s own warning names the crib, and its Score nothing also waits', () => {
    const session = fixtureSession(crib('warn'), [0])
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    const done = () => host.querySelector<HTMLButtonElement>('.bar-done')!
    act(() => done().click())                 // the game warns: there are points
    expect(session.getSnapshot().views[0].claim).toMatchObject({ item: 'crib', warned: true })
    expect(bar()).toEqual(['Score nothing', 'Score'])
    expect(hint()).toBe('There are points in your crib and you have scored none. Tap the cards, then Score.')
    act(() => { vi.advanceTimersByTime(300) })
    act(() => done().click())                 // two taps in a row: the second is ignored
    expect(session.getSnapshot().views[0].phase).toBe('count')
    act(() => { vi.advanceTimersByTime(ASK_MS) })
    act(() => done().click())
    expect(session.getSnapshot().views[0].phase).toBe('reveal')
  })

  it('as the computer scores its hand, each combination is held up in turn, the way your own taps lift the cards', () => {
    // Seat 1 (the computer) counts first, with at least two combinations to score.
    let start: GameState | null = null
    for (let seed = 1; seed < 400 && !start; seed++) {
      const s = playUntil(newGame(2, 'lost', seed), x => x.phase === 'count', seed)
      if (s.phase === 'count' && s.claim!.seat === 1 && s.claim!.item === 'hand' && s.claim!.claimed.length === 0 && (s.claim!.available?.length ?? 0) >= 3) start = s
    }
    expect(start).not.toBeNull()
    const session = fixtureSession(start!, [0], { pause: 400 })
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    const up = () => host.querySelectorAll('.count-panel .pc-selected').length
    const view = () => session.getSnapshot().views[0]
    expect(up()).toBe(0)

    const seen: number[] = []
    for (let i = 0; i < 40 && view().phase === 'count' && view().claim!.seat === 1; i++) {
      const before = view().claim!.claimed.length
      act(() => { vi.advanceTimersByTime(100) })
      const c = view().claim!
      if (view().phase !== 'count' || c.seat !== 1 || c.claimed.length === before) continue
      // What has just been scored is what is lifted: those cards and no others.
      const fresh = new Set(c.claimed.slice(before).flatMap(x => x.cards))
      expect(up()).toBe(fresh.size)
      expect(host.querySelectorAll('.tally-row.is-fresh').length).toBe(1)
      seen.push(fresh.size)
    }
    expect(seen.length).toBeGreaterThanOrEqual(2)
  })

  it('a combination the computer scored comes back down after a moment', () => {
    let start: GameState | null = null
    for (let seed = 1; seed < 400 && !start; seed++) {
      const s = playUntil(newGame(2, 'lost', seed), x => x.phase === 'count', seed)
      if (s.phase === 'count' && s.claim!.seat === 1 && s.claim!.claimed.length === 0 && (s.claim!.available?.length ?? 0) >= 2) start = s
    }
    const session = fixtureSession(start!, [0], { pause: 5000 })
    act(() => root.render(<GameScreen session={session} onExit={() => {}} />))
    const up = () => host.querySelectorAll('.count-panel .pc-selected').length
    act(() => { vi.advanceTimersByTime(5100) })
    expect(session.getSnapshot().views[0].claim!.claimed.length).toBe(1)
    expect(up()).toBeGreaterThan(0)
    act(() => { vi.advanceTimersByTime(HELD_UP_MS + 50) })
    expect(up()).toBe(0)
    expect(host.querySelectorAll('.tally-row.is-fresh').length).toBe(0)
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

describe('the box', () => {
  it('with the setting on box, the discard button says box', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    vi.useFakeTimers()
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver
    window.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
    updateSettings({ cribName: 'box' })
    const s = playUntil(newGame(2, 'lost', 3), x => x.phase === 'discard' && x.dealer === 0, 3)
    act(() => root.render(<GameScreen session={fixtureSession(s, [0])} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
    host.querySelectorAll<HTMLElement>('[data-hand-card] .pc').forEach((c, i) => { if (i < 2) act(() => c.click()) })
    const label = host.querySelector('.bar-main')!.textContent!
    expect(label).toMatch(/box/)
    expect(label).not.toMatch(/crib/i)
    updateSettings({ cribName: 'crib' })
    act(() => root.unmount())
    host.remove()
    vi.useRealTimers()
  })
})

describe('GameScreen at bigger tables', () => {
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
  const show = (s: GameState) => {
    act(() => root.render(<GameScreen session={fixtureSession(s, [0])} onExit={() => {}} />))
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 50) })
  }

  it('a seat dealt four is told it has nothing to throw, and given no throw button', () => {
    show(playUntil(newGame(6), x => x.phase === 'discard' && x.dealer === 0))
    expect(host.querySelector('.table-prompt')!.textContent).toBe('You were dealt four this time. Nothing to throw.')
    expect(host.querySelector('.bar-main')).toBeNull()
    expect(host.querySelectorAll('.gs-opps .seat')).toHaveLength(5)
  })

  it('in pairs the partner is named as such, and each other pair\'s score is shown once', () => {
    show(playUntil(newGame(6, 'lost', 7, 121, true), x => x.phase === 'discard' && x.dealer === 3))
    const tags = [...host.querySelectorAll('.gs-opps .seat-tag')].map(e => e.closest('.seat')!.getAttribute('data-seat'))
    expect(tags).toEqual(['3'])
    // Two other pairs, two scores, and no score on any seat along the top.
    expect(host.querySelectorAll('.side-score')).toHaveLength(2)
    expect(host.querySelectorAll('.gs-opps .seat-score')).toHaveLength(0)
    expect(host.querySelector('.me-name')!.textContent).toBe(`You and ${host.querySelector('.seat[data-seat="3"]')!.getAttribute('aria-label')!.split(',')[0]}`)
    // My partner deals, so I am the one dealt four.
    expect(host.querySelector('.table-prompt')!.textContent).toBe('You were dealt four this time. Nothing to throw.')
    expect(host.querySelector('.bar-main')).toBeNull()
  })
})
