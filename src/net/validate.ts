import type { Action, Card, GameConfig, GameView, Mate, Phase, PlayerProfile, Players, SeatInfo, ShuffleStyle } from '../engine/types'
import type { DailyPicks, Emote, LobbyState } from './types'

/**
 * Checks for anything that arrives from another phone. Each returns a clean copy with only known fields, or null.
 * Nothing from the wire reaches the game state without passing through here.
 */

export const EMOTES: readonly Emote[] = ['nice', 'ouch', 'lucky', 'thinking', 'hurry', 'gg', 'hello', 'laugh']
export const MAX_NAME = 40
export const MAX_AVATAR = 150_000
/** Messages a guest may send are small apart from 'hello', which carries a profile photo. */
export const MAX_GUEST_MESSAGE = MAX_AVATAR + 8_000

type Obj = Record<string, unknown>
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const isCard = (v: unknown): v is Card => isInt(v, 0, 51)

function cards(v: unknown, min: number, max: number): Card[] | null {
  if (!Array.isArray(v) || v.length < min || v.length > max || !v.every(isCard)) return null
  return new Set(v).size === v.length ? [...v] : null
}

/** Control, zero-width and direction-override characters could make a name pose as another or garble the screen. */
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]/g
export const liveName = (name: string) => name.replace(UNSAFE, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)

export function cleanProfile(v: unknown): PlayerProfile | null {
  if (!isObj(v)) return null
  const { id, name, avatar } = v
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null
  if (typeof name !== 'string' || name.length > MAX_NAME * 2) return null
  if (typeof avatar !== 'string' || avatar.length > MAX_AVATAR) return null
  if (avatar && !avatar.startsWith('preset:') && !avatar.startsWith('data:image/')) return null
  return { id, name: liveName(name), avatar }
}

const SHUFFLES: readonly ShuffleStyle[] = ['riffle', 'overhand', 'wash', 'bridge']
export const cleanShuffle = (v: unknown): ShuffleStyle | null => SHUFFLES.find(s => s === v) ?? null

export function cleanAction(v: unknown): Action | null {
  if (!isObj(v)) return null
  switch (v.type) {
    case 'cutForDeal':
    case 'cutStarter':
      return isInt(v.index, 0, 51) ? { type: v.type, index: v.index } : null
    case 'discard': {
      const c = cards(v.cards, 1, 2)
      return c ? { type: 'discard', cards: c } : null
    }
    case 'play':
      return isCard(v.card) ? { type: 'play', card: v.card } : null
    case 'claim': {
      const c = cards(v.cards, 1, 16)
      return c ? { type: 'claim', cards: c } : null
    }
    case 'finish':
    case 'go':
    case 'last':
    case 'ack':
      return { type: v.type }
    default:
      return null
  }
}

export function cleanDaily(v: unknown): DailyPicks | null {
  if (v === undefined) return {}
  if (!isObj(v)) return null
  const keys = Object.keys(v)
  if (keys.length > 60) return null
  const out: DailyPicks = {}
  for (const k of keys) {
    const c = cards(v[k], 2, 2)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !c) return null
    out[k] = [c[0], c[1]]
  }
  return out
}

export const cleanEmote = (v: unknown): Emote | null => (EMOTES as readonly unknown[]).includes(v) ? v as Emote : null

export function cleanConfig(v: unknown): GameConfig | null {
  if (!isObj(v)) return null
  const { players, target, scoring, pairs } = v
  if (!isInt(players, 2, 6)) return null
  if (target !== 121 && target !== 61) return null
  if (scoring !== 'warn' && scoring !== 'lost' && scoring !== 'muggins') return null
  if (pairs !== undefined && typeof pairs !== 'boolean') return null
  return { players: players as Players, target, scoring, ...(pairs !== undefined && { pairs }) }
}

/** Approximate size of a received value, without trusting its shape. */
export function sizeOf(v: unknown): number {
  try {
    return JSON.stringify(v)?.length ?? 0
  } catch {
    return Infinity
  }
}

// ---- From the host. Pinned by identity, but still checked so a bad message cannot break the screen.

/** 'pegClaim' is left out: only games saved before pegging scored itself have it, and views never show it. */
const PHASES: readonly Phase[] = ['cutForDeal', 'discard', 'cutStarter', 'heels', 'play', 'count', 'muggins', 'reveal', 'gameOver']
const isArr = (v: unknown, n?: number, max = 100): v is unknown[] =>
  Array.isArray(v) && (n === undefined ? v.length <= max : v.length === n)
const ints = (v: unknown, n: number | undefined, min: number, max: number) => isArr(v, n) && v.every(x => isInt(x, min, max))
const cardsOk = (v: unknown, max: number) => isArr(v, undefined, max) && v.every(isCard)

function cleanPerson(v: unknown): Mate | null {
  const p = cleanProfile(v)
  if (!p || !isObj(v) || (v.kind !== 'human' && v.kind !== 'bot')) return null
  const seat: Mate = { ...p, kind: v.kind }
  if (v.kind === 'bot' && (v.botLevel === 'easy' || v.botLevel === 'medium' || v.botLevel === 'hard')) seat.botLevel = v.botLevel
  // A computer player's shuffle goes with who it is, so only a person's is taken from the wire.
  const shuffle = v.kind === 'human' ? cleanShuffle(v.shuffle) : null
  if (shuffle) seat.shuffle = shuffle
  if (v.kind === 'human' && v.smelly === true) seat.smelly = true
  return seat
}

/**
 * A game seat, with the second person sharing it if `mate` is allowed (a game view). A mate is checked like any
 * seat and never carries a mate of its own; a room's places never have one.
 */
export function cleanSeat(v: unknown, mate = true): SeatInfo | null {
  const seat: SeatInfo | null = cleanPerson(v)
  if (!seat || !isObj(v) || v.mate === undefined || !mate) return seat
  const m = cleanPerson(v.mate)
  return m ? { ...seat, mate: m } : null
}

const MAX_PEOPLE = 6

function cleanSeats(v: unknown): SeatInfo[] | null {
  if (!Array.isArray(v) || v.length < 2 || v.length > MAX_PEOPLE) return null
  const seats = v.map(s => cleanSeat(s))
  if (!seats.every(Boolean)) return null
  return seats.length + seats.filter(s => s!.mate).length <= MAX_PEOPLE ? seats as SeatInfo[] : null
}

export function cleanLobby(v: unknown, yourSeat: unknown): LobbyState | null {
  if (!isObj(v)) return null
  const config = cleanConfig(v.config)
  if (!config || typeof v.code !== 'string' || v.code.length > 10) return null
  const n = config.players
  const raw = v.seats
  if (!isArr(raw, n) || !isArr(v.ready, n) || !v.ready.every(r => typeof r === 'boolean')) return null
  const seats = raw.map(s => (s === null ? null : cleanSeat(s, false)))
  if (!seats[0] || seats.some((s, i) => s === null && raw[i] !== null)) return null
  if (!isInt(yourSeat, 1, n - 1)) return null
  return { code: v.code, config, seats, ready: [...v.ready] as boolean[] }
}

/** Checks every field the screen reads. Returns the view with cleaned seats, or null. */
export function cleanView(v: unknown): GameView | null {
  if (!isObj(v)) return null
  const seats = cleanSeats(v.seats)
  const config = cleanConfig(v.config)
  if (!seats || !config || config.players !== seats.length) return null
  const n = seats.length
  const seat = (x: unknown) => isInt(x, 0, n - 1)
  const ok =
    seat(v.seat) && typeof v.id === 'string' && v.id.length <= 64 && isInt(v.startedAt, 0, 1e15) && isInt(v.rev, 0, 1e9) &&
    PHASES.includes(v.phase as Phase) && seat(v.dealer) && isInt(v.dealNo, 0, 1000) &&
    isArr(v.cuts, n) && v.cuts.every(c => c === null || isCard(c)) && ints(v.cutPending, undefined, 0, n - 1) &&
    cardsOk(v.hand, 6) && isArr(v.shownHands, n) && v.shownHands.every(h => h === null || cardsOk(h, 5)) &&
    ints(v.handCounts, n, 0, 6) && isArr(v.discarded, n) && v.discarded.every(d => typeof d === 'boolean') &&
    isInt(v.cribCount, 0, 4) && (v.crib === null || cardsOk(v.crib, 4)) && (v.starter === null || isCard(v.starter)) &&
    // Six hands of four are played in a deal, and every series has at least one card.
    isInt(v.deckCount, 0, 52) && isArr(v.played, undefined, 24) &&
    v.played.every(p => isObj(p) && isCard(p.card) && seat(p.seat) && isInt(p.series, 0, 24)) &&
    isInt(v.series, 0, 24) && isInt(v.count, 0, 31) && seat(v.turn) && cardsOk(v.playable, 6) &&
    (v.pegAction === null || v.pegAction === 'play' || v.pegAction === 'go' || v.pegAction === 'last') && ints(v.waitingFor, undefined, 0, n - 1) &&
    ints(v.scores, n, 0, 400) && ints(v.prevScores, n, 0, 400) && (v.winner === null || seat(v.winner)) &&
    isArr(v.events, undefined, 60) && v.events.every(e => isObj(e) && typeof e.type === 'string' && typeof e.n === 'number') &&
    (v.history === null || isArr(v.history, undefined, 80)) &&
    (v.claim === null || (isObj(v.claim) && seat(v.claim.seat) && isArr(v.claim.claimed, undefined, 60) &&
      isArr(v.claim.taken, n) && ints(v.claim.pending, undefined, 0, n - 1) &&
      (v.claim.available === null || isArr(v.claim.available, undefined, 200))))
  return ok ? { ...(v as unknown as GameView), seats, config } : null
}

export const cleanLinks = (v: unknown, n: number): ('ok' | 'lost')[] | null =>
  isArr(v, n) && v.every(x => x === 'ok' || x === 'lost') ? [...v] as ('ok' | 'lost')[] : null

export const cleanFlags = (v: unknown, n: number): boolean[] | null =>
  isArr(v, n) && v.every(x => typeof x === 'boolean') ? [...v] as boolean[] : null
