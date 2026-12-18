import { memo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { PlayingCard } from '../cards/PlayingCard'
import { buzz, play } from '../feedback'

/** How far the finger has to slide along the deck before letting go counts as a cut. */
const SLIDE = 12

/**
 * The deck spread out for a cut. Hold a finger on it, slide along, and let go: the card under the finger is the cut.
 * A plain tap does nothing but say how. With keys: left and right move the place, Enter cuts there.
 */
export const CutSpread = memo(function CutSpread({ n, tw, onCut, wide }: { n: number; tw: number; onCut: (i: number) => void; wide?: boolean }) {
  const shown = Math.min(n, wide ? 26 : 14)
  /** Where the cut would be, 0 to 1 along the deck. Null while nobody is holding it. */
  const [at, setAt] = useState<number | null>(null)
  const [hint, setHint] = useState(false)
  const hold = useRef<{ id: number; x: number; slid: boolean } | null>(null)
  /** When the last cut was made. The same deck stays up for the next player in pass and play, and for a cut again after a tie. */
  const cutAt = useRef(0)

  const where = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width))
  }
  const cut = (f: number) => {
    // One release is one cut, even if the browser reports it twice.
    if (performance.now() - cutAt.current < 300) return
    cutAt.current = performance.now()
    setAt(null)
    onCut(Math.floor(Math.min(0.999, Math.max(0, f)) * n))
  }
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    hold.current = { id: e.pointerId, x: e.clientX, slid: false }
    setAt(where(e))
    setHint(false)
    play('tap')
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const h = hold.current
    if (!h || h.id !== e.pointerId) return
    if (Math.abs(e.clientX - h.x) >= SLIDE) h.slid = true
    setAt(where(e))
  }
  const up = (e: PointerEvent<HTMLButtonElement>, let_go: boolean) => {
    const h = hold.current
    if (!h || h.id !== e.pointerId) return
    hold.current = null
    if (let_go && h.slid) { buzz('light'); cut(where(e)); return }
    setAt(null)
    if (let_go) setHint(true)
  }
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      setAt(f => Math.min(0.98, Math.max(0.02, (f ?? 0.5) + (e.key === 'ArrowLeft' ? -0.04 : 0.04))))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      cut(at ?? 0.5)
    }
  }

  const split = at === null ? -1 : Math.round(at * (shown - 1))
  return (
    <>
      <button type="button" className={`cut-spread${wide ? ' is-wide' : ''}${at !== null ? ' is-held' : ''}`} data-held={at !== null ? '' : undefined}
        aria-label="Cut the deck. Hold and slide along it, then let go. Or use the arrow keys and press Enter."
        style={{ width: wide ? '100%' : tw * 2.1, height: tw * 1.4 + 10 }}
        onPointerDown={down} onPointerMove={move} onPointerUp={e => up(e, true)} onPointerCancel={e => up(e, false)} onKeyDown={key}
        onContextMenu={e => e.preventDefault()}>
        {Array.from({ length: shown }, (_, i) => {
          const f = i / Math.max(1, shown - 1)
          const fan = wide ? `rotate(${(i - shown / 2) * 0.9}deg) translateY(${Math.abs(i - shown / 2) * 0.6}px)` : ''
          // The deck parts either side of the finger, and the card under it stands proud.
          const lift = split < 0 ? '' : i === split ? ` translateY(${-tw * 0.3}px)` : ` translateX(${(i > split ? 1 : -1) * tw * 0.1}px)`
          return (
            <PlayingCard key={i} card={null} width={tw} label="" className="cut-leaf" style={{
              position: 'absolute', left: `calc(${f * 100}% - ${f * tw}px)`, transform: `${fan}${lift}` || undefined,
            }} />
          )
        })}
      </button>
      {hint && <p className="cut-how" role="status">Hold the deck and slide along it, then let go.</p>}
    </>
  )
})
