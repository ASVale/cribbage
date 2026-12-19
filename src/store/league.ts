import { sameSide } from '../engine/sides'
import { peopleAt } from '../engine/table'
import type { GameRecord, Mate } from '../engine/types'

/** Games a player needs in a month before they can hold the trophy. */
export const MIN_GAMES = 3

export interface LeagueRow {
  key: string
  name: string
  avatar: string
  kind: 'human' | 'bot'
  me: boolean
  played: number
  won: number
  points: number
}

/** Local 'YYYY-MM'. */
export const monthKey = (t: number): string => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Every game that can count: no daily hands, no repeated ids. Oldest first. */
function counted(records: GameRecord[]): GameRecord[] {
  const ids = new Set<string>()
  return records
    .filter(r => r.mode !== 'daily' && !ids.has(r.id) && ids.add(r.id))
    .sort((a, b) => a.endedAt - b.endedAt)
}

const humans = (r: GameRecord) => peopleAt(r.seats).filter(s => s.kind === 'human').length

/** Months that have at least one counted game, newest first. */
export function leagueMonths(records: GameRecord[]): string[] {
  return [...new Set(counted(records).map(r => monthKey(r.endedAt)))].sort().reverse()
}

/**
 * The counted games of one month, oldest first. Games well outside the month are dropped by their time alone before
 * anything is sorted or dated, so a long history costs next to nothing here.
 */
function countedIn(records: GameRecord[], month: string): GameRecord[] {
  const [y, m] = month.split('-').map(Number)
  // Two days' slack either side covers every time zone; monthKey then decides exactly.
  const from = Date.UTC(y, m - 1, 1) - 2 * 86_400_000, to = Date.UTC(y, m, 1) + 2 * 86_400_000
  const near = Number.isFinite(from) ? records.filter(r => r.endedAt >= from && r.endedAt <= to) : records
  return counted(near).filter(r => monthKey(r.endedAt) === month)
}

/** True if two or more people shared a table in a counted game that month. */
export function hasPeopleGames(records: GameRecord[], month: string): boolean {
  return countedIn(records, month).some(r => humans(r) >= 2)
}

const rowKey = (s: Mate) =>
  s.kind === 'human' && s.id.startsWith('guest-') ? `guest:${s.name.trim().toLowerCase()}` : s.id

export function leagueTable(records: GameRecord[], month: string, opts: { bots: boolean; myId: string }): LeagueRow[] {
  const rows = new Map<string, LeagueRow>()
  for (const r of countedIn(records, month)) {
    if (!opts.bots && humans(r) < 2) continue
    const points = Math.max(...r.skunks) === 2 ? 4 : Math.max(...r.skunks) === 1 ? 3 : 2
    // Everyone on the winning side wins: a partner on the opposite seat and a mate sharing a seat.
    r.seats.flatMap((seat, i) => peopleAt([seat]).map(s => ({ s, i }))).forEach(({ s, i }) => {
      if (!opts.bots && s.kind === 'bot') return
      const key = rowKey(s)
      const row = rows.get(key) ?? { key, name: s.name, avatar: s.avatar, kind: s.kind, me: false, played: 0, won: 0, points: 0 }
      row.name = s.name
      row.avatar = s.avatar
      row.me = row.me || s.id === opts.myId
      row.played += 1
      if (sameSide(r.config, i, r.winner)) {
        row.won += 1
        row.points += points
      }
      rows.set(key, row)
    })
  }
  const share = (x: LeagueRow) => x.won / x.played
  return [...rows.values()].sort((a, b) =>
    b.points - a.points || share(b) - share(a) || b.played - a.played || a.name.localeCompare(b.name))
}

/** The leader, if they have played enough, won at least once and are clearly ahead of the next one. */
export function champion(rows: LeagueRow[]): LeagueRow | null {
  const [first, second] = rows
  if (!first || first.played < MIN_GAMES || first.won < 1) return null
  if (second && first.points === second.points && first.won / first.played === second.won / second.played) return null
  return first
}

export function trophyHolder(records: GameRecord[], myId: string, now: number = Date.now()): LeagueRow | null {
  const month = monthKey(now)
  return champion(leagueTable(records, month, { bots: !hasPeopleGames(records, month), myId }))
}
