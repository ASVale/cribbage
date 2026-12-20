// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'
import { beanHatOn, type Decor } from './decor'

const plain: Decor = { festive: false, hatId: null, crownId: null, boaterId: null, smellyId: null }
const alex = { id: 'a1', name: 'Alex', avatar: 'preset:alex' }
const rachel = { id: 'r1', name: 'Rachel', avatar: 'preset:rachel' }

describe('whether the bean hat is on', () => {
  it('is on unless a picture of Alex wears something else', () => {
    expect(beanHatOn([alex, rachel], plain)).toBe(true)
    expect(beanHatOn([rachel], { ...plain, festive: true })).toBe(true)
    // At Christmas every person wears a Santa hat, Alex too.
    expect(beanHatOn([rachel, alex], { ...plain, festive: true })).toBe(false)
    // A paper crown or the hat won from Father Christmas, on the one who owns it.
    expect(beanHatOn([alex], { ...plain, crownId: 'a1' })).toBe(false)
    expect(beanHatOn([alex], { ...plain, hatId: 'a1' })).toBe(false)
    expect(beanHatOn([alex], { ...plain, hatId: 'r1', crownId: 'r1' })).toBe(true)
  })
})

describe('a hat on a face that is reacting', () => {
  let host: HTMLDivElement | null = null
  afterEach(() => { host?.remove(); host = null })
  it('is drawn inside the part that moves, so it moves with the head', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    // Whatever the date, a picture with a hat has it inside the moving part; one without has no hat at all.
    act(() => root.render(<Avatar profile={rachel} size={64} mood="laugh" />))
    const face = host.querySelector('.has-mood.mood-laugh .fx-face')
    expect(face).not.toBeNull()
    const svg = host.querySelector('svg')!
    // Everything drawn over the background circle is inside the moving part: nothing is left standing still on top.
    expect([...svg.children].map(c => c.tagName.toLowerCase())).toEqual(['circle', 'g'])
    expect(svg.children[1]).toBe(face)
    act(() => root.unmount())
  })
})
