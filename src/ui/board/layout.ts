/**
 * Geometry of a continuous-track board, shaped like the real ones: out along one edge, round the far end,
 * back along the other edge, round a tight turn, and home up the middle to the finishing hole.
 * Holes are in groups of five and the turns carry groups too.
 *
 * 121: 35 out, 10 on the far turn, 35 back, 5 on the tight turn, 35 up the middle (120), finish hole 121.
 *  61: 15 out, 10 on the far turn, 15 back, 5 on the tight turn, 15 up the middle (60), finish hole 61.
 * Drawn lying on its side: out along the top from the left, back along the bottom, home along the middle.
 * The first track is the outside one all the way round, so it ends up the top row of the middle lane.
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

/** How many tracks a board can have: one per side, so up to six. */
export type Tracks = 2 | 3 | 4 | 5 | 6

const cache = new Map<string, BoardLayout>()

/** `tall`: wider row spacing, larger holes and pegs, for tall phones where the board can be about 200px high. */
export function boardLayout(target: 121 | 61, tracks: Tracks, tall = false): BoardLayout {
  const key = `${target}:${tracks}:${tall}`
  const hit = cache.get(key)
  if (hit) return hit

  const long = target === 121
  const lane = long ? 35 : 15          // holes out, back, and up the middle
  const far = 10                       // holes on the far turn
  const home = lane
  // Two and three tracks keep the spacing they have always had. From four, the lanes pack tighter and the turn is
  // a little smaller, so that six tracks still fit a board no taller than a phone can spare.
  const many = tracks > 3
  const ts = many
    ? (long ? (tall ? [10.4, 9.6, 9] : [8.6, 8, 7.5]) : (tall ? [11.4, 10.4, 9.6] : [9.4, 8.8, 8.2]))[tracks - 4]
    : long ? (tracks === 3 ? (tall ? 12 : 9.5) : (tall ? 17 : 14)) : (tracks === 3 ? (tall ? 15 : 12) : (tall ? 20 : 16))   // track spacing
  const rIn = many ? (long ? (tall ? 11 : 10) : (tall ? 11.5 : 10.5)) : long ? (tall ? 13 : 10) : (tall ? 16 : 13)   // inside radius of the tight turn
  const span = (tracks - 1) * ts
  const edge = 9
  const margin = long ? 13 : 15
  // Three lanes with a gap of 2 * rIn between them, so the middle lane sits on the centre line.
  const h = margin * 2 + 3 * span + 4 * rIn
  const cy = h / 2
  const rOut = (3 * span + 4 * rIn) / 2          // far turn, outside track
  const cy2 = cy + span / 2 + rIn                // centre of the tight turn, between the middle and bottom lanes

  // Horizontal: start holes or the tight turn on the left, the far turn on the right.
  const W = BOARD_W
  const gaps = lane / 5 - 1
  const G = 0.5                                  // gap between groups of five, in hole pitches
  const p = Math.min(
    (W - 2 * edge - 2 - rOut) / (lane - 1 + gaps * G + 4),
    (W - 2 * edge - rOut - rIn - span) / (lane - 1 + gaps * G + 1),
  )
  const gap = G * p
  const along = (j: number) => j * p + Math.floor(j / 5) * gap
  const xR = W - edge - rOut - 0.5 * p
  const xL = xR - along(lane - 1)
  const cxR = xR + 0.5 * p
  const cxL = xL - 0.5 * p

  const yTop = (t: number) => margin + t * ts
  const rFar = (t: number) => rOut - t * ts
  const yBottom = (t: number) => cy + rFar(t)
  const rTight = (t: number) => rIn + (tracks - 1 - t) * ts
  const yMid = (t: number) => cy2 - rTight(t)

  const holes: Pt[][] = []
  const paths: string[] = []
  const f = (n: number) => n.toFixed(1)
  const lastX = xL + along(home - 1)
  const finish = { x: lastX + 1.9 * p, y: cy }
  for (let t = 0; t < tracks; t++) {
    const out: Pt[] = []
    for (let j = 0; j < lane; j++) out.push({ x: xL + along(j), y: yTop(t) })
    for (let k = 0; k < far; k++) {
      const a = ((k + 0.5) * Math.PI) / far
      out.push({ x: cxR + rFar(t) * Math.sin(a), y: cy - rFar(t) * Math.cos(a) })
    }
    for (let j = 0; j < lane; j++) out.push({ x: xR - along(j), y: yBottom(t) })
    for (let k = 0; k < 5; k++) {
      const a = ((k + 0.5) * Math.PI) / 5
      out.push({ x: cxL - rTight(t) * Math.sin(a), y: cy2 + rTight(t) * Math.cos(a) })
    }
    for (let j = 0; j < home; j++) out.push({ x: xL + along(j), y: yMid(t) })
    holes.push(out)
    paths.push(
      `M${f(xL - 3.7 * p)} ${f(yTop(t))} L${f(cxR)} ${f(yTop(t))} A${f(rFar(t))} ${f(rFar(t))} 0 0 1 ${f(cxR)} ${f(yBottom(t))} `
      + `L${f(cxL)} ${f(yBottom(t))} A${f(rTight(t))} ${f(rTight(t))} 0 0 1 ${f(cxL)} ${f(yMid(t))} `
      + `L${f(lastX)} ${f(yMid(t))} Q${f(finish.x - 0.9 * p)} ${f(yMid(t))} ${f(finish.x)} ${f(finish.y)}`,
    )
  }

  const start = Array.from({ length: tracks }, (_, t) => [{ x: xL - 2.4 * p, y: yTop(t) }, { x: xL - 3.5 * p, y: yTop(t) }])

  // Skunk lines: after 90 on the way home (30 on a short board, on the way back), and after 60 for a double skunk.
  const marks: BoardLayout['marks'] = []
  const across = (x: number, y: (t: number) => number, label: string) => {
    const ys = [y(0), y(tracks - 1)]
    marks.push({ x1: x, y1: Math.min(...ys) - ts * 0.55, x2: x, y2: Math.max(...ys) + ts * 0.55, label })
  }
  const between = (j: number) => along(j) + (p + gap) / 2
  if (long) {
    across(xL + between(4), yMid, 'S')
    across(xR - between(14), yBottom, 'SS')
  } else across(xR - between(4), yBottom, 'S')   // 30 is the fifth hole on the way back

  const layout: BoardLayout = {
    w: W, h, holes, start, finish, paths, marks,
    holeR: tall ? Math.min(2.45, p * 0.24) : Math.min(2.1, p * 0.22),
    pegR: tall ? Math.min(4.3, ts * (many ? 0.4 : 0.38), p * 0.43) : Math.min(3.6, ts * (many ? 0.4 : 0.38), p * 0.41),
  }
  cache.set(key, layout)
  return layout
}

/** Where a peg sits for a score. Score 0 is a start hole (one per peg). */
export function holeFor(layout: BoardLayout, track: number, score: number, peg: 0 | 1, target: number): Pt {
  // A track the board does not have (a stale score list for a moment) reads as the last one, never past the end.
  const t = Math.max(0, Math.min(track, layout.holes.length - 1))
  if (score <= 0) return layout.start[t][peg]
  if (score >= target) return layout.finish
  return layout.holes[t][Math.min(score, target - 1) - 1]
}

/** Every hole a peg passes on its way from one score to another, the destination included. */
export function walk(layout: BoardLayout, track: number, from: number, to: number, peg: 0 | 1, target: number): Pt[] {
  const out: Pt[] = []
  for (let s = Math.max(from, 0) + 1; s <= Math.min(to, target); s++) out.push(holeFor(layout, track, s, peg, target))
  return out
}
