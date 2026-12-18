import type { Settings } from '../../store/types'
import { buzz, play } from '../feedback'

/**
 * The ways a deck can be shuffled and cut on screen. Every one is for show: it moves the drawings and nothing else.
 * The order of the real cards is drawn from the secure source when they are dealt.
 */

/** Move an element through some transforms and leave it at the last one. */
export function go(el: HTMLElement | null | undefined, frames: string[], ms: number, delay = 0, easing = 'ease-out'): Promise<void> {
  if (!el || typeof el.animate !== 'function') return Promise.resolve()
  const last = frames[frames.length - 1]
  const anim = el.animate(frames.map(transform => ({ transform })), { duration: Math.max(1, ms), delay, easing, fill: 'both' })
  return anim.finished.then(() => { el.style.transform = last; anim.cancel() }, () => {})
}

export const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const all = (jobs: Promise<void>[]) => Promise.all(jobs).then(() => {})
const later = (ms: number, f: () => void) => { setTimeout(f, Math.max(0, ms)) }

// ---------------------------------------------------------------------------------------------- Shuffles

/** How the table is seen while the deck is shuffled: tipped back, so the deck shows its thickness. */
export const TILT = 54

/** A pack lying on its long side in the middle of the table: `order` lists its leaves from the bottom up. */
export interface Pack {
  el: (id: number) => HTMLElement | null
  order: number[]
  /** The table the pack lies on, for the shuffles that look at it from another angle. */
  table: HTMLElement | null
  /** A leaf is `len` long (left to right) and `w` deep; each lies `thick` above the one below. */
  w: number
  len: number
  thick: number
  /** Animation length multiplier: 1 normal, 0.5 fast. */
  k: number
}

/** One pass of a shuffle. Starts and ends with the pack squared in the middle; gives back the new order. */
export type Shuffle = (p: Pack) => Promise<number[]>

const flat = (x: number, z: number) => `translate3d(${x}px, 0, ${z}px) rotateY(0deg)`
const bent = (x: number, z: number, a: number) => `translate3d(${x}px, 0, ${z}px) rotateY(${a}deg)`

/** The first part of a riffle: cut in two, the halves set end to end, the inner ends lifted and let fall in turn. */
async function riffleDown({ el, order, len, thick, k }: Pack) {
  const half = order.length / 2, d = len * .43
  const low = order.slice(0, half), high = order.slice(half)
  // The top half is lifted off and set down to the right, while the bottom half slides left.
  play('card')
  await all([
    ...high.map((id, j) => go(el(id), [flat(0, (half + j) * thick), flat(d * .5, (half + j) * thick + len * .34), flat(d, j * thick)], 200 * k, 0, 'ease-in-out')),
    ...low.map((id, j) => go(el(id), [flat(0, j * thick), flat(-d, j * thick)], 200 * k, 0, 'ease-in-out')),
  ])
  // Thumbs lift the inner ends: every card hinges on its outer end, the top ones highest.
  low.forEach(id => { const e = el(id); if (e) e.style.transformOrigin = '0% 50%' })
  high.forEach(id => { const e = el(id); if (e) e.style.transformOrigin = '100% 50%' })
  const up = (j: number) => 12 + j * 2.2
  await all([
    ...low.map((id, j) => go(el(id), [flat(-d, j * thick), bent(-d, j * thick, -up(j))], 110 * k)),
    ...high.map((id, j) => go(el(id), [flat(d, j * thick), bent(d, j * thick, up(j))], 110 * k)),
  ])
  // The cards fall, one from each side in turn. Each comes to rest on the pile growing in the middle.
  play('riffle', k)
  buzz('light')
  const rest = (n: number) => Math.asin(Math.min(1, n * thick / len)) * 180 / Math.PI
  const gap = 15 * k
  await all(low.flatMap((id, j) => [
    go(el(id), [bent(-d, j * thick, -up(j)), bent(-d, j * thick, -rest(j))], 90 * k, 2 * j * gap, 'ease-in'),
    go(el(high[j]), [bent(d, j * thick, up(j)), bent(d, j * thick, rest(j + 1))], 90 * k, (2 * j + 1) * gap, 'ease-in'),
  ]))
  const merged = low.flatMap((id, j) => [id, high[j]])
  /** Where leaf number `r` of the merged pack lies now, woven with the others at its inner end only. */
  const woven = (r: number) => (r % 2 === 0 ? bent(-d, (r >> 1) * thick, -rest(r >> 1)) : bent(d, (r >> 1) * thick, rest((r >> 1) + 1)))
  return { merged, woven, d }
}

const unhinge = (p: Pack, ids: number[]) => ids.forEach(id => { const e = p.el(id); if (e) e.style.transformOrigin = '' })

/** A riffle, pushed together and squared. */
const riffle: Shuffle = async p => {
  const { merged, woven } = await riffleDown(p)
  play('pack')
  await all(merged.map((id, r) => go(p.el(id), [woven(r), flat(0, r * p.thick)], 170 * p.k, 0, 'cubic-bezier(.3,.9,.3,1)')))
  unhinge(p, merged)
  return merged
}

/** A riffle finished with a bridge: the woven halves are bowed up into an arch and the cards spring down flat. */
const bridge: Shuffle = async p => {
  const { el, thick, k } = p
  const { merged, woven, d } = await riffleDown(p)
  const arch = (r: number) => (r % 2 === 0 ? bent(-d * .86, (r >> 1) * thick, -27) : bent(d * .86, (r >> 1) * thick, 27))
  await all(merged.map((id, r) => go(el(id), [woven(r), arch(r)], 170 * k, 0, 'cubic-bezier(.3,.8,.3,1)')))
  await pause(70 * k)
  play('riffle', k * .8)
  buzz('light')
  await all(merged.map((id, r) => go(el(id), [arch(r), flat(0, r * thick)], 130 * k, r * 13 * k, 'ease-in')))
  play('pack')
  unhinge(p, merged)
  return merged
}

/** A leaf stood up on its long edge: leaning back by `a` degrees from flat, `o` along the pack from its back card. */
const stood = (x: number, y: number, z: number, a: number, o: number) => `translate3d(${x}px, ${y}px, ${z}px) rotateX(${a}deg) translateZ(${o}px)`

/** Overhand: the pack is stood on its edge and small packets are dropped off the front of it onto a new pile. */
const overhand: Shuffle = async ({ el, order, w, len, thick, k }) => {
  const n = order.length, size = 4, packets = Math.ceil(n / size)
  const lean = (a: number) => w / 2 * Math.sin(-a * Math.PI / 180)
  // Where the pack is held, and where the packets fall.
  const from = { x: len * .27, y: w * .12, z: lean(-44) + w * .1, a: -44 }
  const to = { x: -len * .22, y: w * .34, z: lean(-20), a: -20 }
  play('card')
  await all(order.map((id, i) => go(el(id), [stood(0, 0, 0, 0, i * thick), stood(from.x, from.y, from.z, from.a, i * thick)], 190 * k, 0, 'ease-in-out')))
  const next: number[] = []
  const jobs: Promise<void>[] = []
  for (let pk = 0; pk < packets; pk++) {
    const ids = order.slice(Math.max(0, n - size * (pk + 1)), n - size * pk)
    const start = pk * 135 * k
    later(start + 110 * k, () => { play('pack'); if (pk === 0) buzz('light') })
    ids.forEach((id, j) => {
      const was = order.indexOf(id) * thick, now = (next.length + j) * thick
      jobs.push(go(el(id), [
        stood(from.x, from.y, from.z, from.a, was),
        stood((from.x + to.x) / 2, (from.y + to.y) / 2 - w * .1, from.z + w * .12, (from.a + to.a) / 2, now),
        stood(to.x, to.y, to.z, to.a, now),
      ], 170 * k, start, 'ease-in-out'))
    })
    next.push(...ids)
  }
  await all(jobs)
  await all(next.map((id, r) => go(el(id), [stood(to.x, to.y, to.z, to.a, r * thick), stood(0, 0, 0, 0, r * thick)], 190 * k, 0, 'ease-in-out')))
  next.forEach((id, r) => { const e = el(id); if (e) e.style.transform = flat(0, r * thick) })
  return next
}

const loose = (x: number, y: number, z: number, turn: number) => `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${turn}deg)`

/** The wash: the cards are spread all over the table, stirred round and round, and gathered up again. */
const wash: Shuffle = async ({ el, order, table, w, len, thick, k }) => {
  const n = order.length
  // Seen from higher up, so the mess can be seen.
  void go(table, [`rotateX(${TILT}deg)`, `rotateX(${TILT - 22}deg)`], 220 * k, 0, 'ease-in-out')
  /** Each card's path: where it is thrown, then three places further round the table. */
  const paths = order.map((_, i) => {
    let at = Math.random() * Math.PI * 2, turn = (Math.random() - .5) * 160
    const way = Math.random() < .5 ? 1 : -1
    return Array.from({ length: 4 }, () => {
      const r = .25 + Math.random() * .75
      const spot = loose(Math.cos(at) * len * .5 * r, Math.sin(at) * w * .7 * r, (i + 1) * .5, turn)
      at += way * (1.5 + Math.random() * 1.1)
      turn += way * (50 + Math.random() * 90)
      return spot
    })
  })
  play('swish', k)
  await all(order.map((id, i) => go(el(id), [loose(0, 0, i * thick, 0), paths[i][0]], 230 * k, (n - 1 - i) * 5 * k, 'cubic-bezier(.2,.7,.3,1)')))
  play('swish', k * 1.6)
  buzz('light')
  await all(order.map((id, i) => go(el(id), paths[i], 620 * k, 0, 'ease-in-out')))
  // Gathered up in whatever order they come to hand.
  const next = [...order]
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [next[i], next[j]] = [next[j], next[i]] }
  play('swish', k * .8)
  void go(table, [`rotateX(${TILT - 22}deg)`, `rotateX(${TILT}deg)`], 240 * k, 60 * k, 'ease-in-out')
  await all(next.map((id, r) => go(el(id), [paths[order.indexOf(id)][3], loose(0, 0, r * thick, 0)], 250 * k, r * 6 * k, 'cubic-bezier(.4,0,.2,1)')))
  play('pack')
  next.forEach((id, r) => { const e = el(id); if (e) e.style.transform = flat(0, r * thick) })
  return next
}

export const SHUFFLES: Record<Settings['shuffleStyle'], Shuffle> = { riffle, overhand, wash, bridge }

// ---------------------------------------------------------------------------------------------- Cuts

/** A pack standing upright in the middle of the table, squared: `leaves` from the bottom up. */
export interface Squared {
  leaves: HTMLElement[]
  /** Leaves from here up are above the place the finger chose. Always leaves at least two below and one above. */
  split: number
  /** Card width. */
  tw: number
  thick: number
  k: number
  /** A leaf's place: `x` from the middle of the table, `z` above it, turned by `turn` degrees. */
  at: (i: number, x: number, z: number, turn?: number) => string
}

/** Where a leaf is when the cut is over: the pack is whole again, somewhere beside the middle. */
export interface Rest { x: number; z: number; turn: number; /** The turn it should finish on once squared in the middle. */ end: number }

/** One cut. Starts with the pack squared in the middle (leaf `i` at height `i * thick`); gives back where each leaf ends up. */
export type Cut = (s: Squared) => Promise<Rest[]>

/** Straight: the cards above the place are lifted off and set down beside the rest, and the rest goes on top. */
const straight: Cut = async ({ leaves, split, tw, thick, k, at }) => {
  const side = tw * .62, top = leaves.length - split
  await all(leaves.map((leaf, i) => i >= split
    ? go(leaf, [at(i, 0, i * thick), at(i, side * .35, i * thick + tw * .55, 3), at(i, side, (i - split) * thick, 2)], 320 * k, 0, 'ease-in-out')
    : go(leaf, [at(i, 0, i * thick), at(i, -side, i * thick)], 240 * k, 80 * k, 'ease-in-out')))
  play('pack')
  buzz('light')
  await pause(110 * k)
  await all(leaves.map((leaf, i) => i < split
    ? go(leaf, [at(i, -side, i * thick), at(i, 0, i * thick + tw * .6, -3), at(i, side, (top + i) * thick, 2)], 300 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  return leaves.map((_, i) => ({ x: side, z: (i < split ? top + i : i - split) * thick, turn: 2, end: 0 }))
}

/** Three piles: the top goes to one side, the middle to the other, and the three are picked up in a new order. */
const three: Cut = async ({ leaves, split, tw, thick, k, at }) => {
  const side = tw * .8, half = Math.max(1, Math.floor(split / 2))
  const nTop = leaves.length - split, nLow = half
  const pile = (i: number) => (i >= split ? 2 : i >= half ? 1 : 0)
  // Top pile to the right.
  await all(leaves.map((leaf, i) => pile(i) === 2
    ? go(leaf, [at(i, 0, i * thick), at(i, side * .4, i * thick + tw * .5, 3), at(i, side, (i - split) * thick, 2)], 270 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  buzz('light')
  // Middle pile to the left.
  await all(leaves.map((leaf, i) => pile(i) === 1
    ? go(leaf, [at(i, 0, i * thick), at(i, -side * .4, i * thick + tw * .5, -3), at(i, -side, (i - half) * thick, -2)], 260 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  await pause(90 * k)
  // The bottom pile goes onto the right one, then the left one goes on top of both.
  await all(leaves.map((leaf, i) => pile(i) === 0
    ? go(leaf, [at(i, 0, i * thick), at(i, side * .5, i * thick + tw * .5, 3), at(i, side, (nTop + i) * thick, 2)], 240 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  await all(leaves.map((leaf, i) => pile(i) === 1
    ? go(leaf, [at(i, -side, (i - half) * thick, -2), at(i, 0, (i - half) * thick + tw * .7, 0), at(i, side, (nTop + nLow + i - half) * thick, 2)], 300 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  return leaves.map((_, i) => ({ x: side, z: (pile(i) === 2 ? i - split : pile(i) === 0 ? nTop + i : nTop + nLow + i - half) * thick, turn: 2, end: 0 }))
}

/** Swing: the cards above the place are swung round in a half circle as they come off, and the rest follows them round. */
const swing: Cut = async ({ leaves, split, tw, thick, k, at }) => {
  const side = tw * .62, top = leaves.length - split
  await all(leaves.map((leaf, i) => i >= split
    ? go(leaf, [at(i, 0, i * thick), at(i, side * .6, i * thick + tw * .5, 100), at(i, side, (i - split) * thick, 180)], 380 * k, 0, 'ease-in-out')
    : go(leaf, [at(i, 0, i * thick), at(i, -side, i * thick)], 260 * k, 100 * k, 'ease-in-out')))
  play('pack')
  buzz('light')
  await pause(90 * k)
  await all(leaves.map((leaf, i) => i < split
    ? go(leaf, [at(i, -side, i * thick), at(i, 0, i * thick + tw * .6, 90), at(i, side, (top + i) * thick, 180)], 360 * k, 0, 'ease-in-out')
    : Promise.resolve()))
  play('pack')
  return leaves.map((_, i) => ({ x: side, z: (i < split ? top + i : i - split) * thick, turn: 180, end: 360 }))
}

/** Running: the cards above the place come off first, then the rest follows in three more small packets, one on another. */
const running: Cut = async ({ leaves, split, tw, thick, k, at }) => {
  const side = tw * .62, top = leaves.length - split
  const rest: Rest[] = []
  // The cards above the place come off, and the rest slides aside to make room.
  await all(leaves.map((leaf, i) => {
    if (i < split) return go(leaf, [at(i, 0, i * thick), at(i, -side, i * thick)], 220 * k, 60 * k, 'ease-in-out')
    rest[i] = { x: side, z: (i - split) * thick, turn: 2, end: 0 }
    return go(leaf, [at(i, 0, i * thick), at(i, side * .35, i * thick + tw * .55, 3), at(i, side, rest[i].z, 2)], 290 * k, 0, 'ease-in-out')
  }))
  play('pack')
  buzz('light')
  // Then the rest, from its top down, in up to three packets.
  const parts = Math.min(3, split)
  const jobs: Promise<void>[] = []
  let laid = top
  for (let pk = 0; pk < parts; pk++) {
    const lo = Math.round(split * (parts - 1 - pk) / parts), hi = Math.round(split * (parts - pk) / parts), start = pk * 150 * k
    later(start + 180 * k, () => play('pack'))
    for (let i = lo; i < hi; i++) {
      const z = (laid + i - lo) * thick
      rest[i] = { x: side, z, turn: 2, end: 0 }
      jobs.push(go(leaves[i], [at(i, -side, i * thick), at(i, 0, Math.max(i * thick, z) + tw * .45, -2), at(i, side, z, 2)], 210 * k, start, 'ease-in-out'))
    }
    laid += hi - lo
  }
  await all(jobs)
  return rest
}

export const CUTS: Record<Settings['cutStyle'], Cut> = { straight, three, swing, running }
