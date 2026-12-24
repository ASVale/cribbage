import { seasonOf, today } from '../../store/season'
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { sideCount, sideOf } from '../../engine/sides'
import { sidePeople, sideName } from '../../engine/table'
import type { Players, SeatInfo } from '../../engine/types'
import type { Settings } from '../../store/types'
import { getData, useAppData } from '../../store/store'
import { play } from '../feedback'
import { whenIdle } from '../idle'
import { bean } from '../kit/people'
import { boardLayout, holeFor, walk, type BoardLayout, type Pt, type Tracks } from './layout'
import walnutGrain from './grain-walnut.webp'
import mapleGrain from './grain-maple.webp'
import slateGrain from './grain-slate.webp'
import './board.css'

interface BoardProps {
  scores: number[]
  prevScores: number[]
  seats: SeatInfo[]
  target: 121 | 61
  theme: Settings['board']
  /** Partners share one track (four or six seats). Without it every seat has its own. */
  pairs?: boolean
  /** Stood on end, its length running down the screen: beside the table on a wide screen. */
  turned?: boolean
}

/** Width over height of the board a game is drawn on, lying on its side. Stood on end it is the other way up. */
export function boardShape(target: 121 | 61, players: number, pairs: boolean, tall: boolean) {
  const l = boardLayout(target, Math.max(2, Math.min(6, sideCount({ players: players as Players, pairs }))) as Tracks, tall)
  return l.w / l.h
}

const THEMES = {
  walnut: { a: '#74492c', b: '#57351f', c: '#3e2414', grain: walnutGrain, hole: '#120a04', rim: 'rgb(255 214 170 / .2)', brass: '#d0a752', edge: '#2a170b' },
  maple: { a: '#e6c38d', b: '#d3a76d', c: '#bb8c55', grain: mapleGrain, hole: '#3a2412', rim: 'rgb(255 255 255 / .45)', brass: '#9b6b22', edge: '#8a6236' },
  slate: { a: '#535b61', b: '#3f464b', c: '#30363a', grain: slateGrain, hole: '#0b0d0f', rim: 'rgb(255 255 255 / .13)', brass: '#c9a24a', edge: '#1c2124' },
  cherry: { a: '#a04a34', b: '#7d3323', c: '#5a2016', grain: walnutGrain, hole: '#1a0805', rim: 'rgb(255 205 180 / .22)', brass: '#e0b25a', edge: '#3b130c' },
  ocean: { a: '#34789a', b: '#225a78', c: '#173f57', grain: slateGrain, hole: '#06141c', rim: 'rgb(200 235 255 / .2)', brass: '#e3c06a', edge: '#0f2c3d' },
  beans: { a: '#c9561c', b: '#b04410', c: '#8c330a', grain: mapleGrain, hole: '#260d03', rim: 'rgb(255 220 170 / .3)', brass: '#ffd98a', edge: '#5c2005' },
  // A Christmas jumper: knitted green, with its pattern drawn over it instead of a grain.
  jumper: { a: '#2c774c', b: '#1f5d3a', c: '#164a2c', grain: '', hole: '#05160c', rim: 'rgb(225 255 235 / .24)', brass: '#ffe9a8', edge: '#0c2a19' },
}

// Fetch the grain before the first game, so the board is complete the moment it appears.
whenIdle(() => { const g = THEMES[getData().settings.board].grain; if (g) new Image().src = g })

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

/** Height of the grain pictures in board units (scripts/make-grain.mjs). Shorter boards show the top part. */
const GRAIN_H = 204

/** Many circles as one path: the board has up to 360 holes, and hundreds of separate shapes are slow to create. */
const dots = (pts: Pt[], r: number, dy = 0) =>
  pts.map(p => `M${(p.x - r).toFixed(2)} ${(p.y + dy).toFixed(2)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('')

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '')

/** The pattern on the Christmas jumper board: zigzag bands, red stitches and snowflakes. Worked out once. */
const KNIT = (() => {
  const W = 420, H = 230
  let zig = '', dots = '', flakes = ''
  for (let y = 9; y < H; y += 44) {
    for (const dy of [0, 5]) {
      zig += `M0 ${y + dy}`
      for (let x = 6, up = true; x <= W; x += 6, up = !up) zig += `L${x} ${y + dy + (up ? -4 : 0)}`
    }
    for (let x = 6; x < W; x += 12) dots += `M${x - 1.2} ${y + 11}h2.4v2.4h-2.4z`
    for (let x = 18; x < W; x += 36) {
      const cy = y + 26
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI / 3) * k, dx = Math.cos(a) * 5, dy = Math.sin(a) * 5
        flakes += `M${(x - dx).toFixed(1)} ${(cy - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`
      }
    }
  }
  return { zig, dots, flakes }
})()

/** Baked beans lying about the beans board: x, y, turn, size. The same ones every time. */
const BEANS = Array.from({ length: 36 }, (_, i) => {
  const r = (n: number) => { const s = Math.sin((i + 1) * n) * 43758.5; return s - Math.floor(s) }
  return [((i % 12) + r(12.9) * 0.9) * 34, (Math.floor(i / 12) + r(78.2) * 0.9) * 68, Math.round(r(39.4) * 360), 1.7 + r(93.1) * 1.1] as const
})

/** The wood, inlays and holes. Drawn once per theme and size; pegs live on a separate layer above. */
export const BoardArt = memo(function BoardArt({ layout, theme, colours, turned }: {
  layout: BoardLayout; theme: Settings['board']; colours: string[]
  /** The drawing is shown turned a quarter clockwise: the letters on it are turned back, so they still read. */
  turned?: boolean
}) {
  const id = safeId(useId())
  const t = THEMES[theme]
  const { w, h, holes, start, finish, paths, marks, holeR } = layout
  const r = Number(holeR.toFixed(3)), fin = Number((holeR * 1.4).toFixed(3))
  const all = [...holes.flat(), ...start.flat()]
  return (
    <svg className="board-art" viewBox={`0 0 ${w} ${h}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0" stopColor={t.a} />
          <stop offset=".55" stopColor={t.b} />
          <stop offset="1" stopColor={t.c} />
        </linearGradient>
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
      {t.grain && <image href={t.grain} width={w} height={Math.max(GRAIN_H, h)} preserveAspectRatio="none" />}
      {theme === 'jumper' && <>
        <path d={KNIT.zig} fill="none" stroke="#fff8e6" strokeOpacity=".5" strokeWidth="1.1" strokeLinejoin="round" />
        <path d={KNIT.dots} fill="#e5534b" fillOpacity=".75" />
        <path d={KNIT.flakes} fill="none" stroke="#fff8e6" strokeOpacity=".55" strokeWidth=".8" strokeLinecap="round" />
      </>}
      {theme === 'beans' && BEANS.filter(([, y]) => y < h + 8).map(([x, y, turn, s], i) => (
        <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn}) scale(${s.toFixed(2)})`}>{bean}</g>
      ))}
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill={`url(#${id}v)`} />
      <rect x=".5" y=".5" width={w - 1} height={h - 1} rx="9" fill={`url(#${id}e)`} />
      {paths.map((d, i) => (
        <g key={i}>
          <path d={d} fill="none" stroke="#000" strokeOpacity={theme === 'beans' || theme === 'jumper' ? .6 : .28} strokeWidth={holeR * 3.4} strokeLinecap="round" transform="translate(0 .5)" />
          <path d={d} fill="none" stroke={colours[i]} strokeOpacity={theme === 'beans' || theme === 'jumper' ? .8 : .5} strokeWidth={holeR * 3.1} strokeLinecap="round" />
        </g>
      ))}
      {marks.map((m, i) => (
        <g key={i}>
          <line x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke={t.brass} strokeWidth="1.3" strokeLinecap="round" />
          {turned
            ? <text x={m.x1} y={m.y1 - 2.2 - m.label.length * 2} textAnchor="middle" dominantBaseline="central" fontSize="5.5" fontWeight="900" fill={t.brass} className="board-text"
              transform={`rotate(-90 ${m.x1} ${m.y1 - 2.2 - m.label.length * 2})`}>{m.label}</text>
            : <text x={m.x1} y={m.y1 - 1.8} textAnchor="middle" fontSize="5.5" fontWeight="900" fill={t.brass} className="board-text">{m.label}</text>}
        </g>
      ))}
      <path d={dots(all, r * 1.12, r * 0.28)} fill={t.rim} />
      <path d={dots(all, r)} fill={t.hole} />
      <circle cx={finish.x} cy={finish.y} r={holeR * 2.6} fill="none" stroke={t.brass} strokeWidth="1.2" />
      <path d={dots([finish], fin * 1.12, fin * 0.28)} fill={t.rim} />
      <path d={dots([finish], fin)} fill={t.hole} />
    </svg>
  )
})

type PegPos = [number, number]
export interface Move { seat: number; peg: 0 | 1; from: number; to: number; delay: number }

function initialPegs(scores: number[], prev: number[]): PegPos[] {
  return scores.map((s, i) => [Math.min(prev[i] ?? 0, s), s])
}

function sameSet(a: PegPos, x: number, y: number) {
  return (a[0] === x && a[1] === y) || (a[0] === y && a[1] === x)
}

const place = (p: Pt, l: BoardLayout, dy = 0) => `translate(${(p.x / l.w * 100).toFixed(3)}%, ${((p.y + dy) / l.h * 100).toFixed(3)}%)`

export function prefersReduced() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

const star = Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI / 5) * i - Math.PI / 2, d = i % 2 ? .56 : 1.3
  return `${i ? 'L' : 'M'}${(Math.cos(a) * d).toFixed(3)} ${(Math.sin(a) * d).toFixed(3)}`
}).join(' ') + ' Z'

/** Peg shapes that are won, drawn around 0,0 for a peg of radius 1. The classic peg is a plain round one. */
export const PEG_PATHS: Record<Exclude<Settings['peg'], 'classic'>, string> = {
  bean: 'M-1.25 .12 C-1.36 -1.08 1.36 -1.08 1.25 .12 C1.17 .96 .48 .92 0 .66 C-.48 .92 -1.17 .96 -1.25 .12 Z',
  heart: 'M0 1.15 C-1.62 -.05 -1.12 -1.24 0 -.44 C1.12 -1.24 1.62 -.05 0 1.15 Z',
  star,
  crown: 'M-1.15 .85 L-1.22 -.66 L-.52 -.06 L0 -1.02 L.52 -.06 L1.22 -.66 L1.15 .85 Z',
  cane: 'M-.55 1.3 L-.55 -.5 C-.55 -1.6 1.15 -1.6 1.15 -.5 L1.15 -.05 L.45 -.05 L.45 -.5 C.45 -.86 .15 -.86 .15 -.5 L.15 1.3 Z',
  pudding: 'M-1.25 .95 C-1.36 -1.2 1.36 -1.2 1.25 .95 Z',
  tree: 'M0 -1.35 L.78 -.38 L.42 -.38 L1.05 .5 L.3 .5 L.3 1.2 L-.3 1.2 L-.3 .5 L-1.05 .5 L-.42 -.38 L-.78 -.38 Z',
}
/** The pegs each track gets at Christmas. */
export const FESTIVE_PEGS = ['cane', 'pudding', 'tree'] as const satisfies readonly Settings['peg'][]
/**
 * The pegs of the first `n` tracks at Christmas. Six tracks need six that can be told apart: the same three shapes
 * again, the second time gilded (gold edge and a bright spark), and in a colour of their own.
 */
export const festivePegs = (n: number) => ({
  shapes: Array.from({ length: n }, (_, i): Settings['peg'] => FESTIVE_PEGS[i % 3]),
  gilded: Array.from({ length: n }, (_, i) => i >= 3),
})
/**
 * The Christmas pegs sit on a track of their own colour, on a busy jumper. They are drawn half as big again as the
 * others, with a cream edge all the way round and a dark line outside it, so each one stands clear of the board.
 */
const FESTIVE = new Set<Settings['peg']>(FESTIVE_PEGS)
/** A cream part drawn over some shapes: the stripes on the candy cane, the icing on the pudding. */
const PEG_TRIM: Partial<Record<Settings['peg'], string>> = {
  cane: 'M-.55 1 L.15 .56 L.15 .92 L-.55 1.3 Z M-.55 .3 L.15 -.14 L.15 .22 L-.55 .66 Z M-.5 -.72 L.02 -1.3 L.34 -1.3 L-.3 -.42 Z M.62 -1.2 L1.02 -.5 L.62 -.5 L.42 -.86 Z',
  pudding: 'M-1.06 -.12 C-.84 -1.3 .84 -1.3 1.06 -.12 C.86 .22 .62 -.3 .36 .1 C.12 .42 -.16 -.26 -.46 .14 C-.7 .4 -.92 .06 -1.06 -.12 Z',
}

/**
 * Pegs: two per player, at their resting holes. Each is its own element the size of the board with the peg drawn at its
 * corner, moved by a percentage of that size. The graphics chip can then slide a peg without redrawing anything.
 */
export function PegLayer({ layout, pegs, colours, target, moves, speed, held, shapes, gilded }: {
  layout: BoardLayout; pegs: PegPos[]; colours: string[]; target: number; moves?: Move[]; speed?: number
  /** Shape of each seat's pegs. Round when left out. */
  shapes?: Settings['peg'][]
  /** Festive pegs with a gold edge and a spark, so two tracks of one shape still differ. */
  gilded?: boolean[]
  /** A peg being dragged: drawn larger, at this point instead of in its hole. */
  held?: { seat: number; peg: 0 | 1; at: Pt } | null
}) {
  const id = safeId(useId())
  const refs = useRef(new Map<string, SVGSVGElement>())
  const r = layout.pegR
  const { w, h } = layout
  // Moving pegs are drawn last so they pass over the others.
  const moving = new Set([...(moves ?? []), ...(held ? [held] : [])].map(m => `${m.seat}-${m.peg}`))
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
      // Backwards (undo, a correction) the peg goes straight to its hole.
      const back = m.to < m.from
      const path = back ? [holeFor(layout, m.seat, m.to, m.peg, target)] : walk(layout, m.seat, m.from, m.to, m.peg, target)
      if (!path.length) continue
      const step = (back ? 240 : Math.min(85, 1900 / path.length)) * k
      const lift = 130 * k
      const duration = lift * 2 + step * path.length
      const tf = (p: Pt, s: number, dy = 0) => `${place(p, layout, dy)} scale(${s})`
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
    <div className="board-pegs" aria-hidden>
      {order.map(([seat, peg]) => {
        const key = `${seat}-${peg}`
        const fill = `${id}p${key}`
        const shape = shapes?.[seat] ?? 'classic'
        return (
          <svg
            key={key} className="peg" viewBox={`0 0 ${w} ${h}`} focusable="false"
            ref={el => { if (el) refs.current.set(key, el); else refs.current.delete(key) }}
            style={{ transform: held?.seat === seat && held.peg === peg ? `${place(held.at, layout)} scale(1.7)` : place(holeFor(layout, seat, pegs[seat][peg], peg, target), layout) }}
          >
            <radialGradient id={fill} cx=".38" cy=".32" r=".75">
              <stop offset="0" stopColor="#fff" stopOpacity=".9" />
              <stop offset=".18" style={{ stopColor: colours[seat] }} />
              <stop offset=".85" style={{ stopColor: colours[seat] }} />
              <stop offset="1" stopColor="#000" stopOpacity=".55" />
            </radialGradient>
            <ellipse cx={r * 0.35} cy={r * 0.55} rx={r * 1.1} ry={r * 0.95} fill="#000" opacity=".45" />
            {shape === 'classic'
              ? <>
                <circle r={r} fill={`url(#${fill})`} stroke="rgb(0 0 0 / .55)" strokeWidth={r * 0.16} />
                <ellipse cx={-r * 0.32} cy={-r * 0.38} rx={r * 0.32} ry={r * 0.22} fill="#fff" opacity=".7" />
              </>
              : FESTIVE.has(shape)
                ? <g transform={`scale(${(r * 1.8).toFixed(2)})`}>
                  <path d={PEG_PATHS[shape]} fill="none" stroke="rgb(0 0 0 / .8)" strokeWidth=".78" strokeLinejoin="round" />
                  <path d={PEG_PATHS[shape]} fill="none" stroke={gilded?.[seat] ? '#ffc93c' : '#fff8e6'} strokeWidth={gilded?.[seat] ? .62 : .5} strokeLinejoin="round" />
                  <path d={PEG_PATHS[shape]} fill={`url(#${fill})`} stroke="rgb(0 0 0 / .55)" strokeWidth=".1" strokeLinejoin="round" />
                  {PEG_TRIM[shape] && <path d={PEG_TRIM[shape]} fill={gilded?.[seat] ? '#ffe9a8' : '#fff8e6'} />}
                  {gilded?.[seat] && <circle cx=".95" cy="-.95" r=".3" fill="#fffbe8" stroke="#ffc93c" strokeWidth=".1" />}
                </g>
                : <g transform={`scale(${(r * 1.2).toFixed(2)})`}>
                  <path d={PEG_PATHS[shape]} fill={`url(#${fill})`} stroke="rgb(0 0 0 / .6)" strokeWidth=".15" strokeLinejoin="round" />
                  {PEG_TRIM[shape] && <path d={PEG_TRIM[shape]} fill="#fff8e6" />}
                </g>}
          </svg>
        )
      })}
    </div>
  )
}

/** Realistic cribbage board with leapfrogging pegs. Tap it to open a large view. */
export const Board = memo(function Board({ scores: seatScores, prevScores: seatPrev, seats, target, theme: chosen, pairs, turned }: BoardProps) {
  const { settings, profile } = useAppData()
  // At Christmas the board is the jumper and everybody's pegs are festive, on this phone only.
  const festive = settings.festive && seasonOf(today()) === 'christmas'
  const theme = festive ? 'jumper' : chosen
  // One track for each side. Partners share a score, so a side's pegs are the first seat's.
  const config = { players: seats.length as Players, pairs: !!pairs }
  const tracks = Math.max(2, Math.min(6, sideCount(config))) as Tracks
  const scoreKey = seatScores.slice(0, tracks).join(','), prevKey = seatPrev.slice(0, tracks).join(',')
  const scores = useMemo(() => seatScores.slice(0, tracks), [scoreKey, tracks])   // eslint-disable-line react-hooks/exhaustive-deps
  const prevScores = useMemo(() => seatPrev.slice(0, tracks), [prevKey, tracks])   // eslint-disable-line react-hooks/exhaustive-deps
  const roomy = useTall()
  // Stood on end the board has the whole height of the screen, so it is always the roomier one.
  const tall = roomy || !!turned
  const layout = boardLayout(target, tracks, tall)
  const colours = useMemo(() => Array.from({ length: tracks }, (_, i) => `var(--peg-${i})`), [tracks])
  // The owner of this phone plays with the pegs they chose; everybody else's stay round.
  const me = seats.findIndex(s => s.kind === 'human' && (s.id === profile?.id || s.mate?.id === profile?.id))
  const mine = me < 0 ? -1 : sideOf(config, me)
  const gilded = useMemo(() => festivePegs(tracks).gilded, [tracks])
  const shapes = useMemo(() => (festive ? festivePegs(tracks).shapes : Array.from({ length: tracks }, (_, i): Settings['peg'] => (i === mine ? settings.peg : 'classic'))), [tracks, mine, settings.peg, festive])
  const sides = useMemo(() => sidePeople(config, seats).map(sideName), [seats, config.players, config.pairs])   // eslint-disable-line react-hooks/exhaustive-deps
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
  }, [scores, prevScores, target, tracks])

  const names = sides.map((n, i) => `${n} ${scores[i] ?? 0}`).join(', ')
  return (
    <>
      <button type="button" className={`board${turned ? ' is-turned' : ''}`} onClick={() => setZoom(true)} aria-label={`Board. ${names}. Tap to enlarge.`}
        style={{ aspectRatio: turned ? `${layout.h} / ${layout.w}` : `${layout.w} / ${layout.h}` }}>
        {/* Stood on end: drawn lying down as always and turned a quarter, like the full-screen board. Its box is as
            wide as the button is high, so both sizes are given as shares of the button. */}
        <span className="board-lie" style={turned ? { width: `${(layout.w / layout.h) * 100}%`, height: `${(layout.h / layout.w) * 100}%` } : undefined}>
          <BoardArt layout={layout} theme={theme} colours={colours} turned={turned} />
          <PegLayer layout={layout} pegs={pegs} colours={colours} target={target} moves={moves} speed={speed} shapes={shapes} gilded={festive ? gilded : undefined} />
        </span>
      </button>
      {zoom && <BoardZoom layout={layout} theme={theme} colours={colours} shapes={shapes} gilded={festive ? gilded : undefined} pegs={pegs} target={target} sides={sides} scores={scores} onClose={() => setZoom(false)} />}
    </>
  )
})

/** Full-screen board, turned lengthways, with pinch, drag and double-tap zoom. */
function BoardZoom({ layout, theme, colours, shapes, gilded, pegs, target, sides, scores, onClose }: {
  shapes: Settings['peg'][]; gilded?: boolean[]
  layout: BoardLayout; theme: Settings['board']; colours: string[]; pegs: PegPos[]; target: number
  /** Everyone on each track, as one name ("Alex and Rachel"). */
  sides: string[]; scores: number[]; onClose: () => void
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

  // On a phone the board is turned 90 degrees, so its length runs down the screen. A screen wider than it is high
  // (a tablet held sideways) shows it lying down, which is then the larger of the two.
  const lying = size.w > size.h
  const k = lying ? Math.min((size.w - 32) / layout.w, (size.h - 150) / layout.h) : Math.min((size.w - 32) / layout.h, (size.h - 150) / layout.w)
  const bw = layout.w * k, bh = layout.h * k
  // The space the board takes on the screen: across and down.
  const fw = lying ? bw : bh, fh = lying ? bh : bw

  const clamp = (v: { s: number; x: number; y: number }) => {
    const s = Math.min(4, Math.max(1, v.s))
    const mx = (fw * s - fw) / 2 + 20, my = (fh * s - fh) / 2 + 20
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
          {sides.map((name, i) => (
            <span key={i} className="board-zoom-player">
              <span className="board-zoom-dot" style={{ background: colours[i] }} aria-hidden />
              <span className="board-zoom-name">{name}</span>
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
          <div className="board-zoom-foot" style={{ width: fw, height: fh }}>
            <div className="board-zoom-board" style={{ width: bw, height: bh, left: (fw - bw) / 2, top: (fh - bh) / 2, transform: lying ? undefined : 'rotate(90deg)' }}>
              <BoardArt layout={layout} theme={theme} colours={colours} />
              <PegLayer layout={layout} pegs={pegs} colours={colours} target={target} shapes={shapes} gilded={gilded} />
            </div>
          </div>
        </div>
      </div>
      <p className="board-zoom-hint small dim">Pinch or double-tap to zoom. First to {target}.</p>
    </div>,
    document.body,
  )
}
