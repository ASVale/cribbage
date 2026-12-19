// Random-game harness for the engine tests and scripts/simulate.ts. Not used by the app.
import { createGame, reduce, viewFor, waitingFor } from './game'
import { mulberry32, shuffled } from './rng'
import { remaining } from './score'
import { sideCount, sideOf, throwsOf } from './sides'
import type { Action, GameEvent, GameState, Players, ScoringMode, SeatInfo } from './types'

export const FULL = Array.from({ length: 52 }, (_, i) => i)
const seats = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: 'preset:fox', kind: 'bot', botLevel: 'easy' }))

export function fail(msg: string): never {
  throw new Error(msg)
}

/** A legal action for `seat`, chosen at random with full knowledge of the state. Claims are sometimes wrong. */
export function randomAction(s: GameState, seat: number, r: () => number): Action {
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const junk = (): Action => ({ type: 'claim', cards: [pick(FULL), pick(FULL)].filter((c, i, a) => a.indexOf(c) === i) })
  const c = s.claim
  switch (s.phase) {
    case 'cutForDeal': return { type: 'cutForDeal', index: Math.floor(r() * 52) }
    case 'discard': return { type: 'discard', cards: shuffled(s.hands[seat], Math.floor(r() * 1e9))[0].slice(0, throwsOf(s.config, s.dealer, seat)) }
    case 'cutStarter': return { type: 'cutStarter', index: Math.floor(r() * 60) - 4 }
    case 'heels': return r() < 0.3 ? junk() : { type: 'claim', cards: [s.starter!] }
    case 'play': {
      const v = viewFor(s, seat)
      if (v.pegAction === 'go' || v.pegAction === 'last') return { type: v.pegAction }
      return { type: 'play', card: pick(v.playable) }
    }
    case 'count': {
      const left = remaining(c!.available!, c!.claimed)
      if (left.length && r() < 0.75) return { type: 'claim', cards: pick(left).cards }
      return r() < 0.1 ? junk() : { type: 'finish' }
    }
    case 'muggins': {
      const left = remaining(c!.available!, [...c!.claimed, ...c!.taken.flat()])
      if (left.length && r() < 0.5) return { type: 'claim', cards: pick(left).cards }
      return { type: 'finish' }
    }
    default: return { type: 'ack' }
  }
}

export const HOSTILE: unknown[] = [
  null, 7, 'play', {}, { type: 'nope' }, { type: 'play', card: 52 }, { type: 'play', card: 1.5 }, { type: 'play', card: '3' },
  { type: 'discard', cards: 'AS' }, { type: 'discard', cards: [1, 1] }, { type: 'claim', cards: null },
  { type: 'claim', cards: Array(60).fill(0) }, { type: 'cutForDeal', index: 'x' }, { type: 'cutStarter', index: Infinity },
  { type: 'claim', cards: [] }, { type: 'claim', cards: [-1] }, { type: '__proto__' },
]

export function checkCards(s: GameState) {
  const all = s.phase === 'cutForDeal' && !s.history.length ? s.deck
    : [...s.deck, ...s.hands.flat(), ...s.crib, ...(s.starter === null ? [] : [s.starter])]
  if (s.phase === 'gameOver') return
  if (all.length !== 52 || new Set(all).size !== 52 || !all.every(c => c >= 0 && c < 52)) fail(`cards broken in ${s.phase}`)
}

/** Plays one random game, checking invariants at every step. */
export function simulate(players: Players, scoring: ScoringMode, seed: number, target: 121 | 61 = 121, each?: (s: GameState) => void, pairs = false) {
  const r = mulberry32(seed * 7919 + 13)
  let s = createGame({ players, target, scoring, ...(pairs && { pairs }) }, seats(players), seed, { now: 0 })
  const events: GameEvent[] = []
  for (let step = 0; ; step++) {
    if (step > 20000) fail('did not terminate')
    for (const e of s.events) if (e.n > (events[events.length - 1]?.n ?? 0)) events.push(e)
    each?.(s)
    if (s.phase === 'gameOver') break
    const w = waitingFor(s)
    if (!w.length) fail(`nobody to wait for in ${s.phase}`)
    if (s.phase === 'play' && r() < 0.1) {
      // Only the one thing the seat can do is accepted.
      const can = viewFor(s, w[0]).pegAction
      if (can !== 'go' && reduce(s, w[0], { type: 'go' }).ok) fail('go accepted')
      if (can !== 'last' && reduce(s, w[0], { type: 'last' }).ok) fail('last accepted')
      if (can !== 'play' && s.hands[w[0]].some(c => reduce(s, w[0], { type: 'play', card: c }).ok)) fail('play accepted')
      if (reduce(s, w[0], { type: 'claim', cards: [s.hands[w[0]][0]] }).ok) fail('claim in play accepted')
    }
    if (r() < 0.02) {
      const others = Array.from({ length: players }, (_, i) => i).filter(x => !w.includes(x))
      if (others.length && reduce(s, others[0], randomAction(s, w[0], r)).ok) fail('wrong seat accepted')
      if (reduce(s, w[0], HOSTILE[Math.floor(r() * HOSTILE.length)] as Action).ok) fail('hostile action accepted')
    }
    const seat = w[Math.floor(r() * w.length)]
    const a = randomAction(s, seat, r)
    const res = reduce(s, seat, a)
    if (!res.ok) fail(`${s.phase} ${JSON.stringify(a)} by ${seat}: ${res.error}`)
    if (res.state.rev !== s.rev + 1) fail('rev')
    checkCards(res.state)
    s = res.state
  }
  return { s, events }
}

export function checkGame(s: GameState, events: GameEvent[]) {
  const p = s.config.players
  events.forEach((e, i) => i && e.n !== events[i - 1].n + 1 && fail('event numbers'))
  const same = (a: unknown, b: unknown, what: string) => JSON.stringify(a) === JSON.stringify(b) || fail(`${what}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`)
  // Partners share a score: everything is added up by side and compared with either partner's entry.
  const side = (x: number) => sideOf(s.config, x)
  const sides = sideCount(s.config)
  const bySide = s.scores.slice(0, sides)
  s.scores.forEach((x, i) => x === bySide[side(i)] || fail('partners apart'))
  const fromEvents = Array(sides).fill(0)
  for (const e of events) if (e.type === 'points') fromEvents[side(e.seat)] += e.to - e.from
  same(fromEvents, bySide, 'scores vs points events')
  if (s.winner === null || s.scores[s.winner] !== s.config.target) fail('winner')
  same(bySide.filter(x => x >= s.config.target).length, 1, 'one winner')
  same(s.history.length, events.filter(e => e.type === 'deal').length, 'deal count')
  same(s.history[s.history.length - 1].scoresAfter, s.scores, 'scoresAfter')
  const fromHistory = Array(sides).fill(0)
  for (const [i, d] of s.history.entries()) {
    const dealt = d.dealt.flat()
    const cards = [...dealt, ...(d.cribExtra === null ? [] : [d.cribExtra]), ...(d.starter === null ? [] : [d.starter])]
    same(new Set(cards).size, cards.length, 'history cards distinct')
    d.thrown.forEach((t, x) => t.every(c => d.dealt[x].includes(c)) || fail('thrown not dealt'))
    if (i < s.history.length - 1) {
      if (!d.hands.every(h => h !== null) || d.crib === null || d.starter === null) fail('finished deal incomplete')
      same(d.dealer, (s.history[i + 1].dealer + p - 1) % p, 'deal passes left')
    }
    for (let x = 0; x < p; x++)
      fromHistory[side(x)] += d.pegged[x] + d.muggins[x] + (d.hands[x]?.taken ?? 0) + (d.heels && x === d.dealer ? 2 : 0) +
        (x === d.dealer ? d.crib?.taken ?? 0 : 0)
  }
  for (let x = 0; x < sides; x++)
    if (x === side(s.winner) ? fromHistory[x] < bySide[x] : fromHistory[x] !== bySide[x]) fail('history vs scores')
  if (s.config.scoring !== 'muggins' && !s.history.every(d => d.muggins.every(m => m === 0))) fail('muggins outside muggins mode')
  if (!s.history.every(d => d.pegMissed.every(m => m === 0))) fail('pegging points missed')
  checkPegging(s, events)
}

/** Pegging points worked out again from the cards played, by plain rules, against what was pegged. */
function checkPegging(s: GameState, events: GameEvent[]) {
  const p = s.config.players
  const value = (c: number) => Math.min(c % 13 + 1, 10)
  const deals: GameEvent[][] = []
  for (const e of events) {
    if (e.type === 'deal') deals.push([])
    else deals[deals.length - 1]?.push(e)
  }
  deals.forEach((ev, i) => {
    const whole = i < deals.length - 1
    const want = Array(p).fill(0)
    const got = Array(p).fill(0)
    let series: { seat: number; card: number }[] = []
    let count = 0
    const endSeries = () => {
      if (series.length && count !== 31) want[series[series.length - 1].seat] += 1
      series = []
      count = 0
    }
    for (const e of ev) {
      if (e.type === 'points' && e.reason === 'peg') got[e.seat] += e.points
      if (e.type !== 'played') continue
      if (e.count === value(e.card)) endSeries()
      series.push({ seat: e.seat, card: e.card })
      count += value(e.card)
      if (count !== e.count) fail(`count ${count} vs ${e.count}`)
      let pts = count === 15 || count === 31 ? 2 : 0
      const ranks = series.map(x => x.card % 13)
      let same = 1
      while (same < ranks.length && ranks[ranks.length - 1 - same] === ranks[ranks.length - 1]) same++
      pts += same * (same - 1)
      for (let n = ranks.length; n >= 3; n--) {
        const tail = ranks.slice(-n).sort((a, b) => a - b)
        if (tail.every((r, j) => j === 0 || r === tail[j - 1] + 1)) { pts += n; break }
      }
      want[e.seat] += pts
    }
    endSeries()
    const same = (a: number[], b: number[]) => a.every((x, j) => x === b[j])
    if (whole && !same(want, got)) fail(`deal ${i + 1} pegging ${JSON.stringify(got)}, recount ${JSON.stringify(want)}`)
    if (whole && !same(s.history[i].pegged, got)) fail(`deal ${i + 1} pegged record`)
    if (!whole && got.some((x, j) => x > want[j])) fail('last deal pegged too much')
  })
}
