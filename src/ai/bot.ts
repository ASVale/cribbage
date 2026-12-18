import type { Action, BotLevel, Card, Combo, GameEvent, GameView } from '../engine/types'
import { comboKey, handCombos, pegCombos, rankOf, remaining, sumPoints, valueOf } from '../engine/score'
import { rankThrows, scoreHand, type ThrowEval } from './discard'
import { opponentOf, type Style } from './family'

/** Chance of noticing each missed combination in muggins, by level. */
const MUG_FIND: Record<BotLevel, number> = { easy: 0.3, medium: 0.7, hard: 1 }
/** Easy only: chance of overlooking a combination when counting, by how hard it is to see. */
const EASY_MISS = { longFifteen: 0.45, nobs: 0.5, flush: 0.25, other: 0 }
/** Easy only: weight of each throw in the better half of the ranking, best first. */
const EASY_THROW_DECAY = 0.55

const seriesOf = (view: GameView, series: number) => view.played.filter(p => p.series === series).map(p => p.card)
const pegPoints = (series: Card[], card: Card) => sumPoints(pegCombos([...series, card], null))

/**
 * The bot's next action for the seat in `view`, or null if the game is not waiting for it.
 * Uses only what the view shows. Every action returned is legal in the current phase.
 * A seat playing as one of the drawn opponents (see family.ts) keeps its level and adds its own style.
 */
export function chooseAction(view: GameView, level: BotLevel, random: () => number = Math.random): Action | null {
  const me = view.seat
  if (!view.waitingFor.includes(me)) return null
  const claim = view.claim
  const style = opponentOf(view.seats[me])?.style
  const mugFind = style?.mug ?? MUG_FIND[level]
  switch (view.phase) {
    case 'cutForDeal': return { type: 'cutForDeal', index: Math.floor(random() * 52) }
    case 'discard': return { type: 'discard', cards: chooseThrow(view, level, random, style) }
    case 'cutStarter': return { type: 'cutStarter', index: Math.floor(random() * Math.max(1, view.deckCount)) }
    case 'heels': return { type: 'claim', cards: [view.starter!] }
    case 'play': {
      const mug = view.canMugPeg && !justFailed(view) ? missedPeg(view) : []
      if (mug.length && random() < mugFind) return { type: 'claim', cards: mug[0].cards }
      return { type: 'play', card: choosePlay(view, level, random, style) }
    }
    case 'pegClaim': {
      const left = remaining(pegCombos(seriesOf(view, view.series), pegEnd(view)), claim!.claimed)
      return ownerStep(view, level, left)
    }
    case 'count': return ownerStep(view, level, remaining(countAvailable(view), claim!.claimed))
    case 'muggins': {
      const left = remaining(countAvailable(view), [...claim!.claimed, ...claim!.taken.flat()])
      if (left.length && !justFailed(view) && random() < mugFind) return { type: 'claim', cards: left[0].cards }
      return { type: 'finish' }
    }
    case 'reveal': return { type: 'ack' }
    default: return null
  }
}

/** True if this seat's last claim was refused. Guards against repeating a selection the engine does not accept. */
function justFailed(view: GameView): boolean {
  const e = view.events[view.events.length - 1]
  return !!e && e.type === 'badClaim' && e.seat === view.seat
}

/** One step of the owner's own count: claim the next combination, or finish. */
function ownerStep(view: GameView, level: BotLevel, left: Combo[]): Action {
  if (!left.length || justFailed(view)) return { type: 'finish' }
  if (level !== 'easy' || view.claim!.item === 'peg') return { type: 'claim', cards: left[0].cards }
  const seen = left.find(c => !overlooks(view, c))
  return seen ? { type: 'claim', cards: seen.cards } : { type: 'finish' }
}

/**
 * Easy bot: whether it overlooks this combination. Fixed per deal and combination, so asking again
 * gives the same answer. After a warning it looks again and finds about half of what it missed.
 */
function overlooks(view: GameView, combo: Combo): boolean {
  const p = combo.kind === 'fifteen' && combo.cards.length >= 3 ? EASY_MISS.longFifteen
    : combo.kind === 'nobs' ? EASY_MISS.nobs : combo.kind === 'flush' ? EASY_MISS.flush : EASY_MISS.other
  const key = `${view.id}|${view.dealNo}|${view.seat}|${view.claim!.item}|${comboKey(combo)}`
  if (unit(key) >= p) return false
  return !view.claim!.warned || unit(key + '|again') < 0.5
}

/** A stable number in [0, 1) from a string. */
function unit(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/** Everything in the hand or crib being counted, worked out from the face-up cards. */
function countAvailable(view: GameView): Combo[] {
  const c = view.claim!
  const cards = c.item === 'crib' ? view.crib : view.shownHands[c.seat]
  if (!cards || view.starter === null) return []
  return handCombos(cards, view.starter, c.item === 'crib')
}

/** Events of the current pegging series, newest last. */
function seriesEvents(view: GameView): GameEvent[] {
  const ev = view.events
  let i = ev.length - 1
  for (; i >= 0; i--) {
    const e = ev[i]
    if (e.type === 'deal' || (e.type === 'played' && e.count === valueOf(e.card))) break
  }
  return ev.slice(Math.max(0, i))
}

/** How the pegging series ended with the card just played, as the engine scores it. */
function pegEnd(view: GameView): 'go' | 'last' | null {
  if (view.handCounts.every(n => n === 0)) return 'last'
  const seat = view.claim!.seat
  const mine = view.hand.some(c => view.count + valueOf(c) <= 31)
  if (mine) return null
  const said = new Set(seriesEvents(view).flatMap(e => (e.type === 'go' ? [e.seat] : [])))
  const othersOut = view.handCounts.every((n, s) => s === seat || n === 0 || said.has(s))
  return othersOut ? 'go' : null
}

/** Muggins: pegging points the previous player left unclaimed, open to this seat before it plays. */
function missedPeg(view: GameView): Combo[] {
  const ev = view.events
  let i = ev.length - 1
  while (i >= 0 && ev[i].type !== 'played') i--
  if (i < 0) return []
  const last = ev[i] as Extract<GameEvent, { type: 'played' }>
  if (last.seat === view.seat) return []
  const lastPlay = view.played[view.played.length - 1]
  if (!lastPlay || lastPlay.card !== last.card) return []
  const series = seriesOf(view, lastPlay.series)
  const restarted = view.series !== lastPlay.series
  const anyLeft = view.handCounts.some(n => n > 0)
  const end = !anyLeft ? 'last' : restarted && last.count !== 31 ? 'go' : null
  const claimed = ev.slice(i + 1).flatMap(e => (e.type === 'claimed' ? e.combos : []))
  return remaining(pegCombos(series, end), claimed)
}

// ---------------------------------------------------------------- discard

/** How much each style leans away from the plain average, in points. */
const LEAN = 0.35

/** The ranking as this style sees it, best first. */
function styled(ranked: ThrowEval[], isDealer: boolean, style: Style | undefined): ThrowEval[] {
  const kind = style?.throws
  if (!kind) return ranked
  const value = (t: ThrowEval) => t.total + LEAN * (
    kind === 'bold' ? t.handMax - t.handAvg
      : kind === 'safe' ? t.handMin - t.handAvg
        : isDealer ? t.cribAvg : -t.cribAvg)
  return [...ranked].sort((a, b) => value(b) - value(a))
}

function chooseThrow(view: GameView, level: BotLevel, random: () => number, style?: Style): Card[] {
  const players = view.config.players
  const isDealer = view.dealer === view.seat
  const ranked = styled(rankThrows(view.hand, isDealer, players), isDealer, style)
  if (level === 'easy') {
    // From the better half, favouring the best: a near miss rather than a random throw.
    const half = ranked.slice(0, Math.ceil(ranked.length / 2))
    const weights = half.map((_, i) => EASY_THROW_DECAY ** i)
    let r = random() * weights.reduce((a, b) => a + b, 0)
    for (let i = 0; i < half.length; i++) if ((r -= weights[i]) < 0) return half[i].thrown
    return half[0].thrown
  }
  if (level === 'medium') return ranked[0].thrown
  return endgameThrow(view, ranked, isDealer).thrown
}

/**
 * Near the end, maximise the chance of reaching the target rather than the average.
 * The pone counts first, so a pone who can win on the count plays for the hand alone.
 */
function endgameThrow(view: GameView, ranked: ThrowEval[], isDealer: boolean): ThrowEval {
  const target = view.config.target
  const need = target - view.scores[view.seat]
  const oppNeed = Math.min(...view.scores.filter((_, s) => s !== view.seat).map(x => target - x))
  if (need > 30 && oppNeed > 20) return ranked[0]
  const peg = isDealer ? 4 : 2
  const known = new Set(view.hand)
  let best = ranked[0], bestScore = -Infinity
  for (const t of ranked) {
    const extra = peg + (isDealer ? Math.round(t.cribAvg) : 0)
    let hit = 0, n = 0
    for (let s = 0; s < 52; s++) {
      if (known.has(s)) continue
      n++
      if (scoreHand(t.kept, s, false) + extra >= need) hit++
    }
    // When the opponent is close and I am not, keep their crib small as well.
    const defend = !isDealer && oppNeed <= 15 && need > 25 ? -t.cribAvg : 0
    const score = (need <= 30 ? (hit / n) * 30 : 0) + t.total + defend
    if (score > bestScore) { bestScore = score; best = t }
  }
  return best
}

// ---------------------------------------------------------------- pegging

/** A careful player counts the reply for this much more than it is worth. */
const CAREFUL = 1.4

function choosePlay(view: GameView, level: BotLevel, random: () => number, style?: Style): Card {
  const options = view.playable
  if (options.length === 1) return options[0]
  const series = seriesOf(view, view.series)
  if (style?.pegging === 'careful') return best(options, c => lookahead(view, series, c, CAREFUL))
  if (level === 'easy') {
    // Takes points in front of it, otherwise gets rid of high cards first. Never thinks about the reply.
    return best(options, c => pegPoints(series, c) + valueOf(c) * 0.01 + random() * 0.001)
  }
  if (level === 'medium') {
    return best(options, c => {
      const count = view.count + valueOf(c)
      let v = pegPoints(series, c)
      if (count === 5 || count === 21) v -= 1.5
      if (view.count === 0 && rankOf(c) === 4) v -= 1.5
      return v + valueOf(c) * 0.02
    })
  }
  return best(options, c => lookahead(view, series, c))
}

function best(options: Card[], value: (c: Card) => number): Card {
  let out = options[0], top = -Infinity
  for (const c of options) {
    const v = value(c)
    if (v > top) { top = v; out = c }
  }
  return out
}

/** Expected net points of playing `card`: my points, the next player's best reply, and my answer to it. */
function lookahead(view: GameView, series: Card[], card: Card, fear = 1): number {
  const p = view.config.players
  const count = view.count + valueOf(card)
  const myRest = view.hand.filter(c => c !== card)
  const afterMe = [...series, card]
  let value = pegPoints(series, card)

  // Unseen cards by rank: everything not in my hand, on the table, or the starter.
  const seen = new Array(13).fill(0)
  for (const c of view.hand) seen[rankOf(c)]++
  for (const x of view.played) seen[rankOf(x.card)]++
  if (view.starter !== null) seen[rankOf(view.starter)]++
  const unseenTotal = 52 - seen.reduce((a, b) => a + b, 0)

  let next = -1
  for (let k = 1; k < p; k++) {
    const s = (view.seat + k) % p
    if (view.handCounts[s] > 0) { next = s; break }
  }
  const others = view.handCounts.reduce((a, n, s) => a + (s === view.seat ? 0 : n), 0)
  if (next < 0) {
    // Nobody else has cards: I keep playing; the last card scores 1.
    return value + (myRest.length === 0 ? 1 : 0) + valueOf(card) * 0.01
  }
  const k = view.handCounts[next]
  const hasRank = (r: number) => {
    const n = 4 - seen[r]
    if (n <= 0) return 0
    let none = 1
    for (let i = 0; i < k; i++) none *= Math.max(0, unseenTotal - n - i) / (unseenTotal - i)
    return 1 - none
  }

  // The next player's replies, best for them first (their points minus my answer).
  const replies: { net: number; prob: number }[] = []
  for (let r = 0; r < 13; r++) {
    const v = Math.min(r + 1, 10)
    if (count + v > 31) continue
    const prob = hasRank(r)
    if (!prob) continue
    const rc = r // a card of rank r; suits do not matter in pegging
    const theirs = pegPoints(afterMe, rc)
    const afterThem = [...afterMe, rc]
    let answer = 0
    for (const m of myRest) if (count + v + valueOf(m) <= 31) answer = Math.max(answer, pegPoints(afterThem, m))
    replies.push({ net: theirs - answer * 0.8, prob })
  }
  replies.sort((a, b) => b.net - a.net)
  let none = 1, expected = 0
  for (const r of replies) {
    expected += none * r.prob * r.net
    none *= 1 - r.prob
  }
  value -= expected * fear
  // Nobody can answer: a go for me if I cannot continue, or more chances if I can.
  if (count !== 31) {
    const canContinue = myRest.some(m => count + valueOf(m) <= 31)
    value += none * (canContinue ? 0.6 : others > 0 || myRest.length ? 1 : 0)
  }
  // Keep low cards for the end of a series.
  if (count < 22) value += valueOf(card) * 0.03
  return value
}
