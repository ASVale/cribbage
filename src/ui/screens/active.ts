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
    turn: data.settings.turn,
    dailyPicks,
    onPeer: (p, daily) => updatePeer(p, daily),
    onRecord: (r: GameRecord) => addRecord(r),
  }
}

/** Record handler for local games. A daily play-out also marks the day's result. */
export function recordFor(dailyDate?: string) {
  return (r: GameRecord) => {
    addRecord(r)
    if (!dailyDate) return
    const day = getData().daily[dailyDate]
    if (day) saveDaily({ ...day, playedOut: r.winner === r.mySeat ? 'won' : 'lost' })
  }
}
