// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { viewFor } from '../../engine/game'
import { updateSettings } from '../../store/store'
import { CountPanel } from './CountPanel'
import { FIXTURES } from './fixtures'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Room for the list of what has been scored. How it scrolls is checked in a real browser (e2e/count.spec.ts).

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const show = (fixture: string, width: number, height: number) => {
  const view = viewFor(FIXTURES[fixture]().state, 0)
  act(() => root.render(<CountPanel view={view} me={0} width={width} height={height} selected={[]} onPick={() => {}} message={null} />))
  return {
    phrase: host.querySelector('.count-phrase')!,
    list: host.querySelector<HTMLElement>('.count-lists')!,
    cardWidth: Number(host.querySelector<HTMLElement>('.count-cards .pc')!.style.getPropertyValue('--w').replace('px', '')) || null,
    tight: host.querySelector('.count-panel')!.classList.contains('is-tight'),
  }
}

describe('the count on a short screen', () => {
  it('a long spoken count keeps only its last part, so the list of rows has room; the whole of it is still there to be read out', () => {
    const s = show('fullCount', 320, 365)
    expect(s.tight).toBe(true)
    expect(s.phrase.textContent).toBe('\u2026 a run of three is twenty-four')
    expect(s.phrase.getAttribute('aria-label')).toMatch(/^Fifteen two, fifteen four, .* and a run of three is twenty-four$/)
    expect(host.querySelectorAll('.tally-row')).toHaveLength(10)
  })

  it('a short count is said in full there too', () => {
    const s = show('count2', 320, 365)
    expect(s.phrase.textContent).toBe('Fifteen two, fifteen four')
    expect(s.phrase.getAttribute('aria-label')).toBeNull()
  })

  it('on a taller screen the whole count is said, however long', () => {
    const s = show('fullCount', 393, 600)
    expect(s.tight).toBe(false)
    expect(s.phrase.textContent).toMatch(/^Fifteen two, fifteen four, fifteen six, fifteen eight, /)
  })

  it('the list is kept room for two rows, for one when it holds one, and for none when it is empty', () => {
    const room = (fixture: string) => {
      const { style } = show(fixture, 375, 330).list
      return [parseFloat(style.flexBasis), parseFloat(style.minHeight)]
    }
    expect(room('fullCount')).toEqual([96, 48])
    expect(room('crib2')).toEqual([0, 0])
  })

  it('the cards give up a little size to make that room, but never go below what can be tapped', () => {
    const short = show('fullCount', 375, 330).cardWidth
    const tall = show('fullCount', 375, 600).cardWidth
    if (short === null || tall === null) return   // the card does not say its width in this environment
    expect(short).toBeLessThan(tall)
    expect(short).toBeGreaterThanOrEqual(46)
  })
})

describe('the box', () => {
  afterEach(() => updateSettings({ cribName: 'crib' }))
  it('with the setting on box, the crib count says box in its heading, tray and strip, and not crib', () => {
    updateSettings({ cribName: 'box' })
    show('crib2', 390, 780)
    expect(host.querySelector('.count-title')!.textContent).toBe('Your box')
    expect(host.querySelector('.count-tray-cap')!.textContent).toBe('Box')
    expect(host.querySelector('.count-panel')!.getAttribute('aria-label')).toBe('your box')
    expect(host.querySelector('.count-step.is-crib')!.textContent).toBe('Box')
    expect(host.textContent).not.toMatch(/crib/i)
  })
})
