/**
 * Geometry of a continuous long board: straight legs joined by U-turns, holes in groups of five,
 * the turns carrying a group each, like a real serpentine three-track board.
 *
 * 121: legs of 25, 25, 25 and 30 holes with three turns of 5 (120 holes), finish hole 121.
 *  61: legs of 25 and 30 with one turn of 5 (60 holes), finish hole 61.
 * Legs alternate direction; the first starts at the top left beside the start holes, and the last
 * runs right to left, past the start area, to the finishing hole.
 */

export interface Pt { x: number; y: number }

export interface BoardLayout {
  w: number
  h: number
  /** holes[track][i] is hole i + 1. */
  holes: Pt[][]
  /** Two start holes per track. */
  start: Pt[][]
  finish: Pt
  /** Track centre lines for the coloured inlays. */
  paths: string[]
  /** Lines across the tracks: skunk (and double skunk on a full board). */
  marks: { x1: number; y1: number; x2: number; y2: number; label: string }[]
  /** Hole size and peg size in board units. */
  holeR: number
  pegR: number
}

export const BOARD_W = 400

const cache = new Map<string, BoardLayout>()

/** `tall`: wider row spacing, larger holes and pegs, for tall phones where the board can be about 200px high. */
export function boardLayout(target: 121 | 61, tracks: 2 | 3, tall = false): BoardLayout {
  const key = `${target}:${tracks}:${tall}`
  const hit = cache.get(key)
  if (hit) return hit

  const long = target === 121
  const legs = long ? [25, 25, 25, 30] : [25, 30]
  const ts = long ? (tracks === 3 ? (tall ? 12 : 9) : (tall ? 17 : 13)) : (tracks === 3 ? (tall ? 17 : 13) : (tall ? 23 : 18))   // track spacing
  const rIn = long ? (tracks === 3 ? (tall ? 13 : 10) : (tall ? 15 : 12)) : (tracks === 3 ? (tall ? 18 : 14) : (tall ? 20 : 16))  // inner turn radius
  const span = (tracks - 1) * ts
  const legPitch = span + 2 * rIn
  const margin = long ? 13 : 15
  const h = margin * 2 + (legs.length - 1) * legPitch + span

  // Horizontal: left area (start holes, last group, finish), 25-hole legs, right turns.
  const W = BOARD_W
  const leftRoom = 7.85     // in hole pitches
  const rOut = rIn + span
  // 27 pitches of leg (24 + 4 group gaps of .75), plus .5 pitch to the turn centre.
  const p = (W - 2 * margin + 4 - rOut - 4) / (leftRoom + 27 + 0.5)
  const gap = 0.75 * p
  const xL = margin + leftRoom * p
  const xR = xL + 24 * p + 4 * gap
  const cxR = xR + 0.5 * p
  const cxL = xL - 0.5 * p

  const rowY = (leg: number, row: number) => margin + leg * legPitch + row * ts
  const rowOf = (leg: number, t: number) => (leg % 2 === 0 ? t : tracks - 1 - t)
  const along = (j: number) => j * p + Math.floor(j / 5) * gap

  const holes: Pt[][] = []
  const paths: string[] = []
  for (let t = 0; t < tracks; t++) {
    const out: Pt[] = []
    let d = ''
    legs.forEach((n, leg) => {
      const y = rowY(leg, rowOf(leg, t))
      const rightward = leg % 2 === 0
      for (let j = 0; j < n; j++) out.push({ x: rightward ? xL + along(j) : xR - along(j), y })
      if (leg === 0) d += `M${(xL - 3.7 * p).toFixed(1)} ${y.toFixed(1)} `
      if (leg === legs.length - 1) return
      // Turn to the next leg: centre between this leg's last row and the next leg's first row.
      const cy = rowY(leg, tracks - 1) + rIn
      const r = cy - y
      const cx = rightward ? cxR : cxL
      d += `L${cx.toFixed(1)} ${y.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${rightward ? 1 : 0} ${cx.toFixed(1)} ${(cy + r).toFixed(1)} `
      for (let k = 0; k < 5; k++) {
        const a = ((18 + 36 * k) * Math.PI) / 180
        out.push({ x: cx + (rightward ? 1 : -1) * r * Math.sin(a), y: cy - r * Math.cos(a) })
      }
    })
    holes.push(out)
    paths.push(d)
  }

  const lastLeg = legs.length - 1
  const lastMid = rowY(lastLeg, (tracks - 1) / 2)
  const finish = { x: xR - along(29) - 1.9 * p, y: lastMid }
  for (let t = 0; t < tracks; t++) {
    const last = holes[t][holes[t].length - 1]
    paths[t] += `L${last.x.toFixed(1)} ${last.y.toFixed(1)} Q${(finish.x + 0.9 * p).toFixed(1)} ${last.y.toFixed(1)} ${finish.x.toFixed(1)} ${finish.y.toFixed(1)}`
  }

  const start = Array.from({ length: tracks }, (_, t) => {
    const y = rowY(0, t)
    return [{ x: xL - 2.4 * p, y }, { x: xL - 3.5 * p, y }]
  })

  // Skunk line between the last turn and the final leg (90|91, or 30|31 on a short board).
  const marks: BoardLayout['marks'] = []
  const across = (x: number, leg: number, label: string) =>
    marks.push({ x1: x, y1: rowY(leg, 0) - ts * 0.55, x2: x, y2: rowY(leg, tracks - 1) + ts * 0.55, label })
  across(xR + 0.6 * p, lastLeg, 'S')
  if (long) across(xL - 0.6 * p, 2, 'SS')

  const layout: BoardLayout = {
    w: W, h, holes, start, finish, paths, marks,
    holeR: tall ? Math.min(2.45, p * 0.25) : Math.min(2.1, p * 0.2),
    pegR: tall ? Math.min(4.3, ts * 0.38, p * 0.43) : Math.min(3.6, ts * 0.38, p * 0.36),
  }
  cache.set(key, layout)
  return layout
}

/** Where a peg sits for a score. Score 0 is a start hole (one per peg). */
export function holeFor(layout: BoardLayout, track: number, score: number, peg: 0 | 1, target: number): Pt {
  if (score <= 0) return layout.start[track][peg]
  if (score >= target) return layout.finish
  return layout.holes[track][score - 1]
}

/** Every hole a peg passes on its way from one score to another, the destination included. */
export function walk(layout: BoardLayout, track: number, from: number, to: number, peg: 0 | 1, target: number): Pt[] {
  const out: Pt[] = []
  for (let s = Math.max(from, 0) + 1; s <= Math.min(to, target); s++) out.push(holeFor(layout, track, s, peg, target))
  return out
}
