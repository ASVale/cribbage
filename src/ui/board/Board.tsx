import { memo, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { SeatInfo } from '../../engine/types'
import type { Settings } from '../../store/types'
import { useAppData } from '../../store/store'
import { play } from '../feedback'
import { boardLayout, holeFor, walk, type BoardLayout, type Pt } from './layout'
import './board.css'

interface BoardProps {
  scores: number[]
  prevScores: number[]
  seats: SeatInfo[]
  target: 121 | 61
  theme: Settings['board']
}

const THEMES = {
  walnut: { a: '#74492c', b: '#57351f', c: '#3e2414', grain: '#241308', grainK: 2.4, freq: '0.005 0.2', hole: '#120a04', rim: 'rgb(255 214 170 / .2)', brass: '#d0a752', edge: '#2a170b' },
  maple: { a: '#e6c38d', b: '#d3a76d', c: '#bb8c55', grain: '#93653a', grainK: 2.0, freq: '0.006 0.18', hole: '#3a2412', rim: 'rgb(255 255 255 / .45)', brass: '#9b6b22', edge: '#8a6236' },
  slate: { a: '#535b61', b: '#3f464b', c: '#30363a', grain: '#1a1f22', grainK: 1.6, freq: '0.045 0.06', hole: '#0b0d0f', rim: 'rgb(255 255 255 / .13)', brass: '#c9a24a', edge: '#1c2124' },
}

/** Tall phones get the roomier board. */
function useTall() {
  const q = '(min-height: 740px)'
  const [tall, setTall] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const on = () => setTall(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return tall
}

const tracksFor = (seats: SeatInfo[]) => (seats.length >= 3 ? 3 : 2) as 2 | 3
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '')

/** The wood, inlays and holes. Drawn once per theme and size; pegs live on a separate layer above. */
const BoardArt = memo(function BoardArt({ layout, theme, colours }: { layout: BoardLayout; theme: Settings['board']; colours: string[] }) {
  const id = safeId(useId())
  const t = THEMES[theme]
  const { w, h, holes, start, finish, paths, marks, holeR } = layout
  const hole = (pt: Pt, k: string, r = holeR) => (
    <g key={k}>
      <circle cx={pt.x} cy={pt.y + r * 0.28} r={r * 1.12} fill={t.rim} />
      <circle cx={pt.x} cy={pt.y} r={r} fill={t.hole} />
    </g>
  )
  return (
    <svg className="board-art" viewBox={`0 0 ${w} ${h}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0" stopColor={t.a} />
          <stop offset=".55" stopColor={t.b} />
          <stop offset="1" stopColor={t.c} />
        </linearGradient>
        <filter id={`${id}g`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency={t.freq} numOctaves={3} seed={11} result="n" />
          <feColorMatrix in="n" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${t.grainK} 0 0 0 -${(t.grainK * 0.42).toFixed(2)}`} result="a" />
          <feFlood floodColor={t.grain} />
          <feComposite in2="a" operator="in" result="g" />
          <feComposite in="g" in2="SourceGraphic" operator="in" />
        </filter>
        <radialGradient id={`${id}v`} cx=".5" cy=".5" r=".75">
          <stop offset=".6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".38" />
        </radialGradient>
        <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".05" stopColor="#fff" stopOpacity="0" />
          <stop offset=".94" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".35" />
        </linearGradient>
      </defs>
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill={`url(#${id}w)`} stroke={t.edge} />
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill="#000" filter={`url(#${id}g)`} />
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill={`url(#${id}v)`} />
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill={`url(#${id}e)`} />
      {paths.map((d, i) => (
        <g key={i}>
          <path d={d} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth={holeR * 3.4} strokeLinecap="round" transform="translate(0 .5)" />
          <path d={d} fill="none" stroke={colours[i]} strokeOpacity=".5" strokeWidth={holeR * 3.1} strokeLinecap="round" />
        </g>
      ))}
      {marks.map((m, i) => (
        <g key={i}>
          <line x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke={t.brass} strokeWidth="1.3" strokeLinecap="round" />
          <text x={m.x1} y={m.y1 - 1.8} textAnchor="middle" fontSize="5.5" fontWeight="900" fill={t.brass} className="board-text">{m.label}</text>
        </g>
      ))}
      {holes.map((track, ti) => track.map((pt, i) => hole(pt, `${ti}-${i}`)))}
      {start.map((pair, ti) => pair.map((pt, i) => hole(pt, `s${ti}-${i}`)))}
      <circle cx={finish.x} cy={finish.y} r={holeR * 2.6} fill="none" stroke={t.brass} strokeWidth="1.2" />
      {hole(finish, 'fin', holeR * 1.4)}
    </svg>
  )
})

type PegPos = [number, number]
interface Move { seat: number; peg: 0 | 1; from: number; to: number; delay: number }

function initialPegs(scores: number[], prev: number[]): PegPos[] {
  return scores.map((s, i) => [Math.min(prev[i] ?? 0, s), s])
}

function sameSet(a: PegPos, x: number, y: number) {
  return (a[0] === x && a[1] === y) || (a[0] === y && a[1] === x)
}

function prefersReduced() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Pegs: two per player, rendered at their resting holes. Moves are animated with the Web Animations API on transforms only. */
function PegLayer({ layout, pegs, colours, target, moves, speed }: {
  layout: BoardLayout; pegs: PegPos[]; colours: string[]; target: number; moves?: Move[]; speed?: number
}) {
  const id = safeId(useId())
  const refs = useRef(new Map<string, SVGGElement>())
  const r = layout.pegR
  // Moving pegs are drawn last so they pass over the others.
  const moving = new Set((moves ?? []).map(m => `${m.seat}-${m.peg}`))
  const all = pegs.flatMap((_, seat) => [[seat, 0], [seat, 1]] as [number, 0 | 1][])
  const order = [...all.filter(([s, p]) => !moving.has(`${s}-${p}`)), ...all.filter(([s, p]) => moving.has(`${s}-${p}`))]

  useLayoutEffect(() => {
    if (!moves?.length) return
    const k = speed ?? 1
    const timers: number[] = []
    for (const m of moves) {
      const el = refs.current.get(`${m.seat}-${m.peg}`)
      if (!el || typeof el.animate !== 'function') continue
      const startPt = holeFor(layout, m.seat, m.from, m.peg, target)
      const path = walk(layout, m.seat, m.from, m.to, m.peg, target)
      if (!path.length) continue
      const step = Math.min(85, 1900 / path.length) * k
      const lift = 130 * k
      const duration = lift * 2 + step * path.length
      const tf = (p: Pt, s: number, dy = 0) => `translate(${p.x}px, ${p.y + dy}px) scale(${s})`
      const frames: Keyframe[] = [
        { transform: tf(startPt, 1), offset: 0 },
        { transform: tf(startPt, 1.4, -1.2), offset: lift / duration, easing: 'ease-in-out' },
        ...path.map((p, i) => ({ transform: tf(p, 1.4, -1.2), offset: (lift + step * (i + 1)) / duration, easing: 'ease-in-out' })),
        { transform: tf(path[path.length - 1], 1), offset: 1 },
      ]
      el.animate(frames, { duration, delay: m.delay * k, fill: 'backwards', easing: 'linear' })
      timers.push(window.setTimeout(() => play('peg'), (m.delay * k) + duration - 40))
    }
    return () => timers.forEach(clearTimeout)
  }, [moves, layout, target, speed])

  return (
    <svg className="board-pegs" viewBox={`0 0 ${layout.w} ${layout.h}`} aria-hidden focusable="false">
      <defs>
        {colours.map((c, i) => (
          <radialGradient key={i} id={`${id}p${i}`} cx=".38" cy=".32" r=".75">
            <stop offset="0" stopColor="#fff" stopOpacity=".9" />
            <stop offset=".18" style={{ stopColor: c }} />
            <stop offset=".85" style={{ stopColor: c }} />
            <stop offset="1" stopColor="#000" stopOpacity=".55" />
          </radialGradient>
        ))}
      </defs>
      {order.map(([seat, peg]) => {
        const score = pegs[seat][peg]
        const pt = holeFor(layout, seat, score, peg, target)
        return (
          <g
            key={`${seat}-${peg}`} className="peg"
            ref={el => { if (el) refs.current.set(`${seat}-${peg}`, el); else refs.current.delete(`${seat}-${peg}`) }}
            style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }}
          >
            <ellipse cx={r * 0.35} cy={r * 0.55} rx={r * 1.1} ry={r * 0.95} fill="#000" opacity=".45" />
            <circle r={r} fill={`url(#${id}p${seat})`} stroke="rgb(0 0 0 / .55)" strokeWidth={r * 0.16} />
            <ellipse cx={-r * 0.32} cy={-r * 0.38} rx={r * 0.32} ry={r * 0.22} fill="#fff" opacity=".7" />
          </g>
        )
      })}
    </svg>
  )
}

/** Realistic cribbage board with leapfrogging pegs. Tap it to open a large view. */
export const Board = memo(function Board({ scores, prevScores, seats, target, theme }: BoardProps) {
  const { settings } = useAppData()
  const tracks = tracksFor(seats)
  const tall = useTall()
  const layout = boardLayout(target, tracks, tall)
  const colours = seats.map((_, i) => `var(--peg-${i})`)
  const [pegs, setPegs] = useState<PegPos[]>(() => initialPegs(scores, prevScores))
  const [moves, setMoves] = useState<Move[]>([])
  const [zoom, setZoom] = useState(false)
  const speed = prefersReduced() ? 0 : settings.speed === 'fast' ? 0.5 : 1

  // Work out which peg moves when scores change. The rear peg leapfrogs the front one.
  useLayoutEffect(() => {
    const next: PegPos[] = []
    const mv: Move[] = []
    let changed = false
    scores.forEach((score, seat) => {
      const prev = Math.min(prevScores[seat] ?? 0, score)
      const cur = pegs[seat] ?? [0, 0]
      if (sameSet(cur, prev, score)) { next.push(cur); return }
      changed = true
      const rear: 0 | 1 = cur[0] <= cur[1] ? 0 : 1
      const front: 0 | 1 = rear === 0 ? 1 : 0
      const pos: PegPos = [...cur]
      if (cur[front] === prev && score > prev) {
        mv.push({ seat, peg: rear, from: cur[rear], to: score, delay: 0 })
        pos[rear] = score
      } else if (prev > cur[front] && score > prev) {
        mv.push({ seat, peg: rear, from: cur[rear], to: prev, delay: 0 })
        const first = walk(layout, seat, cur[rear], prev, rear, target).length
        mv.push({ seat, peg: front, from: cur[front], to: score, delay: 260 + Math.min(85, 1900 / Math.max(first, 1)) * first })
        pos[rear] = prev
        pos[front] = score
      } else {
        pos[0] = prev
        pos[1] = score
      }
      next.push(pos)
    })
    if (!changed && next.length === pegs.length) return
    setPegs(next)
    setMoves(speed > 0 ? mv : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores.join(','), prevScores.join(','), target, tracks])

  const names = seats.map((s, i) => `${s.name} ${scores[i] ?? 0}`).join(', ')
  return (
    <>
      <button type="button" className="board" onClick={() => setZoom(true)} aria-label={`Board. ${names}. Tap to enlarge.`}
        style={{ aspectRatio: `${layout.w} / ${layout.h}` }}>
        <BoardArt layout={layout} theme={theme} colours={colours} />
        <PegLayer layout={layout} pegs={pegs} colours={colours} target={target} moves={moves} speed={speed} />
      </button>
      {zoom && <BoardZoom layout={layout} theme={theme} colours={colours} pegs={pegs} target={target} seats={seats} scores={scores} onClose={() => setZoom(false)} />}
    </>
  )
})

/** Full-screen board, turned lengthways, with pinch, drag and double-tap zoom. */
function BoardZoom({ layout, theme, colours, pegs, target, seats, scores, onClose }: {
  layout: BoardLayout; theme: Settings['board']; colours: string[]; pegs: PegPos[]; target: number
  seats: SeatInfo[]; scores: number[]; onClose: () => void
}) {
  const [view, setView] = useState({ s: 1, x: 0, y: 0 })
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; s: number } | null>(null)
  const lastTap = useRef(0)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('resize', onResize)
    document.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey) }
  }, [onClose])

  // Board turned 90 degrees: its length runs down the screen.
  const k = Math.min((size.w - 32) / layout.h, (size.h - 150) / layout.w)
  const bw = layout.w * k, bh = layout.h * k

  const clamp = (v: { s: number; x: number; y: number }) => {
    const s = Math.min(4, Math.max(1, v.s))
    const mx = (bh * s - bh) / 2 + 20, my = (bw * s - bw) / 2 + 20
    return { s, x: s === 1 ? 0 : Math.max(-mx, Math.min(mx, v.x)), y: s === 1 ? 0 : Math.max(-my, Math.min(my, v.y)) }
  }
  const down = (e: RPointerEvent) => {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }
    } else {
      const now = Date.now()
      if (now - lastTap.current < 300) setView(v => clamp(v.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.4, x: 0, y: 0 }))
      lastTap.current = now
    }
  }
  const move = (e: RPointerEvent) => {
    const old = pts.current.get(e.pointerId)
    if (!old) return
    const cur = { x: e.clientX, y: e.clientY }
    pts.current.set(e.pointerId, cur)
    if (pts.current.size === 2 && pinch.current) {
      const [a, b] = [...pts.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const s = pinch.current.s * (d / pinch.current.d)
      setView(v => clamp({ ...v, s }))
    } else if (pts.current.size === 1) {
      setView(v => clamp({ ...v, x: v.x + cur.x - old.x, y: v.y + cur.y - old.y }))
    }
  }
  const up = (e: RPointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2) pinch.current = null
  }

  return createPortal(
    <div className="board-zoom" role="dialog" aria-modal="true" aria-label="Board">
      <div className="board-zoom-head">
        <div className="board-zoom-legend">
          {seats.map((s, i) => (
            <span key={s.id + i} className="board-zoom-player">
              <span className="board-zoom-dot" style={{ background: colours[i] }} aria-hidden />
              <span className="board-zoom-name">{s.name}</span>
              <b className="num">{scores[i] ?? 0}</b>
            </span>
          ))}
        </div>
        <button ref={closeRef} type="button" className="board-zoom-close" onClick={onClose} aria-label="Close board">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="board-zoom-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="board-zoom-pan" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          <div className="board-zoom-foot" style={{ width: bh, height: bw }}>
            <div className="board-zoom-board" style={{ width: bw, height: bh, left: (bh - bw) / 2, top: (bw - bh) / 2, transform: 'rotate(90deg)' }}>
              <BoardArt layout={layout} theme={theme} colours={colours} />
              <PegLayer layout={layout} pegs={pegs} colours={colours} target={target} />
            </div>
          </div>
        </div>
      </div>
      <p className="board-zoom-hint small dim">Pinch or double-tap to zoom. First to {target}.</p>
    </div>,
    document.body,
  )
}
