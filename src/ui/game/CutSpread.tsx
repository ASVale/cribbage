import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useAppData } from '../../store/store'
import { PlayingCard } from '../cards/PlayingCard'
import { buzz, play } from '../feedback'
import { flyClone, motionScale } from './motion'
import { CUTS, go } from './deckMoves'

/** How far the finger has to slide along the deck before letting go counts as a cut. */
const SLIDE = 12
/** How far the table tips back while the cut is made, so the two packets show their thickness. */
const TILT = 46

interface CutSpreadProps {
  n: number
  tw: number
  onCut: (i: number) => void
  wide?: boolean
  /** Where the deck lives on the table. After the cut the pack goes back there. */
  home?: () => DOMRect | undefined
}

/**
 * The deck spread out for a cut. Hold a finger on it, slide along, and let go: the card under the finger is the cut.
 * A plain tap does nothing but say how. With keys: left and right move the place, Enter cuts there.
 *
 * Letting go makes the cut the way a person does: the spread is gathered into a pack and cut in the way chosen under
 * Looks (`deckMoves.ts` has each one). Only then is the cut reported.
 */
export const CutSpread = memo(function CutSpread({ n, tw, onCut, wide, home }: CutSpreadProps) {
  const { settings } = useAppData()
  const k = motionScale(settings.speed)
  const shown = Math.min(n, wide ? 26 : 14)
  /** Where the cut would be, 0 to 1 along the deck. Null while nobody is holding it. */
  const [at, setAt] = useState<number | null>(null)
  const [hint, setHint] = useState(false)
  const hold = useRef<{ id: number; x: number; slid: boolean } | null>(null)
  /** When the last cut was made. The same deck stays up for the next player in pass and play, and for a cut again after a tie. */
  const cutAt = useRef(0)
  const table = useRef<HTMLSpanElement | null>(null)
  /** A cut is being made: the deck does not answer until it is over. */
  const busy = useRef(false)
  const gone = useRef(false)
  useEffect(() => { gone.current = false; return () => { gone.current = true } }, [])

  const fan = (i: number) => (wide ? `rotate(${(i - shown / 2) * 0.9}deg) translateY(${Math.abs(i - shown / 2) * 0.6}px)` : '')

  /** The cut itself, drawn out in the way chosen under Looks. Resolves when the pack is whole again. */
  const perform = async (f: number) => {
    const el = table.current
    const leaves = el ? Array.from(el.querySelectorAll<HTMLElement>('.cut-leaf')) : []
    if (!el || leaves.length < 4) return
    const room = el.getBoundingClientRect().width - tw
    const thick = Math.max(.5, tw * .011)
    const split = Math.min(leaves.length - 2, Math.max(2, Math.round(f * (leaves.length - 1))))
    const mid = (i: number) => room * (0.5 - i / (leaves.length - 1))
    const at = (i: number, x: number, z: number, turn = 0) => `translate3d(${mid(i) + x}px, 0, ${z}px) rotate(${turn}deg)`
    el.classList.add('is-cutting')
    // Gathered into a pack, as the table tips back.
    play('card')
    void go(el, ['rotateX(0deg)', `rotateX(${TILT}deg)`], 260 * k, 0, 'ease-in-out')
    await Promise.all(leaves.map((leaf, i) => go(leaf, [fan(i) || 'none', at(i, 0, i * thick)], 170 * k, 0, 'ease-in-out')))
    const rest = await CUTS[settings.cutStyle]({ leaves, split, tw, thick, k, at })
    // The pack is squared in the middle as the table comes level.
    void go(el, [`rotateX(${TILT}deg)`, 'rotateX(0deg)'], 200 * k, 0, 'ease-in-out')
    await Promise.all(leaves.map((leaf, i) => go(leaf, [at(i, rest[i].x, rest[i].z, rest[i].turn), at(i, 0, rest[i].z, rest[i].end)], 200 * k, 0, 'ease-in-out')))
  }

  /** After the cut, where the deck is still wanted (the next player's cut, or a tie): spread it out again. */
  const spread = async () => {
    const el = table.current
    if (!el) return
    const leaves = Array.from(el.querySelectorAll<HTMLElement>('.cut-leaf'))
    const room = el.getBoundingClientRect().width - tw
    await Promise.all(leaves.map((leaf, i) =>
      go(leaf, [`translate3d(${room * (0.5 - i / (leaves.length - 1))}px, 0, 0)`, fan(i) || 'none'], 220 * k, 0, 'ease-out')))
    leaves.forEach((leaf, i) => { leaf.style.transform = fan(i) })
    el.classList.remove('is-cutting')
  }

  const cut = (f: number) => {
    // One release is one cut, even if the browser reports it twice.
    if (busy.current || performance.now() - cutAt.current < 300) return
    cutAt.current = performance.now()
    setAt(null)
    const index = Math.floor(Math.min(0.999, Math.max(0, f)) * n)
    if (!k || typeof table.current?.animate !== 'function') { onCut(index); return }
    busy.current = true
    void perform(f).then(() => {
      if (gone.current) return
      const pack = table.current?.querySelector('.cut-leaf')
      const to = home?.()
      if (pack && to) flyClone(pack, pack.getBoundingClientRect(), to, k, { duration: 300 })
      cutAt.current = performance.now()
      onCut(index)
      return spread()
    }).finally(() => { busy.current = false })
  }
  const where = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width))
  }
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (busy.current) return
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
    if (busy.current) return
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
        <span className="cut-table" ref={table}>
          {Array.from({ length: shown }, (_, i) => {
            const f = i / Math.max(1, shown - 1)
            // The deck parts either side of the finger, and the card under it stands proud.
            const lift = split < 0 ? '' : i === split ? ` translateY(${-tw * 0.3}px)` : ` translateX(${(i > split ? 1 : -1) * tw * 0.1}px)`
            return (
              <PlayingCard key={i} card={null} width={tw} label="" className="cut-leaf" style={{
                position: 'absolute', left: `calc(${f * 100}% - ${f * tw}px)`, transform: `${fan(i)}${lift}` || undefined,
              }} />
            )
          })}
        </span>
      </button>
      {hint && <p className="cut-how" role="status">Hold the deck and slide along it, then let go.</p>}
    </>
  )
})
