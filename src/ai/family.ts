import { sameSide } from '../engine/sides'
import type { BotLevel, GameRecord, SeatInfo } from '../engine/types'

/**
 * The drawn people as computer opponents, and the hidden one who appears once they have all been beaten.
 * This file is public along with the rest of the code: first names only, nothing private, keep it kind.
 */
export const FAMILY_IDS = ['alex', 'rachel', 'jack', 'adam', 'simon', 'helena', 'richard'] as const
export type FamilyId = (typeof FAMILY_IDS)[number]
/** The order they are played in: youngest first, each harder than the one before. Alex is not on it. */
export const LADDER = ['jack', 'adam', 'simon', 'rachel', 'helena', 'richard'] as const satisfies readonly FamilyId[]
export const BOSS_ID = 'themuggins'
/** A guest who only visits at Christmas. Beating him is kept with the family progress, but he is not one of the seven. */
export const GUEST_ID = 'santa'
/** Two skunks who play as one. They turn up by themselves: see store/skunks.ts. Only in Play the family once beaten. */
export const SKUNKS_ID = 'camandbert'
export type OpponentId = FamilyId | typeof BOSS_ID | typeof GUEST_ID | typeof SKUNKS_ID

/** How one opponent differs from the plain computer player of its level. */
export interface Style {
  level: BotLevel
  /** bold chases the best case, safe protects the worst case, crib cares most about whose crib it is. */
  throws?: 'bold' | 'safe' | 'crib'
  /** careful weighs the other player's reply more heavily. */
  pegging?: 'careful'
  /** Chance of spotting each point an opponent missed in the count, in muggins. Defaults to the level's. */
  mug?: number
  /** How far from the best throw they stray: 0 never, 1 often settles for a throw about a point worse. */
  loose?: number
  /** Chance of pegging by rule of thumb instead of thinking the reply through. */
  hasty?: number
  /** Thinks the pegging through to the last card, by picturing what the other player may hold. Two-player games. */
  deep?: boolean
}

export interface Opponent {
  id: OpponentId
  name: string
  /** One line about how they play. */
  says: string
  style: Style
}

/**
 * The ladder's difficulty is one dial. Everyone on it thinks the pegging through and knows the best throw; what differs
 * is how often they slip: `hasty` pegging by rule of thumb, `loose` settling for a throw that is nearly as good.
 * Measured with scripts/ladder.ts, which must show them in order. The numbers are in docs/LADDER.md.
 */
const rung = (slip: number, mug: number): Style => ({ level: 'hard', deep: true, hasty: slip || undefined, loose: slip * 2 || undefined, mug })

/** How often Cam and Bert slip: Rachel's level first, then a step easier after each loss to them, and never easier than Jack. */
const SKUNK_SLIPS = [0.185, 0.25, 0.31, 0.365]

export const OPPONENTS: Record<OpponentId, Opponent> = {
  // Not on the ladder. Kept so games already played or saved against him still show and finish.
  alex: { id: 'alex', name: 'Alex', says: 'Chases the big hand.', style: { level: 'hard', throws: 'bold' } },
  jack: { id: 'jack', name: 'Jack', says: 'Pegs first, thinks later.', style: rung(0.365, 0.5) },
  adam: { id: 'adam', name: 'Adam', says: 'Gives nothing away.', style: rung(0.31, 0.6) },
  simon: { id: 'simon', name: 'Simon', says: 'Plays it by the book.', style: rung(0.25, 0.7) },
  rachel: { id: 'rachel', name: 'Rachel', says: 'Always has a plan.', style: rung(0.185, 0.8) },
  helena: { id: 'helena', name: 'Helena', says: 'Steady hands, sharp eyes.', style: rung(0.105, 0.9) },
  richard: { id: 'richard', name: 'Richard', says: 'Keeps count of everything.', style: rung(0, 1) },
  // Never slips, takes every point the player misses, and starts HEAD_START points ahead.
  themuggins: { id: 'themuggins', name: 'The Muggins', says: 'Misses nothing. Takes what you miss.', style: rung(0, 1) },
  santa: { id: 'santa', name: 'Father Christmas', says: 'Knows who has been miscounting.', style: { level: 'hard', throws: 'safe', mug: 0.8 } },
  camandbert: { id: 'camandbert', name: 'Cam and Bert', says: 'Cheesemongers. Two heads, one hand.', style: rung(SKUNK_SLIPS[0], 0.8) },
}

export const isFamilyId = (id: string): id is FamilyId => (FAMILY_IDS as readonly string[]).includes(id)
export const isOpponentId = (id: string): id is OpponentId => id === BOSS_ID || id === GUEST_ID || id === SKUNKS_ID || isFamilyId(id)

const avatarId = (s: SeatInfo) => (s.avatar.startsWith('preset:') ? s.avatar.slice(7) : '')

/** The opponent a computer seat is playing as, or null for a plain computer player or a person. */
export function opponentOf(s: SeatInfo | undefined): Opponent | null {
  if (!s || s.kind !== 'bot') return null
  const id = avatarId(s)
  return isOpponentId(id) ? OPPONENTS[id] : null
}

/** How the computer plays this seat, or undefined for a plain computer player. */
export function styleOf(s: SeatInfo | undefined): Style | undefined {
  const o = opponentOf(s)
  return o?.id === SKUNKS_ID && s?.ease ? rung(SKUNK_SLIPS[Math.min(s.ease, SKUNK_SLIPS.length - 1)], 0.5) : o?.style
}

/** Points the last opponent has before the first deal: a thief's head start, shown on the board and told to the player. */
export const HEAD_START = 20

/** Points each seat starts a new game with: the last opponent's head start in a game for two, nothing for anyone else. */
export function headStart(seats: SeatInfo[]): number[] {
  return seats.map(s => (seats.length === 2 && opponentOf(s)?.id === BOSS_ID ? HEAD_START : 0))
}

export function opponentSeat(id: OpponentId, ease = 0): SeatInfo {
  const o = OPPONENTS[id]
  return { id: `bot-family-${id}`, name: o.name, avatar: `preset:${id}`, kind: 'bot', botLevel: o.style.level, ...(ease > 0 && { ease }) }
}

/**
 * The opponents the owner of this record beat in it: the computer players on the other sides when the owner's side won.
 * A partner is never beaten, nor a mate sharing the owner's seat. Daily play-outs start from a set position and do not count.
 */
export function beatenIn(r: GameRecord): OpponentId[] {
  if (r.mode === 'daily' || !sameSide(r.config, r.winner, r.mySeat)) return []
  const ids = r.seats.flatMap((s, i) => {
    if (sameSide(r.config, i, r.mySeat)) return []
    return [opponentOf(s), opponentOf(s.mate)].flatMap(o => (o ? [o.id] : []))
  })
  return [...new Set(ids)]
}
