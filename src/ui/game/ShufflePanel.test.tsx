// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** One pass of any shuffle takes this long here. */
const PASS = 100
const passes: string[] = []
let shaking: ((on: boolean) => void) | null = null

vi.mock('./deckMoves', () => {
  const style = (name: string) => async (o: { order: number[] }) => {
    passes.push(name)
    await new Promise(r => setTimeout(r, PASS))
    return o.order
  }
  return {
    TILT: 50,
    pause: (ms: number) => new Promise(r => setTimeout(r, ms)),
    SHUFFLES: { riffle: style('riffle'), overhand: style('overhand'), wash: style('wash'), bridge: style('bridge') },
  }
})
vi.mock('./shake', () => ({
  motionNeedsAsking: () => false,
  motionRefused: () => false,
  askForMotion: async () => true,
  watchShaking: (f: (on: boolean) => void) => { shaking = f; return () => { shaking = null } },
}))

const { ShufflePanel } = await import('./ShufflePanel')

describe('the shuffle', () => {
  let root: Root
  let host: HTMLDivElement
  beforeEach(() => {
    vi.useFakeTimers()
    passes.length = 0
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.useRealTimers()
  })
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

  it('goes on for as long as the phone is shaken, and ends with the pass in hand once it is still', async () => {
    const done = vi.fn()
    act(() => root.render(<ShufflePanel mine name="You" width={360} height={420} k={1} wait={false} onDone={done} />))
    expect(shaking).not.toBeNull()
    act(() => shaking!(true))
    await wait(PASS * 7 + 50)
    // Well past the three passes it used to stop at, and still going.
    expect(passes.length).toBe(8)
    expect(done).not.toHaveBeenCalled()
    act(() => shaking!(false))
    await wait(PASS + 400)
    expect(passes.length).toBe(8)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('a tap is one pass', async () => {
    const done = vi.fn()
    act(() => root.render(<ShufflePanel mine name="You" width={360} height={420} k={1} wait={false} onDone={done} />))
    act(() => host.querySelector<HTMLButtonElement>('.shuf-deck')!.click())
    await wait(PASS + 400)
    expect(passes).toEqual(['riffle'])
    expect(done).toHaveBeenCalledTimes(1)
  })

  it("a computer player's shuffle is its own, whatever is chosen on this phone, and plays once by itself", async () => {
    const done = vi.fn()
    act(() => root.render(<ShufflePanel mine={false} name="Jack" by="wash" width={360} height={420} k={1} wait={false} onDone={done} />))
    expect(host.querySelector('.cut-title')!.textContent).toBe('Jack shuffles')
    await wait(1000)
    expect(passes).toEqual(['wash'])
    expect(done).toHaveBeenCalledTimes(1)
  })
})
