import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { BoardArt, festivePegs, PegLayer, type Move } from '../board/Board'
import { useFestive } from '../festive'
import { boardLayout, holeFor, type Pt, type Tracks } from '../board/layout'
import { buzz, play } from '../feedback'
import { SkunkWalk } from '../game/Moments'
import { useWide } from '../wide'
import { scores, type BoardGame } from './model'

/** How near a finger must land to pick a peg up, and how far above the finger the peg is held so it can be seen. Pixels. */
const REACH = 40
const LIFT = 46

/** `held` is where the peg is now. The state of the same name is what is drawn, and can be a movement behind. */
interface Grab { id: number; seat: number; peg: 0 | 1; x: number; y: number; left: number; top: number; held?: Held }
interface Held { seat: number; peg: 0 | 1; at: Pt; to: number; x: number; y: number }

/**
 * The board as large as the space allows, with pegs that can be dragged. On a phone it is turned lengthways; on a
 * wide screen it lies on its side, as it is drawn.
 */

export function Stage({ game, colours, names, moves, speed, skunks, locked, onDrop }: {
  game: BoardGame; colours: string[]; names: string[]; moves: Move[]; speed: number; skunks: number; locked: boolean
  onDrop: (seat: number, peg: 0 | 1, to: number) => void
}) {
  const festive = useFestive()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [held, setHeld] = useState<Held | null>(null)
  const grab = useRef<Grab | null>(null)
  const { target } = game
  const seats = game.players.length
  const layout = boardLayout(target, Math.max(2, Math.min(6, seats)) as Tracks, true)
  const look = useMemo(() => festivePegs(seats), [seats])
  const lying = useWide()
  const k = lying ? Math.min((size.w - 32) / layout.w, (size.h - 20) / layout.h) : Math.min((size.w - 24) / layout.h, (size.h - 16) / layout.w)
  // How much of the screen the board takes: across and down.
  const w = (lying ? layout.w : layout.h) * k, h = (lying ? layout.h : layout.w) * k
  const points = scores(game)

  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Turned a quarter clockwise, the board's length runs down the screen and its top edge is on the right.
  const toBoard = (x: number, y: number): Pt => (lying ? { x: x / k, y: y / k } : { x: y / k, y: (w - x) / k })
  const toScreen = (p: Pt) => (lying ? { x: p.x * k, y: p.y * k } : { x: w - p.y * k, y: p.x * k })
  /** Every place a peg can go, per player: the index is the score. */
  const holes = useMemo(
    () => Array.from({ length: seats }, (_, seat) => Array.from({ length: target + 1 }, (_, s) => holeFor(layout, seat, s, 0, target))),
    [layout, seats, target],
  )

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (locked || grab.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    let best = REACH
    let seat = -1
    let peg: 0 | 1 = 0
    game.pegs.forEach((pair, s) => ([0, 1] as const).forEach(p => {
      const at = toScreen(holeFor(layout, s, pair[p], p, target))
      const d = Math.hypot(at.x - x, at.y - y)
      if (d < best) { best = d; seat = s; peg = p }
    }))
    if (seat < 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    grab.current = { id: e.pointerId, seat, peg, x, y, left: r.left, top: r.top }
    play('tap')
  }
  const move = (e: PointerEvent) => {
    const g = grab.current
    if (!g || g.id !== e.pointerId) return
    const x = e.clientX - g.left, y = e.clientY - g.top
    const gone = Math.hypot(x - g.x, y - g.y)
    if (!g.held && gone < 6) return
    // Hold the peg above the finger, rising as the drag begins.
    const px = Math.max(0, Math.min(w, x)), py = Math.max(0, Math.min(h, y - Math.min(LIFT, gone)))
    const at = toBoard(px, py)
    let to = 0, near = Infinity
    holes[g.seat].forEach((p, s) => {
      const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2
      if (d < near) { near = d; to = s }
    })
    if (g.held && g.held.to !== to) buzz('light')
    g.held = { seat: g.seat, peg: g.peg, at, to, x: px, y: py }
    setHeld(g.held)
  }
  const end = (e: PointerEvent, drop: boolean) => {
    const g = grab.current
    if (g?.id !== e.pointerId) return
    grab.current = null
    setHeld(null)
    if (drop && g.held) onDrop(g.held.seat, g.held.peg, g.held.to)
  }

  const goal = held && toScreen(holes[held.seat][held.to])
  const gain = held ? held.to - points[held.seat] : 0
  return (
    <div className="sb-stage" ref={box}>
      {size.w > 0 && (
        <div className="sb-board" style={{ width: w, height: h }} role="group" aria-label={`Board. ${names.map((n, i) => `${n} ${points[i]}`).join(', ')}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={e => end(e, true)} onPointerCancel={e => end(e, false)}>
          {/* Laid out sideways and turned upright, so the normal board drawing can be used as it is. */}
          <div className={`sb-turned${lying ? ' is-flat' : ''}`} style={lying ? { width: w, height: h, left: 0, top: 0 } : { width: h, height: w, left: (w - h) / 2, top: (h - w) / 2 }}>
            <BoardArt layout={layout} theme={game.style} colours={colours} />
            <PegLayer layout={layout} pegs={game.pegs} colours={colours} target={target} moves={moves} speed={speed} held={held} shapes={festive ? look.shapes : undefined} gilded={festive ? look.gilded : undefined} />
          </div>
          {held && goal && <>
            <span className="sb-goal" style={{ transform: `translate(${goal.x}px, ${goal.y}px)`, ['--c' as string]: colours[held.seat] }} />
            <span className={`sb-tip${held.x > w / 2 ? ' is-left' : ''}`} style={{ transform: `translate(${held.x}px, ${held.y}px)` }}>
              <span><b className="num">{held.to}</b>{gain > 0 && <span className="num">+{gain}</span>}</span>
            </span>
          </>}
          {skunks > 0 && <SkunkWalk count={skunks} />}
        </div>
      )}
    </div>
  )
}
