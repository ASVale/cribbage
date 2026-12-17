import type { GameConfig, GameRecord, PlayerProfile } from '../engine/types'

export interface Settings {
  sound: boolean
  haptics: boolean
  /** Multiplies animation length. 'fast' = 0.5. */
  speed: 'normal' | 'fast'
  fourColour: boolean
  board: 'walnut' | 'maple' | 'cherry' | 'slate' | 'ocean' | 'beans'
  cardBack: 'green' | 'red' | 'blue'
  /** Optional relay for networks that block direct connections. */
  turn: { url: string; username: string; credential: string } | null
  lastConfig: GameConfig
}

export interface Friend extends PlayerProfile {
  addedAt: number
  /** Their daily-hand picks, by date. */
  daily: Record<string, [number, number]>
}

export interface DailyResult {
  date: string
  thrown: [number, number]
  /** 1 = best of the 15 throws. */
  rank: number
  /** Expected points given up against the best throw. */
  loss: number
  /** Result of playing the position out against the computer, if done. */
  playedOut: 'won' | 'lost' | null
  /** Local date ('YYYY-MM-DD') the throw was made. Only a day played on its own date counts for the streak. */
  playedOn?: string
}

export interface AppData {
  v: 1
  profile: PlayerProfile | null
  settings: Settings
  friends: Friend[]
  records: GameRecord[]
  daily: Record<string, DailyResult>
  /** The profile was made after a Google sign in on this phone. Local only: never sent to other players. */
  google?: true
}

export interface StatsFilter {
  mode: 'all' | 'friends' | 'bots'
  players: 'all' | 2 | 3
  days: 'all' | 7 | 30 | 90
  /** Only games that include this player. */
  opponentId?: string
}

export interface Stats {
  games: number
  wins: number
  losses: number
  winRate: number | null
  /** Positive = current winning streak, negative = losing streak. */
  streak: number
  bestStreak: number
  skunksGiven: number
  doubleSkunksGiven: number
  skunksTaken: number
  doubleSkunksTaken: number
  /** My score minus the best opponent's, averaged. */
  avgMargin: number | null
  biggestWin: number | null
  avgHand: number | null
  avgHandDealer: number | null
  avgHandPone: number | null
  avgCrib: number | null
  /** Average points pegged per deal. */
  avgPeg: number | null
  avgPegDealer: number | null
  avgPegPone: number | null
  bestHand: number | null
  bestCrib: number | null
  hands20Plus: number
  heels: number
  deals: number
  /** Points available when counting that were not taken, and the share that was taken (0..1). */
  pointsMissed: number
  countAccuracy: number | null
  mugginsWon: number
  mugginsLost: number
  /** Share of throws that were the best available, and average expected points given up. */
  discardBest: number | null
  discardLoss: number | null
  /** handHistogram[p] = hands worth p points (available, not taken). Length 30. */
  handHistogram: number[]
  /** Running win rate after each game, oldest first. */
  trend: { at: number; winRate: number; won: boolean }[]
}
