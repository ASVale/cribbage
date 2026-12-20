import type { GameRecord, PlayerProfile } from '../../engine/types'
import type { DailyPicks, GameSession } from '../../net/types'
import { addRecord, getData, saveDaily, updatePeer, type NetDeps } from './deps'

/** The one game session this device is in, shared by the lobby and game routes. */
let active: GameSession | null = null
const listeners = new Set<() => void>()

export const getActive = () => active
export function setActive(s: GameSession | null) {
  if (active && active !== s) active.leave()
  active = s
  listeners.forEach(f => f())
}
/** Forget the session without leaving it (it has already ended or left). */
export function dropActive() {
  active = null
  listeners.forEach(f => f())
}
export function onActiveChange(f: () => void) {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

export function dailyPicks(): DailyPicks {
  const out: DailyPicks = {}
  const days = Object.values(getData().daily).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
  for (const d of days) out[d.date] = d.thrown
  return out
}

export function netDeps(): NetDeps {
  const data = getData()
  return {
    profile: data.profile as PlayerProfile,
    shuffle: () => getData().settings.shuffleStyle,
    smelly: () => getData().skunks.smelly > 0,
    turn: data.settings.turn,
    dailyPicks,
    onPeer: (p, daily) => updatePeer(p, daily),
    onRecord: recordGame,
  }
}

/** Game id for a daily play-out. The date in it lets the result be marked even after a reload. */
export const dailyGameId = (date: string) => `daily-${date}-${Date.now().toString(36)}`
const DAILY_ID = /^daily-(\d{4}-\d{2}-\d{2})-/

/** Keeps a finished game. A daily play-out also marks the day's result, also when it was resumed from a save. */
export function recordGame(r: GameRecord) {
  addRecord(r)
  const date = r.mode === 'daily' ? DAILY_ID.exec(r.id)?.[1] : undefined
  const day = date ? getData().daily[date] : undefined
  if (day) saveDaily({ ...day, playedOut: r.winner === r.mySeat ? 'won' : 'lost' })
}
