import type { ThrowEval } from '../ai/discard'
import { cardLabel, rankOf } from '../engine/score'
import type { Card } from '../engine/types'

/** The kinds of points a hand or crib can hold, in the order they are counted aloud. */
export const PARTS = ['Fifteens', 'Pairs', 'Runs', 'Flush', 'Nobs'] as const
const FIFTEENS = 0, PAIRS = 1, RUNS = 2, FLUSH = 3, NOBS = 4

const sums = new Int8Array(32)
const vals = new Int8Array(5)
const counts = new Int8Array(13)
const value = (c: Card) => Math.min(c % 13 + 1, 10)
const suit = (c: Card) => Math.floor(c / 13)

/** Adds the points of four cards and a starter to `out`, split by kind. Same totals as scoreHand. */
function addParts(out: Float64Array, a: Card, b: Card, c: Card, d: Card, starter: Card, isCrib: boolean) {
  vals[0] = value(a); vals[1] = value(b); vals[2] = value(c); vals[3] = value(d); vals[4] = value(starter)
  for (let mask = 1; mask < 32; mask++) {
    const low = mask & -mask
    const s = sums[mask ^ low] + vals[31 - Math.clz32(low)]
    sums[mask] = s
    if (s === 15) out[FIFTEENS] += 2
  }
  counts.fill(0)
  counts[a % 13]++; counts[b % 13]++; counts[c % 13]++; counts[d % 13]++; counts[starter % 13]++
  let len = 0, mult = 1
  for (let r = 0; r <= 13; r++) {
    const n = r < 13 ? counts[r] : 0
    out[PAIRS] += n * (n - 1)
    if (n) { len++; mult *= n } else {
      if (len >= 3) out[RUNS] += len * mult
      len = 0; mult = 1
    }
  }
  const s = suit(a), ss = suit(starter)
  if (suit(b) === s && suit(c) === s && suit(d) === s) {
    if (ss === s) out[FLUSH] += 5
    else if (!isCrib) out[FLUSH] += 4
  }
  if ((a % 13 === 10 && suit(a) === ss) || (b % 13 === 10 && suit(b) === ss) || (c % 13 === 10 && suit(c) === ss) || (d % 13 === 10 && suit(d) === ss)) out[NOBS] += 1
}

export interface Breakdown {
  /** Average points in the kept hand over every cut, by kind. Adds up to the throw's hand average. */
  hand: number[]
  /** Average points in the crib by kind, if the other player's two cards were random. */
  crib: number[]
  /** What the other player's real habits add to or take from that crib: the crib average less the random crib. */
  other: number
}

/** Where a two-card throw's average comes from. About 45,000 cribs: a few milliseconds. */
export function breakdown(dealt: Card[], t: ThrowEval): Breakdown {
  const unseen: Card[] = []
  for (let c = 0; c < 52; c++) if (!dealt.includes(c)) unseen.push(c)
  const hand = new Float64Array(5), crib = new Float64Array(5)
  const [k0, k1, k2, k3] = t.kept, [t0, t1] = t.thrown
  for (const s of unseen) addParts(hand, k0, k1, k2, k3, s, false)
  let n = 0
  for (let i = 0; i < unseen.length; i++)
    for (let j = i + 1; j < unseen.length; j++)
      for (let k = 0; k < unseen.length; k++) {
        if (k === i || k === j) continue
        addParts(crib, t0, t1, unseen[i], unseen[j], unseen[k], true)
        n++
      }
  const h = Array.from(hand, x => x / unseen.length), c = Array.from(crib, x => x / n)
  return { hand: h, crib: c, other: t.cribAvg - c.reduce((a, b) => a + b, 0) }
}

export interface WhyRow { label: string; a: number; b: number }
export interface Why {
  /** Hand rows, then the hand average. Points for the player. */
  hand: WhyRow[]
  /** Crib rows, then the crib average. Points for whoever owns the crib. */
  crib: WhyRow[]
  total: WhyRow
  /** What each kind of point adds to the gap between the two throws, hand and crib together, biggest first. */
  gap: { label: string; points: number }[]
  /** Plain sentences, most important first. */
  lines: string[]
}

const RANK_WORDS = ['an ace', 'a two', 'a three', 'a four', 'a five', 'a six', 'a seven', 'an eight', 'a nine', 'a ten', 'a jack', 'a queen', 'a king']
const cards = (list: Card[]) => list.map(cardLabel).join(' ')
const n2 = (x: number) => x.toFixed(2)
const tiny = (x: number) => Math.abs(x) < 0.005
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
/** How many runs of three a rank can be part of: an ace or king 1, a two or queen 2, the rest 3. */
const runsWith = (rank: number) => Math.min(rank, 10) - Math.max(0, rank - 2) + 1

/** The kinds that make up most of a difference, as words: 'runs', or 'runs and fifteens'. */
function mostly(diffs: number[], whole: number): string {
  const same = diffs.map((d, i) => ({ d, i })).filter(x => !tiny(x.d) && Math.sign(x.d) === Math.sign(whole)).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
  if (!same.length) return ''
  // A second kind is named when it is at least half as big as the first.
  const names = (same.length > 1 && Math.abs(same[1].d) >= Math.abs(same[0].d) * 0.5 ? same.slice(0, 2) : same.slice(0, 1)).map(x => PARTS[x.i].toLowerCase())
  return names.join(' and ')
}

/**
 * Why throw `a` (the better one) beats throw `b`, in numbers and in words.
 * The crib is split by kind as if the other player threw two random cards; one more row carries what their real habits change.
 */
export function explainThrow(dealt: Card[], isDealer: boolean, a: ThrowEval, b: ThrowEval): Why {
  const A = breakdown(dealt, a), B = breakdown(dealt, b)
  const sign = isDealer ? 1 : -1
  const used = (x: number[], y: number[]) => PARTS.map((label, i) => ({ label, a: x[i], b: y[i] })).filter(r => !tiny(r.a) || !tiny(r.b))
  const hand = [...used(A.hand, B.hand), { label: 'Hand average', a: a.handAvg, b: b.handAvg }]
  const crib = [...used(A.crib, B.crib), { label: "Other player's cards", a: A.other, b: B.other }, { label: 'Crib average', a: a.cribAvg, b: b.cribAvg }]
  const total = { label: isDealer ? 'Hand plus crib' : 'Hand minus crib', a: a.total, b: b.total }

  const gap = [
    ...PARTS.map((label, i) => ({ label, points: A.hand[i] - B.hand[i] + sign * (A.crib[i] - B.crib[i]) })),
    { label: "Other player's cards", points: sign * (A.other - B.other) },
  ].filter(g => !tiny(g.points)).sort((x, y) => Math.abs(y.points) - Math.abs(x.points))

  const lines: string[] = []
  const d = a.total - b.total
  lines.push(tiny(d)
    ? `Throwing ${cards(a.thrown)} and throwing ${cards(b.thrown)} average the same: ${n2(a.total)} points.`
    : `Throwing ${cards(a.thrown)} averages ${n2(a.total)} points and throwing ${cards(b.thrown)} averages ${n2(b.total)}. The gap is ${n2(d)} ${d >= 1 ? 'points' : 'of a point'}${d < 0.1 ? ', so there is very little in it' : ''}.`)

  const hd = a.handAvg - b.handAvg
  const handWhy = mostly(A.hand.map((x, i) => x - B.hand[i]), hd)
  if (tiny(hd)) lines.push(`The four cards you keep are worth the same either way: ${n2(a.handAvg)} on average once the starter is cut.`)
  else {
    const [keep, hi, lo] = hd > 0 ? [a.kept, a.handAvg, b.handAvg] : [b.kept, b.handAvg, a.handAvg]
    lines.push(`Keeping ${cards(keep)} is the better hand: ${n2(hi)} against ${n2(lo)} on average once the starter is cut${handWhy ? `. The difference is ${handWhy}` : ''}.`)
  }

  const cd = a.cribAvg - b.cribAvg
  const cribWhy = mostly([...A.crib.map((x, i) => x - B.crib[i])], cd)
  const whose = isDealer ? 'your crib' : "the other player's crib"
  if (tiny(cd)) lines.push(`Both throws are worth the same in ${whose}: ${n2(a.cribAvg)}.`)
  else {
    const [more, hi, lo] = cd > 0 ? [a.thrown, a.cribAvg, b.cribAvg] : [b.thrown, b.cribAvg, a.cribAvg]
    lines.push(`${cards(more)} is worth more in ${whose}: ${n2(hi)} against ${n2(lo)}${cribWhy ? `. The difference is ${cribWhy}` : ''}.`)
  }

  // Which side each half favours, said once and plainly.
  const handFor = tiny(hd) ? 0 : Math.sign(hd), cribFor = tiny(cd) ? 0 : Math.sign(cd) * sign
  if (handFor < 0 && cribFor > 0) lines.push(isDealer
    ? `So the best throw gives up ${n2(-hd)} in the hand and gets ${n2(cd)} back in the crib.`
    : `So the best throw gives up ${n2(-hd)} in the hand and keeps ${n2(-cd)} out of their crib.`)
  if (handFor > 0 && cribFor < 0) lines.push(isDealer
    ? `So the best throw gains ${n2(hd)} in the hand and gives up ${n2(-cd)} in the crib.`
    : `So the best throw gains ${n2(hd)} in the hand and lets ${n2(cd)} more into their crib.`)

  // When only one card differs, say what that card does.
  const onlyA = a.thrown.filter(c => !b.thrown.includes(c)), onlyB = b.thrown.filter(c => !a.thrown.includes(c))
  if (onlyA.length === 1 && onlyB.length === 1) {
    const x = onlyA[0], y = onlyB[0]
    const jack = [x, y].find(c => rankOf(c) === 10)
    if (jack !== undefined && rankOf(x) !== rankOf(y)) lines.push(isDealer
      ? 'A jack scores 1 for nobs when the starter is its suit. That counts in your hand or in your crib, so nobs cancels out here.'
      : 'A jack scores 1 for nobs when the starter is its suit. Keep it and that chance is yours; throw it and it is theirs.')
    const runDiff = A.crib[RUNS] - B.crib[RUNS], wx = runsWith(rankOf(x)), wy = runsWith(rankOf(y))
    if (Math.abs(runDiff) >= 0.02 && wx !== wy && Math.sign(runDiff) === Math.sign(wx - wy)) {
      const [more, less, wm, wl] = wx > wy ? [x, y, wx, wy] : [y, x, wy, wx]
      lines.push(`${capital(RANK_WORDS[rankOf(more)])} can be part of ${wm} different runs of three and ${RANK_WORDS[rankOf(less)]} only ${wl}, so it finds a run in the crib more often.`)
    }
  }
  return { hand, crib, total, gap, lines }
}
