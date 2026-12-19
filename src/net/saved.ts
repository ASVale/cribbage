import { sideName } from '../engine/table'
import type { GameMode, GameState, SeatInfo } from '../engine/types'
import type { LobbyState } from './types'
import { isObj } from './validate'

/** Where a device keeps its saved game. localStorage in the app; each simulated phone gets its own in tests. */
export interface KV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function memoryKV(): KV {
  const m = new Map<string, string>()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }
}

const fallback = memoryKV()
const local = (): KV => {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch { /* blocked */ }
  return fallback
}

/** localStorage, or memory if it is missing or refuses (private mode, full). */
export const deviceKV: KV = {
  getItem: k => {
    try {
      return local().getItem(k)
    } catch {
      return fallback.getItem(k)
    }
  },
  setItem: (k, v) => {
    try {
      local().setItem(k, v)
    } catch {
      fallback.setItem(k, v)
    }
  },
  removeItem: k => {
    try {
      local().removeItem(k)
    } catch { /* nothing to remove */ }
    fallback.removeItem(k)
  },
}

const SAVE_KEY = 'cribbage.net.game'
const RECORDED_KEY = 'cribbage.net.recorded'
/** A room that is only a lobby, or a finished game waiting for a rematch, is offered again for this long. */
export const LINGER_MS = 30 * 60_000
/** A guest's save is offered for this long without news from the host. */
const GUEST_MS = 24 * 3_600_000

export type Saved =
  | {
    /** Once the game is on, `lobby.seats` holds the people in table order: the one in place i plays seat i % players. */
    v: 1; kind: 'host'; at: number; code: string; profileId: string; lobby: LobbyState; state: GameState | null
    /** By game seat. */
    subs: number[]; lastActRev: number[]; endedAt: number | null
    /** Player id -> verified device identity that holds the seat. */
    users: Record<string, string>
  }
  | {
    v: 1; kind: 'guest'; at: number; code: string; players: string[]; scores: number[]
    /** Verified identity of the host first met with this code. Only it is listened to on rejoining. */
    host: string
    /** Where the guest was when saved. Missing in older saves: treat as 'game'. */
    stage?: 'lobby' | 'game'
  }
  | { v: 1; kind: 'local'; at: number; mode: GameMode; state: GameState; mySeats: number[] }

export function readSaved(kv: KV): Saved | null {
  try {
    const s = JSON.parse(kv.getItem(SAVE_KEY) ?? 'null')
    return isObj(s) && s.v === 1 && ['host', 'guest', 'local'].includes(s.kind as string) ? s as unknown as Saved : null
  } catch {
    return null
  }
}

export const writeSaved = (kv: KV, s: Saved) => kv.setItem(SAVE_KEY, JSON.stringify(s))

/** Whether a save is still worth offering. */
export function isLive(s: Saved, now = Date.now()): boolean {
  if (s.kind === 'guest') return now - s.at < GUEST_MS
  if (s.kind === 'local') return s.state.phase !== 'gameOver'
  if (s.state && s.state.phase !== 'gameOver') return true
  return now - s.at < LINGER_MS
}

/** Where a save leaves off: in a room before the game, in a game, or after a finished game (host, for a rematch). */
export type SavedStage = 'lobby' | 'game' | 'over'

export function savedStage(s: Saved): SavedStage {
  if (s.kind === 'guest') return s.stage ?? 'game'
  if (s.kind === 'local') return s.state.phase === 'gameOver' ? 'over' : 'game'
  return !s.state ? 'lobby' : s.state.phase === 'gameOver' ? 'over' : 'game'
}

export function savedGame(kv: KV = deviceKV): {
  kind: 'host' | 'guest' | 'local'; code?: string; players: string[]; scores: number[]; at: number; stage: SavedStage
} | null {
  const s = readSaved(kv)
  if (!s || !isLive(s)) return null
  const stage = savedStage(s)
  if (s.kind === 'guest') return { kind: s.kind, code: s.code, players: s.players, scores: s.scores, at: s.at, stage }
  if (s.kind === 'local') return { kind: s.kind, players: s.state.seats.map(seatLabel), scores: s.state.scores, at: s.at, stage }
  const seats = s.state ? s.state.seats : s.lobby.seats.flatMap(x => (x ? [x] : []))
  return { kind: s.kind, code: s.code, players: seats.map(seatLabel), scores: s.state ? s.state.scores : seats.map(() => 0), at: s.at, stage }
}

/** A seat's name in a saved game's summary, with the partner on a shared seat: "Alex and Rachel". Lines up with scores. */
export const seatLabel = (s: SeatInfo) => sideName(s.mate ? [s, s.mate] : [s])

export const discardSaved = (kv: KV = deviceKV) => kv.removeItem(SAVE_KEY)

/** Clears the save only if it is still the given game's, so an old session cannot wipe a newer one. */
export function discardIf(kv: KV, match: (s: Saved) => boolean) {
  const s = readSaved(kv)
  if (s && match(s)) discardSaved(kv)
}

/** onRecord fires once per game per device, even across reloads and rejoins. */
export function claimRecord(kv: KV, id: string): boolean {
  let ids: unknown = []
  try {
    ids = JSON.parse(kv.getItem(RECORDED_KEY) ?? '[]')
  } catch { /* start over */ }
  const list = Array.isArray(ids) ? ids : []
  if (list.includes(id)) return false
  kv.setItem(RECORDED_KEY, JSON.stringify([...list, id].slice(-50)))
  return true
}
