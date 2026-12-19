import { remaining } from '../../engine/score'
import type { Card, Combo, GameView, Phase } from '../../engine/types'
import type { Emote, SessionSnapshot } from '../../net/types'
import type { Settings } from '../../store/types'

/** The person holding the phone is "you"; everyone else by name. */
export const nameOf = (view: GameView, seat: number, me: number) => (seat === me ? 'You' : view.seats[seat]?.name ?? 'Player')
export const possessive = (view: GameView, seat: number, me: number) => (seat === me ? 'your' : `${view.seats[seat]?.name ?? 'Player'}'s`)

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

export const throwCount = (view: GameView) => (view.config.players === 2 ? 2 : 1)

/** Cards of one pegging series, in play order. */
export const seriesCards = (view: GameView, series: number): Card[] => view.played.filter(p => p.series === series).map(p => p.card)

/** What to tell a player who cannot play a card: they can only say go, or take 1 for the go or last card. */
export function pegPrompt(view: GameView): string | null {
  if (view.pegAction === 'go') return "You can't play"
  if (view.pegAction === 'last') return view.handCounts.some(n => n > 0) ? 'Nobody can go: 1 for you' : 'Last card: 1 for you'
  return null
}

const WAIT: Record<Phase, (n: string) => string> = {
  cutForDeal: n => `Waiting for ${n} to cut`,
  discard: n => `Waiting for ${n} to throw`,
  cutStarter: n => `${n} is cutting the deck`,
  heels: n => `${n} is taking his heels`,
  play: n => `${n}'s turn`,
  pegClaim: n => `${n}'s turn`,
  count: n => `${n} is counting`,
  muggins: n => `${n} is looking for missed points`,
  reveal: n => `Waiting for ${n}`,
  gameOver: () => 'Game over',
}

export function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

/** "Waiting for Sam to throw", or null if the game is waiting for this seat. */
export function waitText(view: GameView, me: number): string | null {
  const others = view.waitingFor.filter(s => s !== me)
  if (view.waitingFor.includes(me) || !others.length) return null
  return WAIT[view.phase](joinNames(others.map(s => view.seats[s]?.name ?? 'Player')))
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
  alex: 'bridge', themuggins: 'wash', santa: 'bridge',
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
