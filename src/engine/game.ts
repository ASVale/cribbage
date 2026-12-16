import type {
  Action, Card, ClaimError, ClaimState, Combo, DealRecord, GameConfig, GameEvent, GameMode, GameRecord, GameState, GameView,
  ReduceResult, SeatInfo,
} from './types'
import { byRank, handCombos, JACK, matchSelection, pegCombos, rankOf, remaining, sumPoints, valueOf } from './score'
import { shuffled } from './rng'

const FULL_DECK: Card[] = Array.from({ length: 52 }, (_, i) => i)
const STATE_EVENTS = 200
const VIEW_EVENTS = 40

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
type EventBody = DistOmit<GameEvent, 'n'>

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const zeros = (n: number) => range(n).map(() => 0)
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const isCard = (c: unknown): c is Card => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 52
/** A list of distinct cards, or null if malformed. */
const cardList = (x: unknown, max = 13): Card[] | null =>
  Array.isArray(x) && x.length > 0 && x.length <= max && x.every(isCard) && new Set(x).size === x.length ? [...x] : null

const nextSeat = (s: GameState, seat: number, k = 1) => (seat + k) % s.config.players
const unplayed = (s: GameState, seat: number) => s.hands[seat].filter(c => !s.played.some(p => p.card === c))
const canPlay = (s: GameState, seat: number) => unplayed(s, seat).some(c => s.count + valueOf(c) <= 31)
const anyLeft = (s: GameState) => range(s.config.players).some(x => unplayed(s, x).length > 0)
const current = (s: GameState) => s.history[s.history.length - 1]
const seriesCards = (s: GameState) => s.played.filter(p => p.series === s.series).map(p => p.card)

/** Loser's skunk level. 121: below 91 skunk, below 61 double. 61: below 31 skunk. */
export function skunkLevel(score: number, target: 121 | 61): 0 | 1 | 2 {
  if (target === 61) return score < 31 ? 1 : 0
  return score < 61 ? 2 : score < 91 ? 1 : 0
}

function cloneRecord(r: DealRecord): DealRecord {
  return {
    ...r, dealt: r.dealt.map(h => [...h]), thrown: r.thrown.map(h => [...h]), pegged: [...r.pegged],
    pegMissed: [...r.pegMissed], hands: r.hands.map(h => h && { ...h }), crib: r.crib && { ...r.crib },
    muggins: [...r.muggins], scoresAfter: [...r.scoresAfter], ...(r.mugginsFrom && { mugginsFrom: [...r.mugginsFrom] }),
  }
}

/** Copy everything reduce() may change. Combos, played cards and events are never mutated, so they are shared. */
function clone(s: GameState): GameState {
  const c = s.claim
  return {
    ...s, deck: [...s.deck], cuts: [...s.cuts], cutPending: [...s.cutPending], hands: s.hands.map(h => [...h]),
    discarded: [...s.discarded], crib: [...s.crib], played: [...s.played],
    pegMiss: s.pegMiss && { seat: s.pegMiss.seat, combos: [...s.pegMiss.combos] },
    claim: c && {
      ...c, claimed: [...c.claimed], taken: c.taken.map(t => [...t]), pending: [...c.pending],
      available: c.available && [...c.available],
    },
    scores: [...s.scores], prevScores: [...s.prevScores], events: [...s.events],
    history: cloneHistory(s.history),
  }
}

/** Only the current deal changes; within it, dealt cards never change and other entries are replaced, not edited. */
function cloneHistory(h: DealRecord[]): DealRecord[] {
  const out = h.slice()
  const r = out[out.length - 1]
  if (r) out[out.length - 1] = {
    ...r, thrown: r.thrown.slice(), pegged: r.pegged.slice(), pegMissed: r.pegMissed.slice(), hands: r.hands.slice(),
    muggins: r.muggins.slice(), scoresAfter: r.scoresAfter.slice(), ...(r.mugginsFrom && { mugginsFrom: r.mugginsFrom.slice() }),
  }
  return out
}

function emit(s: GameState, e: EventBody) {
  const n = (s.events[s.events.length - 1]?.n ?? 0) + 1
  s.events.push({ ...e, n } as GameEvent)
  if (s.events.length > STATE_EVENTS) s.events.splice(0, s.events.length - STATE_EVENTS)
}

/** Peg points, capped at the target. Reaching the target ends the game at once. */
function peg(s: GameState, seat: number, points: number, reason: 'heels' | 'peg' | 'hand' | 'crib' | 'muggins') {
  if (points <= 0 || s.winner !== null) return
  const from = s.scores[seat]
  const to = Math.min(s.config.target, from + points)
  s.prevScores[seat] = from
  s.scores[seat] = to
  emit(s, { type: 'points', seat, points, from, to, reason })
  if (s.history.length) current(s).scoresAfter = [...s.scores]
  if (to >= s.config.target) {
    s.winner = seat
    s.phase = 'gameOver'
    emit(s, { type: 'gameOver', winner: seat })
  }
}

const newClaim = (s: GameState, seat: number, item: ClaimState['item'], available: Combo[]): ClaimState =>
  ({ seat, item, claimed: [], warned: false, taken: range(s.config.players).map(() => []), pending: [], available })

function blank(config: GameConfig, seats: SeatInfo[], seed: number, opts: { id?: string; now?: number }): GameState {
  const p = config.players
  const [deck, rng] = shuffled(FULL_DECK, seed | 0)
  return {
    v: 1, id: opts.id ?? `g${(seed >>> 0).toString(36)}`, startedAt: opts.now ?? Date.now(),
    config: { ...config }, seats: seats.map(x => ({ ...x })), rev: 0, rng, phase: 'cutForDeal', dealer: 0, dealNo: 0,
    deck, cuts: range(p).map(() => null), cutPending: range(p), hands: range(p).map(() => []),
    discarded: range(p).map(() => false), crib: [], starter: null, played: [], series: 0, count: 0, turn: 0,
    pegMiss: null, claim: null, scores: zeros(p), prevScores: zeros(p), winner: null, events: [], history: [],
  }
}

function startDeal(s: GameState, dealer: number, seat0?: Card[]) {
  const p = s.config.players
  const size = p === 2 ? 6 : 5
  const [deck, rng] = shuffled(FULL_DECK.filter(c => !seat0?.includes(c)), s.rng)
  s.rng = rng
  s.dealer = dealer
  s.dealNo++
  s.hands = range(p).map(() => [])
  for (let i = 0; i < size; i++)
    for (let k = 1; k <= p; k++) {
      const seat = (dealer + k) % p
      s.hands[seat].push(seat === 0 && seat0 ? seat0[i] : deck.pop()!)
    }
  s.crib = p === 3 ? [deck.pop()!] : []
  s.deck = deck
  Object.assign(s, {
    phase: 'discard', discarded: range(p).map(() => false), starter: null, played: [], series: 0, count: 0,
    turn: nextSeat(s, dealer), pegMiss: null, claim: null,
  })
  s.history.push({
    dealer, dealt: s.hands.map(h => [...h]), thrown: range(p).map(() => []), cribExtra: p === 3 ? s.crib[0] : null,
    starter: null, pegged: zeros(p), pegMissed: zeros(p), heels: false, hands: range(p).map(() => null), crib: null,
    muggins: zeros(p), mugginsFrom: zeros(p), scoresAfter: [...s.scores],
  })
  emit(s, { type: 'deal', dealer })
}

export function createGame(config: GameConfig, seats: SeatInfo[], seed: number, opts: { id?: string; now?: number } = {}): GameState {
  return blank(config, seats, seed, opts)
}

/** A game starting at the discard with seat 0 holding exactly `seat0Cards` (daily hand, practice). */
export function createPosition(p: {
  config: GameConfig; seats: SeatInfo[]; seed: number; dealer: number; scores: number[]; seat0Cards: Card[]; id?: string; now?: number
}): GameState {
  const s = blank(p.config, p.seats, p.seed, p)
  const size = p.config.players === 2 ? 6 : 5
  if (cardList(p.seat0Cards, 6)?.length !== size) throw new Error(`createPosition: seat 0 needs ${size} distinct cards`)
  s.cuts = s.cuts.map(() => null)
  s.cutPending = []
  s.scores = p.scores.map(x => clamp(x, 0, p.config.target - 1))
  s.prevScores = [...s.scores]
  startDeal(s, clamp(p.dealer, 0, p.config.players - 1), [...p.seat0Cards])
  return s
}

export function waitingFor(s: GameState): number[] {
  switch (s.phase) {
    case 'cutForDeal': return [...s.cutPending]
    case 'discard': return range(s.config.players).filter(x => !s.discarded[x])
    case 'cutStarter': return [nextSeat(s, s.dealer)]
    case 'heels': return [s.dealer]
    case 'play': return [s.turn]
    case 'pegClaim': case 'count': return s.claim ? [s.claim.seat] : []
    case 'muggins': case 'reveal': return s.claim ? [...s.claim.pending] : []
    default: return []
  }
}

/** True if `seat` already said go in the current series. */
function saidGo(s: GameState, seat: number) {
  for (let i = s.events.length - 1; i >= 0; i--) {
    const e = s.events[i]
    if (e.type === 'go' && e.seat === seat) return true
    if (e.type === 'played' && e.count === valueOf(e.card)) return false
  }
  return false
}

function badClaim(s: GameState, seat: number, reason: ClaimError) {
  emit(s, { type: 'badClaim', seat, reason })
  return null
}

function go(s: GameState, seat: number) {
  if (unplayed(s, seat).length && !saidGo(s, seat)) emit(s, { type: 'go', seat })
}

function startPlay(s: GameState) {
  Object.assign(s, { phase: 'play', turn: nextSeat(s, s.dealer), series: 0, count: 0, claim: null, pegMiss: null })
}

/** After a play (and its claim step): next seat to play, a new series, or the count. */
function afterPeg(s: GameState, player: number) {
  s.phase = 'play'
  s.claim = null
  const p = s.config.players
  if (!anyLeft(s)) {
    s.pegMiss = null
    openCount(s, nextSeat(s, s.dealer), 'hand')
    return
  }
  if (s.count === 31 || !range(p).some(x => canPlay(s, x))) {
    s.series++
    s.count = 0
    for (let k = 1; k <= p; k++)
      if (unplayed(s, nextSeat(s, player, k)).length) { s.turn = nextSeat(s, player, k); break }
  } else {
    for (let k = 1; k <= p; k++) {
      const t = nextSeat(s, player, k)
      if (canPlay(s, t)) { s.turn = t; break }
      go(s, t)
    }
  }
  if (s.pegMiss && s.pegMiss.seat === s.turn) s.pegMiss = null
}

function openCount(s: GameState, seat: number, item: 'hand' | 'crib') {
  s.phase = 'count'
  s.claim = newClaim(s, seat, item, handCombos(item === 'hand' ? s.hands[seat] : s.crib, s.starter!, item === 'crib'))
}

function afterReveal(s: GameState) {
  const c = s.claim!
  if (c.item === 'crib') startDeal(s, nextSeat(s, s.dealer))
  else if (c.seat === s.dealer) openCount(s, s.dealer, 'crib')
  else openCount(s, nextSeat(s, c.seat), 'hand')
}

function toReveal(s: GameState) {
  s.phase = 'reveal'
  s.claim!.pending = range(s.config.players)
}

/** Tap claim by the owner (pegClaim, count). */
function ownerClaim(s: GameState, seat: number, cards: Card[]) {
  const c = s.claim!
  const m = matchSelection(c.available!, c.claimed, cards)
  if (!m.ok) return badClaim(s, seat, m.reason)
  c.claimed.push(...m.combos)
  emit(s, { type: 'claimed', seat, combos: m.combos })
}

/** 'finish' by the owner: what was left unclaimed, or null if warned and still claiming. */
function ownerFinish(s: GameState): Combo[] | null {
  const c = s.claim!
  const left = remaining(c.available!, c.claimed)
  if (left.length && s.config.scoring === 'warn' && !c.warned) {
    c.warned = true
    return null
  }
  return left
}

function apply(s: GameState, seat: number, a: Action): string | null {
  const rec = current(s)
  switch (s.phase) {
    case 'cutForDeal': {
      if (a.type !== 'cutForDeal' || !Number.isInteger(a.index)) return 'Expected a cut'
      const shown = new Set(s.cuts.filter(c => c !== null))
      let i = clamp(a.index, 0, s.deck.length - 1)
      while (shown.has(s.deck[i])) i = (i + 1) % s.deck.length
      s.cuts[seat] = s.deck[i]
      s.cutPending = s.cutPending.filter(x => x !== seat)
      emit(s, { type: 'cutForDeal', seat, card: s.deck[i] })
      if (s.cutPending.length) return null
      const low = Math.min(...s.cuts.map(c => rankOf(c!)))
      const tied = range(s.config.players).filter(x => rankOf(s.cuts[x]!) === low)
      if (tied.length > 1) {
        for (const t of tied) s.cuts[t] = null
        s.cutPending = tied
        ;[s.deck, s.rng] = shuffled(FULL_DECK, s.rng)
        emit(s, { type: 'recut', seats: tied })
      } else {
        emit(s, { type: 'dealerChosen', seat: tied[0] })
        startDeal(s, tied[0])
      }
      return null
    }
    case 'discard': {
      if (a.type !== 'discard') return 'Expected a discard'
      const cards = cardList(a.cards)
      if (!cards || cards.length !== (s.config.players === 2 ? 2 : 1)) return 'Wrong number of cards'
      if (!cards.every(c => s.hands[seat].includes(c))) return 'Card not held'
      s.hands[seat] = s.hands[seat].filter(c => !cards.includes(c))
      s.crib = [...s.crib, ...cards].sort(byRank)
      s.discarded[seat] = true
      rec.thrown[seat] = cards
      emit(s, { type: 'discarded', seat, count: cards.length })
      if (s.discarded.every(Boolean)) {
        s.phase = 'cutStarter'
        s.turn = nextSeat(s, s.dealer)
      }
      return null
    }
    case 'cutStarter': {
      if (a.type !== 'cutStarter' || !Number.isInteger(a.index)) return 'Expected a cut'
      const [starter] = s.deck.splice(clamp(a.index, 0, s.deck.length - 1), 1)
      s.starter = rec.starter = starter
      emit(s, { type: 'starter', card: starter })
      if (rankOf(starter) === JACK) s.phase = 'heels'
      else startPlay(s)
      return null
    }
    case 'heels': {
      if (a.type === 'finish') return 'Take his heels first'
      if (a.type !== 'claim') return 'Expected a claim'
      const cards = cardList(a.cards)
      if (!cards) return 'Bad selection'
      const heels: Combo = { kind: 'heels', cards: [s.starter!], points: 2 }
      const m = matchSelection([heels], [], cards)
      if (!m.ok) return badClaim(s, seat, m.reason)
      emit(s, { type: 'claimed', seat, combos: [heels] })
      rec.heels = true
      peg(s, seat, 2, 'heels')
      if (s.winner === null) startPlay(s)
      return null
    }
    case 'play': {
      if (a.type === 'claim') {
        if (s.config.scoring !== 'muggins') return 'Nothing to claim'
        const cards = cardList(a.cards)
        if (!cards) return 'Bad selection'
        const miss = s.pegMiss?.combos ?? []
        const m = matchSelection(miss, [], cards)
        if (!m.ok) return badClaim(s, seat, m.reason)
        const from = s.pegMiss!.seat
        s.pegMiss = { seat: from, combos: remaining(miss, m.combos) }
        emit(s, { type: 'claimed', seat, combos: m.combos })
        const points = sumPoints(m.combos)
        rec.muggins[seat] += points
        if (rec.mugginsFrom) rec.mugginsFrom[from] += points
        peg(s, seat, points, 'muggins')
        return null
      }
      if (a.type !== 'play' || !isCard(a.card)) return 'Expected a card'
      const card = a.card
      if (!unplayed(s, seat).includes(card)) return 'Card not held'
      if (s.count + valueOf(card) > 31) return 'Over 31'
      s.pegMiss = null
      s.played.push({ card, seat, series: s.series })
      s.count += valueOf(card)
      emit(s, { type: 'played', seat, card, count: s.count })
      const p = s.config.players
      const end = !anyLeft(s) ? 'last' : range(p).some(x => canPlay(s, x)) ? null : 'go'
      if (end === 'go' && s.count !== 31) for (let k = 1; k < p; k++) go(s, nextSeat(s, seat, k))
      const combos = pegCombos(seriesCards(s), end)
      if (s.config.scoring === 'warn' && !combos.length) afterPeg(s, seat)
      else {
        s.phase = 'pegClaim'
        s.claim = newClaim(s, seat, 'peg', combos)
      }
      return null
    }
    case 'pegClaim': case 'count': {
      if (a.type === 'claim') {
        const cards = cardList(a.cards)
        if (!cards) return 'Bad selection'
        ownerClaim(s, seat, cards)
        return null
      }
      if (a.type !== 'finish') return 'Expected a claim or finish'
      const left = ownerFinish(s)
      if (!left) return null
      const c = s.claim!
      const points = sumPoints(c.claimed)
      if (c.item === 'peg') {
        rec.pegged[seat] += points
        rec.pegMissed[seat] += sumPoints(left)
        peg(s, seat, points, 'peg')
        if (s.winner !== null) return null
        s.pegMiss = s.config.scoring === 'muggins' && left.length ? { seat, combos: left } : null
        afterPeg(s, seat)
        return null
      }
      const score = { available: sumPoints(c.available!), taken: points }
      if (c.item === 'crib') rec.crib = score
      else rec.hands[seat] = score
      peg(s, seat, points, c.item)
      if (s.winner !== null) return null
      if (s.config.scoring === 'muggins') {
        s.phase = 'muggins'
        c.pending = range(s.config.players - 1).map(k => nextSeat(s, seat, k + 1))
      } else toReveal(s)
      return null
    }
    case 'muggins': {
      const c = s.claim!
      if (a.type === 'claim') {
        const cards = cardList(a.cards)
        if (!cards) return 'Bad selection'
        const m = matchSelection(c.available!, [...c.claimed, ...c.taken.flat()], cards)
        if (!m.ok) return badClaim(s, seat, m.reason)
        c.taken[seat].push(...m.combos)
        emit(s, { type: 'claimed', seat, combos: m.combos })
        return null
      }
      if (a.type !== 'finish') return 'Expected a claim or finish'
      c.pending = c.pending.filter(x => x !== seat)
      const points = sumPoints(c.taken[seat])
      rec.muggins[seat] += points
      if (rec.mugginsFrom) rec.mugginsFrom[c.seat] += points
      peg(s, seat, points, 'muggins')
      if (s.winner === null && !c.pending.length) toReveal(s)
      return null
    }
    case 'reveal': {
      if (a.type !== 'ack') return 'Expected ack'
      const c = s.claim!
      c.pending = c.pending.filter(x => x !== seat)
      if (!c.pending.length) afterReveal(s)
      return null
    }
    default: return 'Game over'
  }
}

/** Pure: returns a new state. Never throws; illegal or malformed actions give ok:false. */
export function reduce(state: GameState, seat: number, action: Action): ReduceResult {
  try {
    if (!Number.isInteger(seat) || seat < 0 || seat >= state.config.players) return { ok: false, error: 'Bad seat' }
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') return { ok: false, error: 'Bad action' }
    if (!waitingFor(state).includes(seat)) return { ok: false, error: 'Not your turn' }
    const s = clone(state)
    const error = apply(s, seat, action)
    if (error) return { ok: false, error }
    s.rev++
    return { ok: true, state: s }
  } catch {
    return { ok: false, error: 'Bad action' }
  }
}

/** Seats whose four-card hands are face up: counted or being counted. */
function shown(s: GameState, seat: number) {
  if (s.phase === 'gameOver') return true
  const c = s.claim
  if (!c || !['count', 'muggins', 'reveal'].includes(s.phase)) return false
  const p = s.config.players
  const pos = (x: number) => (x - s.dealer - 1 + p) % p
  return pos(seat) <= (c.item === 'crib' ? p : pos(c.seat))
}

export function viewFor(s: GameState, seat: number): GameView {
  const p = s.config.players
  const over = s.phase === 'gameOver'
  const hand = unplayed(s, seat)
  const myTurn = s.phase === 'play' && s.turn === seat
  const cribShown = over || (s.claim?.item === 'crib' && ['count', 'muggins', 'reveal'].includes(s.phase))
  const c = s.claim
  return {
    seat, id: s.id, startedAt: s.startedAt, config: { ...s.config }, seats: s.seats.map(x => ({ ...x })), rev: s.rev,
    phase: s.phase, dealer: s.dealer, dealNo: s.dealNo, cuts: [...s.cuts], cutPending: [...s.cutPending], hand,
    shownHands: range(p).map(x => (shown(s, x) ? [...s.hands[x]] : null)),
    handCounts: range(p).map(x => unplayed(s, x).length), discarded: [...s.discarded], cribCount: s.crib.length,
    crib: cribShown ? [...s.crib] : null, starter: s.starter, deckCount: s.deck.length, played: [...s.played],
    series: s.series, count: s.count, turn: s.turn,
    playable: myTurn ? hand.filter(x => s.count + valueOf(x) <= 31) : [],
    canMugPeg: myTurn && s.config.scoring === 'muggins',
    claim: c && {
      ...c, claimed: [...c.claimed], taken: c.taken.map(t => [...t]), pending: [...c.pending],
      available: s.phase === 'reveal' && c.available ? [...c.available] : null,
    },
    waitingFor: waitingFor(s), scores: [...s.scores], prevScores: [...s.prevScores], winner: s.winner,
    events: s.events.slice(-VIEW_EVENTS), history: over ? s.history.map(cloneRecord) : null,
  }
}

export function toRecord(s: GameState, mode: GameMode, mySeat: number, endedAt: number): GameRecord {
  const winner = s.winner ?? -1
  return {
    id: s.id, mode, startedAt: s.startedAt, endedAt, config: { ...s.config }, seats: s.seats.map(x => ({ ...x })), mySeat,
    scores: [...s.scores], winner,
    skunks: s.scores.map((x, i) => (i === winner ? 0 : skunkLevel(x, s.config.target))),
    history: s.history.map(cloneRecord),
  }
}
