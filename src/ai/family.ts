import type { BotLevel, GameRecord, SeatInfo } from '../engine/types'

/**
 * The drawn people as computer opponents, and the hidden one who appears once they have all been beaten.
 * This file is public along with the rest of the code: first names only, nothing private, keep it kind.
 */
export const FAMILY_IDS = ['alex', 'rachel', 'jack', 'adam', 'simon', 'helena', 'richard'] as const
export type FamilyId = (typeof FAMILY_IDS)[number]
export const BOSS_ID = 'themuggins'
/** A guest who only visits at Christmas. Beating him is kept with the family progress, but he is not one of the seven. */
export const GUEST_ID = 'santa'
export type OpponentId = FamilyId | typeof BOSS_ID | typeof GUEST_ID

/** How one opponent differs from the plain computer player of its level. */
export interface Style {
  level: BotLevel
  /** bold chases the best case, safe protects the worst case, crib cares most about whose crib it is. */
  throws?: 'bold' | 'safe' | 'crib'
  /** careful weighs the other player's reply more heavily. */
  pegging?: 'careful'
  /** Chance of spotting each point an opponent missed in the count, in muggins. Defaults to the level's. */
  mug?: number
}

export interface Opponent {
  id: OpponentId
  name: string
  /** One line about how they play. */
  says: string
  style: Style
}

export const OPPONENTS: Record<OpponentId, Opponent> = {
  alex: { id: 'alex', name: 'Alex', says: 'Chases the big hand.', style: { level: 'hard', throws: 'bold' } },
  rachel: { id: 'rachel', name: 'Rachel', says: 'Always has a plan.', style: { level: 'hard' } },
  jack: { id: 'jack', name: 'Jack', says: 'Pegs first, thinks later.', style: { level: 'easy' } },
  adam: { id: 'adam', name: 'Adam', says: 'Gives nothing away.', style: { level: 'medium', throws: 'crib', pegging: 'careful' } },
  simon: { id: 'simon', name: 'Simon', says: 'Plays it by the book.', style: { level: 'medium' } },
  helena: { id: 'helena', name: 'Helena', says: 'Steady hands, sharp eyes.', style: { level: 'medium', throws: 'safe', mug: 0.9 } },
  richard: { id: 'richard', name: 'Richard', says: 'Keeps count of everything.', style: { level: 'hard', pegging: 'careful', mug: 1 } },
  themuggins: { id: 'themuggins', name: 'The Muggins', says: 'Misses nothing. Takes what you miss.', style: { level: 'hard', pegging: 'careful', mug: 1 } },
  santa: { id: 'santa', name: 'Father Christmas', says: 'Knows who has been miscounting.', style: { level: 'hard', throws: 'safe', mug: 0.8 } },
}

export const isFamilyId = (id: string): id is FamilyId => (FAMILY_IDS as readonly string[]).includes(id)

const avatarId = (s: SeatInfo) => (s.avatar.startsWith('preset:') ? s.avatar.slice(7) : '')

/** The opponent a computer seat is playing as, or null for a plain computer player or a person. */
export function opponentOf(s: SeatInfo | undefined): Opponent | null {
  if (!s || s.kind !== 'bot') return null
  const id = avatarId(s)
  return id === BOSS_ID || id === GUEST_ID || isFamilyId(id) ? OPPONENTS[id] : null
}

export function opponentSeat(id: OpponentId): SeatInfo {
  const o = OPPONENTS[id]
  return { id: `bot-family-${id}`, name: o.name, avatar: `preset:${id}`, kind: 'bot', botLevel: o.style.level }
}

/** The opponents the owner of this record beat in it. Daily play-outs start from a set position and do not count. */
export function beatenIn(r: GameRecord): OpponentId[] {
  if (r.mode === 'daily' || r.winner !== r.mySeat) return []
  return r.seats.flatMap((s, i) => {
    const o = i === r.mySeat ? null : opponentOf(s)
    return o ? [o.id] : []
  })
}
