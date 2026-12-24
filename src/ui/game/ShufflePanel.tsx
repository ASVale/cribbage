import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAppData } from '../../store/store'
import type { Settings } from '../../store/types'
import { PlayingCard } from '../cards/PlayingCard'
import { pause, SHUFFLES, TILT } from './deckMoves'
import { askForMotion, motionNeedsAsking, motionRefused, watchShaking } from './shake'

/** Cards drawn in the deck. Enough to look like a pack; an even number so it splits in two. */
const LEAVES = 20

interface ShufflePanelProps {
  /** The person holding this phone shuffles. Otherwise the shuffle is shown being done by `name`. */
  mine: boolean
  name: string | null
  width: number
  height: number
  /** Animation length multiplier: 1 normal, 0.5 fast. */
  k: number
  /** Something is covering the table, so the shuffle waits. */
  wait: boolean
  onDone: () => void
  /** Just the deck, to try a shuffle out: no words, and a tap is the only way to start it. */
  demo?: boolean
  /** The shuffle of whoever is dealing: a computer player's own, or the one another person chose on their phone. Otherwise the one chosen under Looks here. */
  by?: Settings['shuffleStyle'] | null
  /** How much larger than on a phone the deck may be: more than 1 on a wide screen. */
  big?: number
}

/**
 * The deck being shuffled, in the way chosen under Looks (`deckMoves.ts` has each one).
 * Shaking the phone shuffles for as long as the shaking goes on, and stops with the pass in hand when the phone is
 * still; a tap on the deck is one pass.
 * This is the ritual only. The order of the cards is drawn afresh from the secure source when they are dealt.
 */
export function ShufflePanel({ mine, name, width, height, k, wait, onDone, demo, by, big = 1 }: ShufflePanelProps) {
  const { settings } = useAppData()
  const style = by ?? settings.shuffleStyle
  const w = Math.round(Math.max(44, Math.min(96 * big, (width - 40) / 2.9, (height - 150) / 1.7)))
  const len = w * 1.4
  const thick = Math.max(.7, w * .012)
  const els = useRef<(HTMLElement | null)[]>([])
  const table = useRef<HTMLSpanElement | null>(null)
  /** Leaves from the bottom of the deck to the top. */
  const order = useRef(Array.from({ length: LEAVES }, (_, i) => i))
  const st = useRef({ running: false, want: 0, done: 0, shaking: false, over: false, gone: false })
  const finish = useRef(onDone)
  finish.current = onDone
  const [ask, setAsk] = useState(() => mine && !demo && motionNeedsAsking())
  const [tapOnly, setTapOnly] = useState(motionRefused)

  useLayoutEffect(() => {
    order.current.forEach((id, i) => { const el = els.current[id]; if (el) el.style.transform = `translate3d(0, 0, ${i * thick}px)` })
  }, [thick])
  useEffect(() => { const s = st.current; s.gone = false; return () => { s.gone = true } }, [])

  const pass = useCallback(async () => {
    order.current = await SHUFFLES[style]({ el: id => els.current[id], order: order.current, table: table.current, w, len, thick, k })
  }, [style, w, len, thick, k])

  const run = useCallback(async () => {
    const s = st.current
    if (s.running || s.over) return
    s.running = true
    while (!s.gone && (s.done < s.want || s.shaking)) { await pass(); s.done++ }
    s.running = false
    if (s.gone || !s.done) return
    s.over = true
    await pause(160 * k)
    if (!s.gone) finish.current()
  }, [k, pass])

  // Shaking shuffles, for as long as it goes on.
  useEffect(() => {
    if (!mine || wait || ask || demo) return
    const s = st.current
    const stop = watchShaking(shaking => { s.shaking = shaking; if (shaking) void run() })
    return () => { stop(); s.shaking = false }
  }, [mine, wait, ask, demo, run])

  // Somebody else's shuffle plays by itself.
  useEffect(() => {
    if (mine || wait) return
    const t = window.setTimeout(() => { st.current.want = 1; void run() }, 220 * k)
    return () => clearTimeout(t)
  }, [mine, wait, k, run])

  const tap = () => {
    const once = () => { const s = st.current; if (!s.running && !s.over) { s.want = s.done + 1; void run() } }
    if (!ask) { once(); return }
    // An iPhone asks whether the app may feel the phone move, and only when a tap starts it. That tap is for the
    // question alone, so the deck is still there to be shaken afterwards. Other phones answer by themselves, at once,
    // with nothing put on screen: there the tap is the shuffle, as it would be anyway.
    const asked = performance.now()
    void askForMotion().then(ok => {
      if (st.current.gone) return
      setAsk(false)
      if (!ok) setTapOnly(true)
      if (performance.now() - asked < 400) once()
    })
  }

  const deck = (
    <span className="d3-scene">
      <span className="d3-table" ref={table} style={{ transform: `rotateX(${TILT}deg)` }}>
        <span className="d3-ground" style={{ width: len * 2.3, height: w * 1.5, left: -len * 1.15, top: -w * .75 }} />
        {Array.from({ length: LEAVES }, (_, i) => (
          <span key={i} className="d3-leaf d3-land" ref={el => { els.current[i] = el }} style={{ width: len, height: w, left: -len / 2, top: -w / 2 }}>
            <PlayingCard card={null} width={w} label="" style={{ left: (len - w) / 2, top: (w - Math.round(len)) / 2 }} />
          </span>
        ))}
      </span>
    </span>
  )
  const box = { width: Math.min(width - 16, len * 2.2), height: w * 1.7 }
  const button = <button type="button" className="shuf-deck" aria-label="Shuffle the deck" onClick={tap} style={box}>{deck}</button>
  if (demo) return button
  return (
    <section className="cut-panel shuf-panel" aria-label="Shuffle" data-style={style}>
      <h2 className="cut-title">{mine ? (tapOnly ? 'Tap to shuffle' : 'Shake to shuffle') : name ? `${name} shuffles` : 'Shuffling'}</h2>
      <p className="cut-note dim small">{mine ? (ask ? 'Tap the deck once to switch on shaking.' : tapOnly ? 'Tap the deck.' : 'Shake the phone, or tap the deck.') : '\u00a0'}</p>
      {mine ? button : <div className="shuf-deck" aria-hidden style={box}>{deck}</div>}
    </section>
  )
}
