import type { Action, Card, GameConfig, PlayerProfile } from '../engine/types'
import type { DailyPicks, Emote } from './types'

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

export function cleanProfile(v: unknown): PlayerProfile | null {
  if (!isObj(v)) return null
  const { id, name, avatar } = v
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null
  if (typeof name !== 'string' || name.length > MAX_NAME) return null
  if (typeof avatar !== 'string' || avatar.length > MAX_AVATAR) return null
  if (avatar && !avatar.startsWith('preset:') && !avatar.startsWith('data:image/')) return null
  return { id, name: name.trim(), avatar }
}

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
  const { players, target, scoring } = v
  if (players !== 2 && players !== 3) return null
  if (target !== 121 && target !== 61) return null
  if (scoring !== 'warn' && scoring !== 'lost' && scoring !== 'muggins') return null
  return { players, target, scoring }
}

/** Approximate size of a received value, without trusting its shape. */
export function sizeOf(v: unknown): number {
  try {
    return JSON.stringify(v)?.length ?? 0
  } catch {
    return Infinity
  }
}
