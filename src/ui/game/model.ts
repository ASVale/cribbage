import { remaining } from '../../engine/score'
import { partnerOf, sameSide, sideCount, sideOf, sideSeats, throwsOf } from '../../engine/sides'
import type { Card, Combo, GameView, Mate, Phase } from '../../engine/types'
import type { Emote, SessionSnapshot } from '../../net/types'
import type { Settings } from '../../store/types'

/** A seat by name: "Jack", or "Jack and Adam" when two people share it. */
export const seatName = (view: Pick<GameView, 'seats'>, seat: number) => {
  const s = view.seats[seat]
  return s ? (s.mate ? `${s.name} and ${s.mate.name}` : s.name) : 'Player'
}
/** The same where room is short: "Jo & Nell". */
export const seatShort = (view: Pick<GameView, 'seats'>, seat: number) => {
  const s = view.seats[seat]
  return s?.mate ? `${s.name} & ${s.mate.name}` : s?.name ?? 'Player'
}
/** The person holding the phone is "you"; everyone else by name. */
export const nameOf = (view: GameView, seat: number, me: number) => (seat === me ? 'You' : seatName(view, seat))
export const possessive = (view: GameView, seat: number, me: number) => (seat === me ? 'your' : `${seatName(view, seat)}'s`)

/** A side has one colour everywhere: its pegs, rings, piles and names. Partners share it. */
export const sideColour = (view: Pick<GameView, 'config'>, seat: number) => `var(--peg-${sideOf(view.config, seat)})`
/** True when anybody at the table shares a score: partners opposite, or two people on one seat. */
export const pairsOn = (view: Pick<GameView, 'config' | 'seats'>) => sideCount(view.config) < view.config.players || view.seats.some(s => !!s.mate)
/** The partner sitting opposite `seat`, or null. */
export const partnerSeat = (view: Pick<GameView, 'config'>, seat: number) => partnerOf(view.config, seat)
/** Whoever plays alongside the phone's owner: a partner opposite, or the person sharing the seat. */
export function teammate(view: Pick<GameView, 'config' | 'seats'>, me: number): Mate | null {
  const p = partnerOf(view.config, me)
  return p !== null ? view.seats[p] ?? null : view.seats[me]?.mate ?? null
}
/** "You", "You and Rachel": the phone's owner and whoever shares their score. */
export const myTeamName = (view: Pick<GameView, 'config' | 'seats'>, me: number) => {
  const t = teammate(view, me)
  return t ? `You and ${t.name}` : 'You'
}
/** Seats that won with the winner: the winner and their partner. */
export const onWinningSide = (view: Pick<GameView, 'config' | 'winner'>, seat: number) => view.winner !== null && sameSide(view.config, view.winner, seat)

export interface CountStep { seat: number; item: 'hand' | 'crib' }

/** The order of the count: the player after the dealer first, round to the dealer, then the dealer's crib. */
export const countSteps = (view: GameView): CountStep[] => {
  const n = view.config.players
  return [
    ...Array.from({ length: n }, (_, k) => ({ seat: (view.dealer + 1 + k) % n, item: 'hand' as const })),
    { seat: view.dealer, item: 'crib' as const },
  ]
}

/** Which step of the count is on screen, or -1 outside the count. */
export const countAt = (view: GameView) => {
  const c = view.claim
  return c ? countSteps(view).findIndex(s => s.seat === c.seat && s.item === c.item) : -1
}

/** What the button that leaves a counted hand says: what comes next. */
export const afterCount = (view: GameView, me: number) => {
  const next = countSteps(view)[countAt(view) + 1]
  return next ? `Next: ${possessive(view, next.seat, me)} ${next.item}` : 'Next deal'
}

/** Seats around the table, starting with the player after `me` (play passes to the left). */
export const othersFrom = (view: GameView, me: number) =>
  Array.from({ length: view.config.players - 1 }, (_, k) => (me + k + 1) % view.config.players)

export interface SideResult {
  side: number
  seats: number[]
  /** The people on the side by name, "You" first when the phone's owner is one of them. */
  names: string[]
  score: number
  /** 0 none, 1 skunked, 2 double skunked. Always 0 for the winners. */
  skunk: 0 | 1 | 2
  won: boolean
}

/**
 * Every side at the end of a game, the winners first: one entry per side, so a pair's score is shown once.
 * `you` is the phone owner's seat, or -1 on a phone passed round (then everybody is named).
 */
export function sideResults(view: Pick<GameView, 'config' | 'seats' | 'scores' | 'winner'>, you: number, skunkOf: (score: number) => 0 | 1 | 2): SideResult[] {
  const won = view.winner === null ? -1 : sideOf(view.config, view.winner)
  return Array.from({ length: sideCount(view.config) }, (_, side) => {
    const seats = sideSeats(view.config, side)
    const all = seats.flatMap(x => {
      const s = view.seats[x]
      const own = x === you ? ['You'] : [s.name]
      return s.mate ? [...own, s.mate.name] : own
    })
    const names = all.includes('You') ? ['You', ...all.filter(n => n !== 'You')] : all
    const score = view.scores[seats[0]] ?? 0
    return { side, seats, names, score, skunk: side === won ? 0 : skunkOf(score), won: side === won }
  }).sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score)
}

/** "You win", "You and Rachel win", "Jack and Adam win", "Jack wins". */
export function headline(r: SideResult) {
  return `${joinNames(r.names)} ${r.names.length > 1 || r.names[0] === 'You' ? 'win' : 'wins'}`
}

/** Cards `seat` throws to the crib this deal: 2, 1, or 0 for a seat dealt only four. */
export const throwCount = (view: GameView, seat: number) => throwsOf(view.config, view.dealer, seat)

/**
 * What the throw button says once the cards are picked. The crib is the dealer's, so the words name the dealer; in pairs
 * a partner's crib scores for both of them, and partners call it ours. Shown through the crib naming helper.
 */
export function throwLabel(view: GameView, me: number) {
  if (view.dealer === me) return 'Throw to your crib'
  if (sameSide(view.config, view.dealer, me)) return 'Throw to our crib'
  return `Throw to ${seatName(view, view.dealer)}'s crib`
}

/** Cards of one pegging series, in play order. */
export const seriesCards = (view: GameView, series: number): Card[] => view.played.filter(p => p.series === series).map(p => p.card)

/** What to tell a player who cannot play a card: they can only say go, or take 1 for the go or last card. */
export function pegPrompt(view: GameView): string | null {
  if (view.pegAction === 'go') return "You can't play"
  if (view.pegAction === 'last') return view.handCounts.some(n => n > 0) ? 'Nobody can go: 1 for you' : 'Last card: 1 for you'
  return null
}

/** `many`: the words name more than one person ("Jo and Nell are counting"). */
const WAIT: Record<Phase, (n: string, many: boolean) => string> = {
  cutForDeal: n => `Waiting for ${n} to cut`,
  discard: n => `Waiting for ${n} to throw`,
  cutStarter: (n, m) => `${n} ${m ? 'are' : 'is'} cutting the deck`,
  heels: (n, m) => `${n} ${m ? 'are' : 'is'} taking his heels`,
  play: n => `${n}'s turn`,
  pegClaim: n => `${n}'s turn`,
  count: (n, m) => `${n} ${m ? 'are' : 'is'} counting`,
  muggins: (n, m) => `${n} ${m ? 'are' : 'is'} looking for missed points`,
  reveal: n => `Waiting for ${n}`,
  gameOver: () => 'Game over',
}

export function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}
/** As joinNames, but four names or more become the first two and how many others: "Jo, Kit and 3 others". */
export function fewNames(names: string[]) {
  return names.length <= 3 ? joinNames(names) : `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`
}

/** "Waiting for Sam to throw", or null if the game is waiting for this seat. */
export function waitText(view: GameView, me: number): string | null {
  const others = view.waitingFor.filter(s => s !== me)
  if (view.waitingFor.includes(me) || !others.length) return null
  return WAIT[view.phase](fewNames(others.map(s => seatName(view, s))), others.length > 1 || others.some(s => !!view.seats[s]?.mate))
}

/** Private phases show the seat's own cards, so pass-and-play needs a cover before them. */
export const isPrivate = (view: GameView) => view.hand.length > 0

/**
 * Pass-and-play: which local seat the screen should show. Prefer the seat already shown if it has
 * something to do, otherwise the first local seat the game is waiting for, otherwise stay put.
 */
export function chooseSeat(snap: SessionSnapshot, shown: number): number {
  const mine = snap.mySeats
  const any = latestView(snap)
  if (!any) return shown
  const waiting = mine.filter(s => any.waitingFor.includes(s))
  if (waiting.includes(shown)) return shown
  return waiting[0] ?? (mine.includes(shown) ? shown : mine[0])
}

export function latestView(snap: SessionSnapshot): GameView | null {
  let best: GameView | null = null
  for (const v of Object.values(snap.views)) if (!best || v.rev > best.rev) best = v
  return best
}

/** Combinations nobody claimed, once revealed. */
export function missedCombos(view: GameView): Combo[] {
  const c = view.claim
  if (!c?.available) return []
  return remaining(c.available, [...c.claimed, ...c.taken.flat()])
}

export const EMOTES: { id: Emote; text: string }[] = [
  { id: 'hello', text: 'Hello!' },
  { id: 'nice', text: 'Nice one' },
  { id: 'lucky', text: 'Lucky!' },
  { id: 'ouch', text: 'Ouch' },
  { id: 'thinking', text: 'Hmm, thinking' },
  { id: 'hurry', text: 'Your go!' },
  { id: 'laugh', text: 'Ha ha' },
  { id: 'gg', text: 'Good game' },
]
export const emoteText = (e: Emote) => EMOTES.find(x => x.id === e)?.text ?? ''

type ShuffleStyle = Settings['shuffleStyle']
/** How each of the family shuffles when it is their deal. */
const FAMILY_SHUFFLE: Record<string, ShuffleStyle> = {
  jack: 'wash', adam: 'overhand', simon: 'bridge', rachel: 'wash', helena: 'overhand', richard: 'bridge',
  alex: 'bridge', themuggins: 'wash', santa: 'bridge', camandbert: 'overhand',
}
const LEVEL_SHUFFLE: Record<string, ShuffleStyle> = { easy: 'overhand', medium: 'wash', hard: 'bridge' }

/**
 * The shuffle drawn when this seat deals. A computer player has one that goes with who it is: each of the family has
 * their own, and so does each level. A person online has the one they chose on their own phone, sent with their seat.
 * Null when nothing is known (a phone that has not said, or pass and play): then this phone's own choice is drawn.
 */
export function shuffleOf(seat: { id: string; kind: string; botLevel?: string; shuffle?: ShuffleStyle }): ShuffleStyle | null {
  if (seat.kind !== 'bot') return seat.shuffle ?? null
  const family = /^bot-family-(.+)$/.exec(seat.id)?.[1]
  return (family && FAMILY_SHUFFLE[family]) || LEVEL_SHUFFLE[seat.botLevel ?? ''] || null
}
