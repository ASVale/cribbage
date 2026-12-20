/**
 * Shared contract for the whole app. Change with care: engine, ai, net, store and ui all import it.
 */

/** 0..51. rank = card % 13 (0 = ace .. 12 = king), suit = floor(card / 13) (0 spade, 1 heart, 2 club, 3 diamond). */
export type Card = number

export type ScoringMode = 'warn' | 'lost' | 'muggins'
export type BotLevel = 'easy' | 'medium' | 'hard'

export type Players = 2 | 3 | 4 | 5 | 6

export interface GameConfig {
  /** Seats at the table: hands dealt. See sides.ts for the deal at each size. */
  players: Players
  target: 121 | 61
  scoring: ScoringMode
  /** Four or six seats only: partners sit opposite and share one score. Ignored at any other size. */
  pairs?: boolean
}

/** avatar: 'preset:<id>' or a small image data URL. */
export interface PlayerProfile {
  id: string
  name: string
  avatar: string
}

/** A way of shuffling the deck on screen. For show only: it has no say in the cards. */
export type ShuffleStyle = 'riffle' | 'overhand' | 'wash' | 'bridge'

export interface SeatInfo extends PlayerProfile {
  kind: 'human' | 'bot'
  botLevel?: BotLevel
  /** A person's own shuffle, drawn on every phone when they deal. Missing for a phone that has not said. */
  shuffle?: ShuffleStyle
  /** Came to the table smelling of skunk. For show only, and only for a person. */
  smelly?: true
  /** How many steps easier than usual a computer player is. Only Cam and Bert have any. */
  ease?: number
  /**
   * A second person who shares this seat: one hand and one score between the two, and either may play it.
   * This is how five people play in pairs: three seats, two of them shared. The engine never looks at it.
   */
  mate?: Mate
}

export type Mate = Omit<SeatInfo, 'mate'>

export type ComboKind =
  | 'fifteen' | 'pair' | 'run' | 'flush' | 'nobs'
  | 'heels' | 'thirtyone' | 'go' | 'last'

/** One indivisible scoring item. Three of a kind is three 'pair' combos. */
export interface Combo {
  kind: ComboKind
  cards: Card[]
  points: number
}

/**
 * cutForDeal  every seat taps the spread deck; lowest card deals, ties among the lowest recut
 * discard     every seat throws to the crib, in any order: 2 cards with 2 players, else 1, and with 5 or 6
 *             players the seats dealt only four cards throw none (see sides.ts)
 * cutStarter  the seat to the dealer's left cuts the starter
 * heels       only when the starter is a jack: the dealer taps it for 2
 * play        pegging; `turn` plays a card, says it can't go, or takes 1 for the go or last card.
 *             Pegging points score themselves as each card is played.
 * pegClaim    only in games saved before pegging scored itself; the engine moves them on (see upgradeState)
 * count       `claim.seat` taps combinations in their hand, or the dealer in the crib
 * muggins     opponents tap combinations that were missed in the count
 * reveal      everyone sees the total and anything missed; every seat acknowledges
 * gameOver
 */
export type Phase =
  | 'cutForDeal' | 'discard' | 'cutStarter' | 'heels' | 'play' | 'pegClaim'
  | 'count' | 'muggins' | 'reveal' | 'gameOver'

export type Action =
  | { type: 'cutForDeal'; index: number }      // 0..51 position in the spread deck
  | { type: 'discard'; cards: Card[] }
  | { type: 'cutStarter'; index: number }      // position in the remaining deck, clamped
  | { type: 'play'; card: Card }
  | { type: 'claim'; cards: Card[] }           // a tapped selection; scores if it is a combination
  | { type: 'finish' }                         // done claiming (count, muggins)
  | { type: 'go' }                             // pegging: can't go, no card fits under 31
  | { type: 'last' }                           // pegging: done, 1 for the go or the last card
  | { type: 'ack' }                            // seen the reveal

export interface PlayedCard {
  card: Card
  seat: number
  /** Pegging restarts from 0 after 31 or go; each restart is a new series: 0, 1, 2... */
  series: number
}

export interface ClaimState {
  seat: number
  /** 'peg' only in games saved before pegging scored itself. */
  item: 'peg' | 'hand' | 'crib'
  /** Claimed so far by the owner. Pegged together when they finish. */
  claimed: Combo[]
  /** True after a first 'finish' with points left in 'warn' mode. A second 'finish' ends the claim. */
  warned: boolean
  /** Muggins phase: combos taken by each opponent, by seat. */
  taken: Combo[][]
  /** Muggins phase: seats still looking. Reveal phase: seats that have not acknowledged. */
  pending: number[]
  /** Everything available. Hidden (null) in views until the reveal phase. */
  available: Combo[] | null
}

/** What happened, newest last. Views carry these so the UI can animate and announce. `n` always increases. */
export type GameEvent = { n: number } & (
  | { type: 'cutForDeal'; seat: number; card: Card }
  | { type: 'dealerChosen'; seat: number }
  | { type: 'recut'; seats: number[] }
  | { type: 'deal'; dealer: number }
  | { type: 'discarded'; seat: number; count: number }
  | { type: 'starter'; card: Card }
  | { type: 'played'; seat: number; card: Card; count: number }
  | { type: 'go'; seat: number }
  | { type: 'claimed'; seat: number; combos: Combo[] }
  | { type: 'points'; seat: number; points: number; from: number; to: number; reason: 'heels' | 'peg' | 'hand' | 'crib' | 'muggins' }
  | { type: 'badClaim'; seat: number; reason: ClaimError }
  | { type: 'gameOver'; winner: number }
)

/** 'longer': right idea but the run or flush includes more cards. */
export type ClaimError = 'none' | 'already' | 'longer'

/** Full record of one deal, for statistics and the post-game review. Arrays are indexed by seat. */
export interface DealRecord {
  dealer: number
  dealt: Card[][]
  thrown: Card[][]
  /** Crib card dealt from the deck in 3-player games. */
  cribExtra: Card | null
  starter: Card | null
  /** Points pegged during play, go and last card included, heels excluded. */
  pegged: number[]
  /** Pegging points left unclaimed. Always 0 since pegging scores itself; older records may have more. */
  pegMissed: number[]
  heels: boolean
  /** Points available and taken by the owner; null if the hand was never counted. */
  hands: ({ available: number; taken: number } | null)[]
  crib: { available: number; taken: number } | null
  /** Points gained from opponents' misses. */
  muggins: number[]
  /** Points each seat lost to opponents' muggins. Missing in deals recorded before it was added. */
  mugginsFrom?: number[]
  scoresAfter: number[]
}

export interface GameState {
  v: 1
  id: string
  startedAt: number
  config: GameConfig
  seats: SeatInfo[]
  /** Increases with every accepted action. */
  rev: number
  /** State of the seeded random generator. */
  rng: number
  phase: Phase
  dealer: number
  dealNo: number
  deck: Card[]
  /** Cut-for-deal card per seat; null = not cut yet. */
  cuts: (Card | null)[]
  /** Seats that still have to cut (all at first; only the tied seats on a recut). */
  cutPending: number[]
  /** The four-card hands (dealt cards until the discard). Stays complete during pegging. */
  hands: Card[][]
  discarded: boolean[]
  crib: Card[]
  starter: Card | null
  /** All cards played this deal, in order. */
  played: PlayedCard[]
  series: number
  count: number
  turn: number
  /** Seats that said go (can't go) in the current pegging series. Missing in games saved before it existed. */
  gone: boolean[]
  claim: ClaimState | null
  /** By seat. Partners share a score, so both their entries always hold the same number. */
  scores: number[]
  /** Rear peg: the score before the most recent points. */
  prevScores: number[]
  /** The seat that pegged out. In pairs their partner has won too: see sameSide. */
  winner: number | null
  events: GameEvent[]
  history: DealRecord[]
}

/** What one seat may see. Produced by viewFor(); the only form in which a game leaves the host. */
export interface GameView {
  seat: number
  id: string
  startedAt: number
  config: GameConfig
  seats: SeatInfo[]
  rev: number
  phase: Phase
  dealer: number
  dealNo: number
  cuts: (Card | null)[]
  cutPending: number[]
  /** Own unplayed cards during discard and play. */
  hand: Card[]
  /** Four-card hands shown face up: the seats already counted or being counted, else null. */
  shownHands: (Card[] | null)[]
  /** Unplayed card count per seat. */
  handCounts: number[]
  discarded: boolean[]
  cribCount: number
  /** Null until the crib is counted. */
  crib: Card[] | null
  starter: Card | null
  deckCount: number
  played: PlayedCard[]
  series: number
  count: number
  turn: number
  /** Own cards that may legally be played now. */
  playable: Card[]
  /**
   * What this seat must do now in pegging, or null when it is not their turn to peg.
   * 'play' a card; 'go' none fits, only Can't go; 'last' they played last and nobody can go on, only Done for 1.
   */
  pegAction: PegAction | null
  claim: ClaimState | null
  /** Seats the game is waiting for. */
  waitingFor: number[]
  scores: number[]
  prevScores: number[]
  winner: number | null
  /** The most recent 40 events. */
  events: GameEvent[]
  /** Only in gameOver. */
  history: DealRecord[] | null
}

export type PegAction = 'play' | 'go' | 'last'

export type ReduceResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string }

export type GameMode = 'online' | 'local' | 'bot' | 'daily'

/** Stored on each device when a game ends. */
export interface GameRecord {
  id: string
  mode: GameMode
  startedAt: number
  endedAt: number
  config: GameConfig
  seats: SeatInfo[]
  /** This device owner's seat. */
  mySeat: number
  scores: number[]
  winner: number
  /** Per seat: 0 none, 1 skunked, 2 double skunked. Always 0 for the winner and the winner's partner. */
  skunks: (0 | 1 | 2)[]
  history: DealRecord[]
}
