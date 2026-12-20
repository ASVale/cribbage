import { GUEST_ID, LADDER } from '../ai/family'
import { seasonOf } from './season'
import type { GameRecord } from '../engine/types'
import { bestOther, iWon, otherSeats } from './mine'
import { dailySummary } from './stats'
import type { AppData, DailyResult, FamilyProgress, Settings } from './types'

/**
 * Badges, and the card backs and pegs they unlock. Worked out from the saved games, the daily hands and the progress
 * against the family; the store keeps each one from the moment it is earned, so deleting a game never takes one away.
 */
export interface BadgeDef {
  id: string
  title: string
  /** How to earn it. */
  how: string
  /** Not named in the list until it is earned. */
  secret?: true
  /** Left out of the list and of the number to earn, until it is earned. */
  hidden?: true
}

export const BADGES: BadgeDef[] = [
  { id: 'first-win', title: 'First win', how: 'Win a game.' },
  { id: 'wins-10', title: 'Ten up', how: 'Win 10 games.' },
  { id: 'wins-50', title: 'Fifty up', how: 'Win 50 games.' },
  { id: 'games-100', title: 'Regular', how: 'Play 100 games.' },
  { id: 'streak-3', title: 'Hat-trick', how: 'Win 3 games in a row.' },
  { id: 'streak-10', title: 'Unstoppable', how: 'Win 10 games in a row.' },
  { id: 'skunk', title: 'Skunk', how: 'Win by a skunk.' },
  { id: 'double-skunk', title: 'Double skunk', how: 'Win by a double skunk.' },
  { id: 'skunked', title: 'Open a window', how: 'Get skunked. It happens to everyone.' },
  { id: 'whisker', title: 'By a whisker', how: 'Win with an opponent 3 holes or fewer from home.' },
  { id: 'comeback', title: 'Comeback', how: 'Win after being 30 or more behind.' },
  { id: 'three', title: "Three's a crowd", how: 'Win a three-player game.' },
  { id: 'hand-20', title: 'Big hand', how: 'Hold a hand worth 20 or more.' },
  { id: 'hand-24', title: 'Monster hand', how: 'Hold a hand worth 24 or more.' },
  { id: 'hand-28', title: 'One off', how: 'Hold a hand worth 28.' },
  { id: 'hand-29', title: 'The perfect hand', how: 'Hold the 29 hand.' },
  { id: 'nineteen', title: 'The dreaded nineteen', how: 'Hold a hand worth nothing at all.' },
  { id: 'crib-12', title: 'Fat crib', how: 'Count a crib of your own worth 12 or more.' },
  { id: 'sharp-eyes', title: 'Sharp eyes', how: 'Win a game of 5 deals or more without missing a point.' },
  { id: 'muggins', title: 'Muggins', how: 'Take 10 points that opponents missed.' },
  { id: 'daily-7', title: 'Daily habit', how: 'Play the daily hand 7 days in a row.' },
  { id: 'daily-best-10', title: 'Good thrower', how: 'Find the best throw in 10 daily hands.' },
  { id: 'family', title: 'Head of the table', how: 'Beat every member of the family.' },
  { id: 'beat-muggins', title: 'Caught red-handed', how: 'Beat the one who waits behind the family.', secret: true },
  { id: 'beat-skunks', title: 'Fresh air', how: 'Beat Cam and Bert at their own counter.', hidden: true },
  { id: 'christmas', title: 'Christmas cribbage', how: 'Finish a game between 1 December and 5 January.' },
  { id: 'beat-santa', title: 'On the nice list', how: 'Beat Father Christmas. He visits in December.' },
  { id: 'twelve-days', title: 'Twelve days', how: 'Do all twelve days of cribbage in one Christmas.' },
]

/** The badges a player can see: every one except the hidden ones they do not have. */
export const shownBadges = (badges: Record<string, number>) => BADGES.filter(b => !b.hidden || badges[b.id] !== undefined)

export interface BadgeFacts {
  /** Badge id, to when it was earned. */
  earned: Record<string, number>
  /** For badges that count up: how far along, and the number needed. */
  progress: Record<string, [number, number]>
}

const COMEBACK = 30

/** Everything earned by these games, daily hands and family progress. A daily play-out is not a game. */
export function evaluateBadges(records: GameRecord[], daily: Record<string, DailyResult>, family: FamilyProgress, now: number = Date.now(), twelve: Record<string, number> = {}, skunksBeaten: number | null = null): BadgeFacts {
  const earned: Record<string, number> = {}
  const earn = (id: string, at: number) => { if (earned[id] === undefined) earned[id] = at }
  const list = records.filter(r => r.mode !== 'daily').sort((a, b) => a.endedAt - b.endedAt || a.startedAt - b.startedAt)

  if (skunksBeaten !== null) earn('beat-skunks', skunksBeaten)

  let wins = 0, games = 0, streak = 0, bestStreak = 0, mugs = 0
  for (const r of list) {
    const me = r.mySeat, at = r.endedAt
    const won = iWon(r)
    games++
    if (games >= 100) earn('games-100', at)
    streak = won ? streak + 1 : 0
    bestStreak = Math.max(bestStreak, streak)
    if (r.skunks[me] > 0) earn('skunked', at)
    if (seasonOf(new Date(at)) === 'christmas') earn('christmas', at)

    let missed = 0, behind = 0
    const others = otherSeats(r)
    for (const d of r.history) {
      const mine = d.hands[me]
      if (mine) {
        missed += mine.available - mine.taken
        if (mine.available >= 20) earn('hand-20', at)
        if (mine.available >= 24) earn('hand-24', at)
        if (mine.available === 28) earn('hand-28', at)
        if (mine.available === 29) earn('hand-29', at)
        if (mine.available === 0) earn('nineteen', at)
      }
      if (d.dealer === me && d.crib) {
        missed += d.crib.available - d.crib.taken
        if (d.crib.available >= 12) earn('crib-12', at)
      }
      missed += d.pegMissed[me] ?? 0
      mugs += d.muggins[me] ?? 0
      if (mugs >= 10) earn('muggins', at)
      if (d.scoresAfter.length === r.seats.length) behind = Math.max(behind, Math.max(...others.map(i => d.scoresAfter[i])) - d.scoresAfter[me])
    }

    if (!won) continue
    wins++
    earn('first-win', at)
    if (wins >= 10) earn('wins-10', at)
    if (wins >= 50) earn('wins-50', at)
    if (streak >= 3) earn('streak-3', at)
    if (streak >= 10) earn('streak-10', at)
    const worst = Math.max(...r.skunks)
    if (worst >= 1) earn('skunk', at)
    if (worst === 2) earn('double-skunk', at)
    if (r.seats.length === 3 && !r.seats.some(s => s.mate)) earn('three', at)
    if (bestOther(r) >= r.config.target - 3) earn('whisker', at)
    if (behind >= COMEBACK) earn('comeback', at)
    if (missed === 0 && r.history.length >= 5 && r.history.every(d => d.hands[me] !== null)) earn('sharp-eyes', at)
  }

  const days = dailySummary(daily, '2000-01-01')
  if (days.bestStreak >= 7) earn('daily-7', now)
  if (days.bestThrows >= 10) earn('daily-best-10', now)

  const beaten = LADDER.filter(id => family.beaten[id] !== undefined)
  if (beaten.length === LADDER.length) earn('family', Math.max(...beaten.map(id => family.beaten[id])))
  if (family.boss !== null) earn('beat-muggins', family.boss)
  if (family.beaten[GUEST_ID] !== undefined) earn('beat-santa', family.beaten[GUEST_ID])
  // All twelve days of one Christmas.
  const years = new Set(Object.keys(twelve).map(k => k.split('-')[0]))
  for (const y of years) {
    const times = Array.from({ length: 12 }, (_, i) => twelve[`${y}-${i + 1}`])
    if (times.every(t => t !== undefined)) earn('twelve-days', Math.max(...times))
  }

  return {
    earned,
    progress: {
      'wins-10': [wins, 10], 'wins-50': [wins, 50], 'games-100': [games, 100],
      'streak-3': [bestStreak, 3], 'streak-10': [bestStreak, 10], muggins: [mugs, 10],
      'daily-7': [days.bestStreak, 7], 'daily-best-10': [days.bestThrows, 10],
      family: [beaten.length, LADDER.length],
    },
  }
}

/** The saved badges plus anything newly earned. Returns the same object when nothing is new. */
export function withBadges(d: AppData, now: number = Date.now()): AppData {
  const { earned } = evaluateBadges(d.records, d.daily, d.family, now, d.twelve, d.skunks.beaten)
  const fresh = Object.keys(earned).filter(id => d.badges[id] === undefined)
  if (!fresh.length) return d
  const badges = { ...d.badges }
  for (const id of fresh) badges[id] = earned[id]
  return { ...d, badges }
}

// ---- What badges unlock

export interface Unlock<T extends string> { id: T; label: string; needs?: string }

export const CARD_BACK_CHOICES: Unlock<Settings['cardBack']>[] = [
  { id: 'green', label: 'Green' },
  { id: 'red', label: 'Red' },
  { id: 'blue', label: 'Blue' },
  { id: 'beans', label: 'Beans', needs: 'first-win' },
  { id: 'skunk', label: 'Skunk', needs: 'skunk' },
  { id: 'gold', label: 'Gold', needs: 'wins-10' },
  { id: 'mask', label: 'Mask', needs: 'beat-muggins' },
  { id: 'wrap', label: 'Wrapping', needs: 'christmas' },
]

export const PEG_CHOICES: Unlock<Settings['peg']>[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'bean', label: 'Bean', needs: 'first-win' },
  { id: 'heart', label: 'Heart', needs: 'streak-3' },
  { id: 'star', label: 'Star', needs: 'hand-20' },
  { id: 'crown', label: 'Crown', needs: 'family' },
  { id: 'cane', label: 'Candy cane', needs: 'christmas' },
  { id: 'pudding', label: 'Pudding', needs: 'christmas' },
  { id: 'tree', label: 'Tree', needs: 'twelve-days' },
]

export const SHUFFLE_CHOICES: Unlock<Settings['shuffleStyle']>[] = [
  { id: 'riffle', label: 'Riffle' },
  { id: 'overhand', label: 'Overhand', needs: 'first-win' },
  { id: 'wash', label: 'Wash', needs: 'skunked' },
  { id: 'bridge', label: 'Bridge', needs: 'wins-10' },
]

export const CUT_CHOICES: Unlock<Settings['cutStyle']>[] = [
  { id: 'straight', label: 'Straight' },
  { id: 'three', label: 'Three piles', needs: 'three' },
  { id: 'running', label: 'Running', needs: 'daily-7' },
  { id: 'swing', label: 'Swing', needs: 'family' },
]

export const isUnlocked = (u: { needs?: string }, badges: Record<string, number>) => !u.needs || badges[u.needs] !== undefined
export const badgeTitle = (id: string) => BADGES.find(b => b.id === id)?.title ?? id

/** What earning this badge opens up, in words, or null. */
export function unlockedBy(id: string): string | null {
  const got = [
    ...CARD_BACK_CHOICES.filter(u => u.needs === id).map(u => `the ${u.label.toLowerCase()} card back`),
    ...PEG_CHOICES.filter(u => u.needs === id).map(u => `the ${u.label.toLowerCase()} peg`),
    ...SHUFFLE_CHOICES.filter(u => u.needs === id).map(u => `the ${u.label.toLowerCase()} shuffle`),
    ...CUT_CHOICES.filter(u => u.needs === id).map(u => `the ${u.label.toLowerCase()} cut`),
  ]
  if (id === 'beat-santa') got.push('a Santa hat for your picture')
  if (id === 'beat-skunks') got.push('a boater for your picture')
  if (got.length < 3) return got.length ? got.join(' and ') : null
  return `${got.slice(0, -1).join(', ')} and ${got[got.length - 1]}`
}
