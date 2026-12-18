import { pick } from '../ui/game/voices'

/** Who wears the paper crown from a Christmas cracker. `id` is the player id (SeatInfo.id). */
export interface Crown { id: string; gameId: string; at: number }

const KEY = 'cribbage.crown.v1'

let cache: Crown | null | undefined
const listeners = new Set<() => void>()

function read(): Crown | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object') return null
    const { id, gameId, at } = v as Record<string, unknown>
    if (typeof id !== 'string' || typeof gameId !== 'string' || typeof at !== 'number' || !Number.isFinite(at)) return null
    return { id, gameId, at }
  } catch {
    return null
  }
}

/** The same object until the crown changes, so it is safe to read through useSyncExternalStore. */
export function getCrown(): Crown | null {
  if (cache === undefined) cache = read()
  return cache
}

export function setCrown(c: Crown | null): void {
  cache = c
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage may be full or blocked: the crown still shows until the page closes.
  }
  listeners.forEach(fn => fn())
}

export function subscribeCrown(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** The seat that wins the cracker from this game: the same on every phone. */
export function crownSeat(gameId: string, seats: number): number {
  return seats > 0 ? pick(gameId + ':crown', seats) : 0
}

/** A crown is worn through the next game only: true once a game that started after the crown was won has ended. */
export function crownSpent(c: Crown, game: { id: string; startedAt: number }): boolean {
  return game.id !== c.gameId && game.startedAt >= c.at
}
