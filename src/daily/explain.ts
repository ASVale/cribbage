import type { ThrowEval } from '../ai/discard'
import { cardLabel, rankOf } from '../engine/score'
import type { Card } from '../engine/types'

/** The kinds of points a hand or crib can hold, in the order they are counted aloud. */
export const PARTS = ['Fifteens', 'Pairs', 'Runs', 'Flush', 'His nob'] as const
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
      ? 'A jack scores one for his nob when the starter is its suit. That counts in your hand or in your crib, so his nob cancels out here.'
      : 'A jack scores one for his nob when the starter is its suit. Keep it and that chance is yours; throw it and it is theirs.')
    const runDiff = A.crib[RUNS] - B.crib[RUNS], wx = runsWith(rankOf(x)), wy = runsWith(rankOf(y))
    if (Math.abs(runDiff) >= 0.02 && wx !== wy && Math.sign(runDiff) === Math.sign(wx - wy)) {
      const [more, less, wm, wl] = wx > wy ? [x, y, wx, wy] : [y, x, wy, wx]
      lines.push(`${capital(RANK_WORDS[rankOf(more)])} can be part of ${wm} different runs of three and ${RANK_WORDS[rankOf(less)]} only ${wl}, so it finds a run in the crib more often.`)
    }
  }
  return { hand, crib, total, gap, lines }
}

/** Average points in four kept cards over every starter that could be cut, by kind. Works for a hand of five dealt too. */
export function handParts(dealt: Card[], kept: Card[]): number[] {
  const out = new Float64Array(5)
  let n = 0
  for (let c = 0; c < 52; c++) if (!dealt.includes(c)) { addParts(out, kept[0], kept[1], kept[2], kept[3], c, false); n++ }
  return Array.from(out, x => x / n)
}

/** An average said the way a person would: nobody thinks in hundredths of a point. */
function about(x: number): string {
  if (x < 0.2) return 'a fraction of a point'
  if (x < 0.38) return 'about a quarter of a point'
  if (x < 0.75) return 'about half a point'
  if (x < 1.5) return 'about 1 point'
  return `about ${Math.round(x)} points`
}

/** Cards named lowest first, so a hand reads the way it is held. */
const inOrder = (list: Card[]) => cards([...list].sort((a, b) => rankOf(a) - rankOf(b) || a - b))
const NUMBER = ['no', 'one', 'two', 'three', 'four']
const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

/** What four cards hold by themselves, before any starter is cut: the points, and what they are made of in words. */
export function held(kept: Card[]): { points: number; words: string } {
  let fifteens = 0
  for (let mask = 1; mask < 16; mask++) {
    let sum = 0
    for (let i = 0; i < 4; i++) if (mask & (1 << i)) sum += value(kept[i])
    if (sum === 15) fifteens++
  }
  const n = new Array<number>(13).fill(0)
  for (const c of kept) n[c % 13]++
  let pairs = 0, runs = 0, len = 0, mult = 1
  for (let r = 0; r <= 13; r++) {
    const k = r < 13 ? n[r] : 0
    pairs += k * (k - 1)
    if (k) { len++; mult *= k } else {
      if (len >= 3) runs += len * mult
      len = 0; mult = 1
    }
  }
  const flush = kept.every(c => suit(c) === suit(kept[0])) ? 4 : 0
  const parts: string[] = []
  if (fifteens) parts.push(fifteens === 1 ? 'a fifteen' : `${NUMBER[fifteens]} fifteens`)
  if (runs) parts.push(runs === 3 ? 'a run of three' : runs === 4 ? 'a run of four' : 'two runs of three')
  if (pairs) parts.push(pairs === 2 ? 'a pair' : pairs === 4 ? 'two pairs' : pairs === 6 ? 'three of a kind' : 'four of a kind')
  if (flush) parts.push('a flush')
  return { points: fifteens * 2 + pairs + runs + flush, words: listed(parts) }
}

/** How many of the cards not yet seen would add points to four kept cards as the starter. */
function helpedBy(dealt: Card[], kept: Card[], base: number): number {
  const out = new Float64Array(5)
  let n = 0
  for (let c = 0; c < 52; c++) {
    if (dealt.includes(c)) continue
    out.fill(0)
    addParts(out, kept[0], kept[1], kept[2], kept[3], c, false)
    if (out[0] + out[1] + out[2] + out[3] + out[4] > base) n++
  }
  return n
}

/** What two cards do for a crib by themselves: what to say of them, how much it matters, and the points already there. */
function together(two: Card[]): { says: string[]; weight: number; points: number } {
  const rx = rankOf(two[0]), ry = rankOf(two[1]), gap = Math.abs(rx - ry), sum = value(two[0]) + value(two[1])
  const says: string[] = []
  let weight = 0, points = 0
  if (gap === 0) { says.push('are a pair'); weight += 2; points += 2 }
  if (sum === 15) { says.push('add up to fifteen'); weight += 2; points += 2 }
  if (gap === 1) { says.push('are next to each other for a run'); weight += 1.2 }
  if (gap === 2) { says.push('are one apart for a run'); weight += 0.6 }
  if (sum === 5) { says.push('add up to five, a fifteen with any ten or picture card'); weight += 1.2 }
  else if (sum !== 15 && (rx === 4 || ry === 4)) { says.push('include a five, a fifteen with any ten or picture card'); weight += 1.5 }
  return { says: says.slice(0, 2), weight, points }
}
const NOTHING = 'do nothing together: no pair, no fifteen and no easy run'
const said = (t: { says: string[]; points: number }) => (t.says.length ? `${t.says.join(' and ')}${t.points ? `: ${t.points} points before anything else` : ''}` : NOTHING)

/** What sets one card apart from another in a crib, as a clause: `x` is in the better throw, `y` in the one made. */
function oneCard(x: Card, y: Card, isDealer: boolean): string {
  const rx = rankOf(x), ry = rankOf(y), wx = runsWith(rx), wy = runsWith(ry)
  const five = 'a five makes fifteen with any ten or picture card, and there are sixteen of those'
  if (isDealer && rx === 4 && ry !== 4) return five
  if (!isDealer && ry === 4 && rx !== 4) return `${five}, so it is the most generous card to give away`
  if (isDealer && wx > wy) return `${RANK_WORDS[rx]} fits in ${NUMBER[wx]} different runs, ${RANK_WORDS[ry]} in only ${NUMBER[wy]}`
  if (!isDealer && wx < wy) return `${RANK_WORDS[rx]} fits in only ${NUMBER[wx]} ${wx === 1 ? 'run' : 'different runs'}, ${RANK_WORDS[ry]} in ${NUMBER[wy]}`
  return ''
}

/** Anything under this is not worth a sentence of its own. */
const WORTH_SAYING = 0.2

/**
 * Why the best throw beats the one that was made, in one sentence or two, for the review after a game.
 * It says what is in the cards, not only that one scores more: the points four kept cards hold before the starter and
 * what they are made of, or what two thrown cards do together in a crib (a pair, a fifteen, a run waiting to happen).
 * Averages are the fallback, for when nothing in the cards themselves tells the two throws apart.
 * `crib` names the crib as the reader would: 'your crib', "Sam's crib", 'their own crib'.
 */
export function whyShort(dealt: Card[], isDealer: boolean, best: ThrowEval, made: ThrowEval, crib: string): string[] {
  const hd = best.handAvg - made.handAvg
  // What the best throw gains through the crib: more in a crib that is theirs, less in one that is not.
  const cd = (isDealer ? 1 : -1) * (best.cribAvg - made.cribAvg)
  const from = (kinds: string) => (kinds ? `, mostly from ${kinds.replace('flush', 'the flush')}` : '')

  if (hd >= cd) {
    const a = held(best.kept), b = held(made.kept), keep = inOrder(best.kept)
    let first: string
    if (a.points > b.points) {
      first = `Keeping ${keep} holds ${a.points} points before the starter is cut (${a.words}); the hand that was kept holds ${b.points ? `${b.points} (${b.words})` : 'nothing yet'}.`
    } else {
      const x = helpedBy(dealt, best.kept, a.points), y = helpedBy(dealt, made.kept, b.points)
      const now = a.points < b.points ? `The hand that was kept holds more before the starter (${b.points} against ${a.points})`
        : a.points ? `Both hands hold ${a.points} before the starter` : 'Neither hand holds anything before the starter'
      const p = handParts(dealt, best.kept), q = handParts(dealt, made.kept)
      first = x > y
        ? `${now}, but ${keep} has more to hope for: ${x} of the ${52 - dealt.length} cards left add to it, against ${y}.`
        : `${now}, but the starter adds more to ${keep}: ${about(hd)} more on average${from(mostly(p.map((v, i) => v - q[i]), hd))}.`
    }
    if (cd >= WORTH_SAYING) {
      // The crib helps as well: say what the cards do there, when the cards themselves show it.
      if (best.thrown.length === 2 && made.thrown.length === 2) {
        const b = together(best.thrown), m = together(made.thrown)
        if (isDealer && b.weight > m.weight) return [first, `In ${crib}, ${inOrder(best.thrown)} ${said(b)}.`]
        if (!isDealer && m.weight > b.weight) return [first, `And ${inOrder(made.thrown)} ${said(m)}, a gift to ${crib}.`]
      }
      return [first, isDealer ? `It also puts a little more in ${crib}.` : `It also gives ${crib} a little less.`]
    }
    if (cd <= -WORTH_SAYING) return [first, `That is worth more than what it costs in ${crib}.`]
    return [first]
  }

  const more = isDealer ? `puts more in ${crib}` : `gives ${crib} less`
  const two = best.thrown.length === 2 && made.thrown.length === 2
  if (two) {
    // What each pair of cards does together, when that tells them apart.
    const b = together(best.thrown), m = together(made.thrown)
    if (isDealer && b.weight > m.weight) return [`Throwing ${inOrder(best.thrown)} ${more}: they ${said(b)}.`, `${inOrder(made.thrown)} ${said(m)}.`]
    if (!isDealer && m.weight > b.weight) return [`${inOrder(made.thrown)} ${said(m)}, a gift to ${crib}.`, `${inOrder(best.thrown)} ${b.says.length ? 'give away less' : NOTHING}.`]
  }
  const side = (first: string) => (hd >= WORTH_SAYING ? [first, 'The hand that is left is a little better too.']
    : hd <= -WORTH_SAYING ? [first, 'That is worth more than what the hand gives up.'] : [first])
  // One card different: say what that card does.
  const onlyBest = best.thrown.filter(c => !made.thrown.includes(c)), onlyMade = made.thrown.filter(c => !best.thrown.includes(c))
  const card = onlyBest.length === 1 && onlyMade.length === 1 ? oneCard(onlyBest[0], onlyMade[0], isDealer) : ''
  if (card) return side(`Throwing ${inOrder(best.thrown)} ${more}: ${card}.`)
  // Nothing in the cards themselves tells them apart: the averages are all there is to say.
  const whole = best.cribAvg - made.cribAvg
  const kinds = two ? mostly(breakdown(dealt, best).crib.map((v, i) => v - breakdown(dealt, made).crib[i]), whole) : ''
  return side(`Throwing ${inOrder(best.thrown)} ${more}: ${about(cd)} ${isDealer ? 'more' : 'less'} on average${from(kinds)}.`)
}
