import type { GameConfig, GameRecord, PlayerProfile } from '../engine/types'

export interface Settings {
  sound: boolean
  haptics: boolean
  /** Multiplies animation length. 'fast' = 0.5. */
  speed: 'normal' | 'fast'
  fourColour: boolean
  /** Jacks, queens and kings drawn as the family. */
  familyDeck: boolean
  /** Shuffle the deck by shaking the phone (or tapping it) before a cut for deal and before each deal of your own. */
  shuffle: boolean
  /** How the deck is shuffled and cut on screen. For show only: neither has any say in the cards. */
  shuffleStyle: 'riffle' | 'overhand' | 'wash' | 'bridge'
  cutStyle: 'straight' | 'three' | 'running' | 'swing'
  board: 'walnut' | 'maple' | 'cherry' | 'slate' | 'ocean' | 'beans' | 'jumper'
  cardBack: 'green' | 'red' | 'blue' | 'beans' | 'skunk' | 'gold' | 'mask' | 'wrap'
  /** Shape of this phone owner's own pegs. */
  peg: 'classic' | 'bean' | 'heart' | 'star' | 'crown' | 'cane' | 'pudding' | 'tree'
  /** The Christmas look: on by itself from 1 December to 5 January unless this is turned off. */
  festive: boolean
  /** Wear the Santa hat all year. Won by beating Father Christmas. Shown on this phone only. */
  hat: boolean
  /** Wear the boater won from Cam and Bert. Like the Santa hat: shown on this phone, and only one of the two at a time. */
  boater: boolean
  /** What this phone calls the crib. Display only: nothing is sent and no rule changes. */
  cribName: 'crib' | 'box'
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

/** Play the family: who has been beaten. Kept for good, also when the games themselves are deleted. */
export interface FamilyProgress {
  /** Family member id, to when they were first beaten. */
  beaten: Record<string, number>
  /** When the last, hidden opponent was first beaten. Null until then. From then on their picture can be picked. */
  boss: number | null
}

/** Cam and Bert, who turn up after a double skunk. See store/skunks.ts. */
export interface SkunkProgress {
  /** Locked in their shop since this game, having scored `score`. `tries`: games lost to them since, the last of them by a skunk if `skunked`. `wear`: may leave smelling. */
  stunk: { at: number; score: number; tries: number; wear: boolean; skunked?: true } | null
  /** How many times it has happened. */
  visits: number
  /** When they were first beaten. From then on they can be played, and played as. */
  beaten: number | null
  /** Games left to smell for after wearing it home. */
  smelly: number
  /** A scene in the shop that has not been watched yet. */
  scene: 'first' | 'again' | 'lose' | 'win' | 'winAgain' | null
}

export interface AppData {
  v: 1
  profile: PlayerProfile | null
  settings: Settings
  friends: Friend[]
  records: GameRecord[]
  daily: Record<string, DailyResult>
  family: FamilyProgress
  skunks: SkunkProgress
  /** Badge id, to when it was earned. A badge once earned is never taken away. */
  badges: Record<string, number>
  /** Twelve days of cribbage: '<year of that December>-<day 1 to 12>', to when that day's challenge was done. */
  twelve: Record<string, number>
  /** The profile was made after a Google sign in on this phone. Local only: never sent to other players. */
  google?: true
}

export interface StatsFilter {
  mode: 'all' | 'friends' | 'bots'
  /** By number of people at the table (partners count): 4 means four or more. */
  players: 'all' | 2 | 3 | 4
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
  /** My side's score minus the best other side's, averaged. */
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
