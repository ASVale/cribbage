import { handCombos, rankOf } from '../engine/score'
import type { Card, DealRecord, GameRecord } from '../engine/types'
import { seasonOf, seasonYear, twelfthDay, twelfthStart } from './season'

/** Twelve days of cribbage: one small challenge a day from 25 December to 5 January, done by a finished game. */
export interface TwelveDay { day: number; title: string; how: string }

export const TWELVE: TwelveDay[] = [
  { day: 1, title: 'Christmas Day game', how: 'Finish a game.' },
  { day: 2, title: 'Two of a kind', how: 'Hold a hand with a pair in it.' },
  { day: 3, title: 'Three in a row', how: 'Hold a hand with a run of three or more.' },
  { day: 4, title: 'Four on the pegs', how: 'Peg 4 or more in one deal.' },
  { day: 5, title: 'Five alive', how: 'Hold a hand worth 8 or more that has a five in it.' },
  { day: 6, title: 'Six in the box', how: 'Count 6 or more in your own crib.' },
  { day: 7, title: 'Lucky seven', how: 'Win a game by 7 or more.' },
  { day: 8, title: 'Eight on the pegs', how: 'Peg 8 or more in one deal.' },
  { day: 9, title: 'Nothing missed', how: 'Finish a game of 3 deals or more without missing a point.' },
  { day: 10, title: 'Ten clear', how: 'Be 10 or more ahead at the end of a deal.' },
  { day: 11, title: 'Eleven or more', how: 'Hold a hand worth 11 or more.' },
  { day: 12, title: 'Twelfth Night', how: 'Hold a hand or a crib of your own worth 12 or more.' },
]

const FIVE = 4

/** The four cards kept: the ones dealt minus the ones thrown. Null when the cards are no longer saved. */
function kept(d: DealRecord, me: number): Card[] | null {
  const left = [...(d.dealt?.[me] ?? [])]
  if (!left.length) return null
  for (const c of d.thrown?.[me] ?? []) {
    const i = left.indexOf(c)
    if (i >= 0) left.splice(i, 1)
  }
  return left.length === 4 ? left : null
}

/** Whether the hand held in this deal has a combination of this kind (pair, or a run of any length). */
function holds(d: DealRecord, me: number, kind: 'pair' | 'run'): boolean {
  const hand = kept(d, me)
  if (!hand || d.starter === null || d.starter === undefined) return false
  return handCombos(hand, d.starter, false).some(c => c.kind === kind)
}

/** Whether this finished game completes the challenge of that day, from the point of view of its owner. */
export function dayDone(day: number, r: GameRecord): boolean {
  const me = r.mySeat
  const deals = r.history ?? []
  const others = (a: number[] | undefined) => (a ?? []).filter((_, i) => i !== me)
  switch (day) {
    case 1: return true
    case 2: return deals.some(d => holds(d, me, 'pair'))
    case 3: return deals.some(d => holds(d, me, 'run'))
    case 4: return deals.some(d => (d.pegged?.[me] ?? 0) >= 4)
    case 5: return deals.some(d => {
      const hand = kept(d, me)
      return !!hand && (d.hands?.[me]?.available ?? 0) >= 8 && hand.some(c => rankOf(c) === FIVE)
    })
    case 6: return deals.some(d => d.dealer === me && (d.crib?.available ?? 0) >= 6)
    case 7: return r.winner === me && r.scores[me] - Math.max(...others(r.scores)) >= 7
    case 8: return deals.some(d => (d.pegged?.[me] ?? 0) >= 8)
    case 9: {
      if (deals.length < 3) return false
      let missed = 0
      for (const d of deals) {
        const mine = d.hands?.[me]
        if (mine) missed += mine.available - mine.taken
        if (d.dealer === me && d.crib) missed += d.crib.available - d.crib.taken
        missed += d.pegMissed?.[me] ?? 0
      }
      return missed === 0
    }
    case 10: return deals.some(d => {
      const s = d.scoresAfter
      return !!s && s.length === r.seats.length && s[me] - Math.max(...others(s)) >= 10
    })
    case 11: return deals.some(d => (d.hands?.[me]?.available ?? 0) >= 11)
    case 12: return deals.some(d => (d.hands?.[me]?.available ?? 0) >= 12 || (d.dealer === me && (d.crib?.available ?? 0) >= 12))
    default: return false
  }
}

/** The saved map plus any day newly done. Returns the same object when nothing is new. */
export function withTwelve(done: Record<string, number>, records: GameRecord[], now: Date): Record<string, number> {
  const upTo = twelfthDay(now)
  if (seasonOf(now) !== 'christmas' || upTo < 1) return done
  const year = seasonYear(now)
  const end = new Date(year + 1, 0, 6).getTime()
  const list = records.filter(r => r.mode !== 'daily').sort((a, b) => a.endedAt - b.endedAt)
  let next = done
  for (let day = 1; day <= upTo; day++) {
    const key = `${year}-${day}`
    if (done[key] !== undefined) continue
    const start = twelfthStart(year, day).getTime()
    const hit = list.find(r => r.endedAt >= start && r.endedAt < end && dayDone(day, r))
    if (!hit) continue
    if (next === done) next = { ...done }
    next[key] = hit.endedAt
  }
  return next
}

export interface TwelveView {
  year: number
  today: number
  count: number
  days: { day: number; title: string; how: string; state: 'locked' | 'open' | 'done'; at: number | null; opens: Date }[]
}

export function twelveView(done: Record<string, number>, now: Date): TwelveView {
  const year = seasonYear(now)
  const today = twelfthDay(now)
  const days = TWELVE.map(t => {
    const at = done[`${year}-${t.day}`] ?? null
    const state: 'locked' | 'open' | 'done' = at !== null ? 'done' : t.day <= today ? 'open' : 'locked'
    return { ...t, state, at, opens: twelfthStart(year, t.day) }
  })
  return { year, today, count: days.filter(d => d.state === 'done').length, days }
}
