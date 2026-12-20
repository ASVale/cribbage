import type { Action, GameConfig, GameMode, GameRecord, GameView, PlayerProfile, Players, SeatInfo, ShuffleStyle } from '../engine/types'

/**
 * 3: seats and hosts are tied to verified device identities. 4: pegging scores itself, with go and last actions.
 * 5: rooms of up to six, pairs, and two people sharing a seat (`SeatInfo.mate`). An older phone cannot read these, so
 * each side refuses the other with 'version'.
 */
export const PROTOCOL = 5

export type Emote = 'nice' | 'ouch' | 'lucky' | 'thinking' | 'hurry' | 'gg' | 'hello' | 'laugh'

/**
 * The people in the room, by place. Places are not game seats: before the game a room has up to six places, and pairs
 * are made in place order among the taken ones (1st with 2nd, 3rd with 4th, 5th with 6th). Once the game starts the
 * places hold the people in table order with none open (`seatTable` in engine/table.ts), and the person in place i
 * plays game seat i % the game's `config.players`: the same seat for everyone except five in pairs, where places 3
 * and 4 share seats 0 and 1.
 */
export interface LobbyState {
  code: string
  /** `players` is the number of places (people, once started). `pairs` is the host's choice, used with four to six. */
  config: GameConfig
  /** Length = config.players. Index 0 is the host. null = open place. Never carry a `mate`. */
  seats: (SeatInfo | null)[]
  /** Per place: the player has pressed Ready. Host and bots are always ready. */
  ready: boolean[]
}

export type SessionStatus =
  | 'connecting'    // opening the room, or a guest looking for the host
  | 'lobby'
  | 'playing'
  | 'reconnecting'  // guest lost the host; retrying
  | 'finished'
  | 'failed'        // `error` says why

export type SessionError =
  | 'no-host'         // nobody answered on that room code
  | 'blocked'         // found each other, but the direct connection could not be made
  | 'full' | 'started' | 'version' | 'kicked' | 'host-left' | 'offline'
  | 'taken'           // that player is already seated from another phone
  | 'other-tab'       // this game is already open in another tab or window on this phone

export interface SessionSnapshot {
  mode: GameMode
  isHost: boolean
  /** Room code, for host and guest in every status. null for local games. */
  code: string | null
  status: SessionStatus
  error: SessionError | null
  lobby: LobbyState | null
  /**
   * Seats played on this device: one online or against bots, several in pass-and-play. In the room before a game it
   * is this phone's place. A phone shares its seat when `views[seat].seats[seat].mate` is set: the mate is the
   * partner on the other phone, and the phone's own person is always the seat's main entry.
   */
  mySeats: number[]
  /** View per seat in mySeats. */
  views: Record<number, GameView>
  /**
   * Per game seat in a game (per place in the room). A shared seat is 'ok' while either of its people is connected.
   * Bots and local seats are always 'ok'.
   */
  links: ('ok' | 'lost')[]
  /** Latest reaction per game seat (per place in the room); either person on a shared seat. `n` increases with each one. */
  emotes: ({ emote: Emote; n: number } | null)[]
  /** Per game seat: wants a rematch (either person on a shared seat). Only meaningful when finished. */
  rematch: boolean[]
  /** Set once when the game finishes. */
  record: GameRecord | null
  /** The host turned down this device's last action. `n` increases with each one. */
  notice: { text: 'rejected'; error: string; n: number } | null
}

/** The only thing the UI talks to during a game, whatever the mode. Snapshots are immutable (useSyncExternalStore). */
export interface GameSession {
  getSnapshot(): SessionSnapshot
  subscribe(listener: () => void): () => void
  /** seat must be in mySeats. Returns an error message if this device can already tell the action is not allowed. */
  act(seat: number, action: Action): string | null
  emote(seat: number, emote: Emote): void
  setReady(ready: boolean): void
  /** When everyone agrees a new game starts in the same session with the same seats. */
  requestRematch(): void
  /** Host, lobby only. `config.pairs` may be set at any size; it is used when four, five or six people start. */
  setConfig(config: GameConfig): void
  /** Host, lobby only: places, not game seats. */
  addBot(seat: number, level: 'easy' | 'medium' | 'hard'): void
  removeSeat(seat: number): void
  /**
   * Host, lobby only: swaps two places other than the host's (0), either of which may be open or a bot. Pairs are made
   * in place order, so this is how the host chooses partners. Guests keep their ready mark and are told their new place.
   */
  swapSeats(a: number, b: number): void
  /** Host: starts with the two to six people in the room, all ready. Their places are then in table order. */
  start(): void
  /** Host, while a guest is lost (both people, on a shared seat): let a bot play that game seat until one is back. */
  substituteBot(seat: number): void
  leave(): void
}

/**
 * Implemented over Trystero for real use and in memory for tests.
 * `userId` is the remote device's verified identity: a key pair kept on that device (IndexedDB), checked during the
 * connection handshake, so it cannot be copied by someone who only knows public data. The same across reloads and rooms.
 */
export interface Transport {
  readonly selfId: string
  send(message: WireMessage, peerId?: string): void
  onMessage(handler: (message: WireMessage, peerId: string, userId: string) => void): void
  onPeerJoin(handler: (peerId: string, userId: string) => void): void
  onPeerLeave(handler: (peerId: string) => void): void
  /** Signalling worked but a direct connection could not be made. */
  onBlocked(handler: () => void): void
  close(): void
}

export type WireMessage =
  // guest to host
  /** Sent to every peer that joins; only the host answers. Seats are bound to the sender's verified device identity. */
  /** `again`: this phone was in the room before and is coming back by itself, not being joined afresh by its owner. */
  /** `shuffle`: the shuffle this phone's owner chose, so the others watch that one when this player deals. */
  | { t: 'hello'; protocol: number; profile: PlayerProfile; daily?: DailyPicks; again?: boolean; shuffle?: ShuffleStyle; smelly?: true }
  /** The owner chose another shuffle after joining. An older host does not know this message and lets it pass. */
  | { t: 'style'; shuffle: ShuffleStyle; smelly?: true }
  | { t: 'ready'; ready: boolean }
  | { t: 'act'; action: Action; rev: number }
  | { t: 'rematch' }
  | { t: 'bye' }
  // host to guests
  /** `yourSeat` is the guest's place, which changes when the host swaps places and when the game starts. */
  | { t: 'lobby'; lobby: LobbyState; yourSeat: number; daily?: DailyPicks }
  /**
   * `acted`: the game rev at which the host last took an action for this seat (by either person on a shared seat), so
   * the guest knows its action is in or overtaken. `links` and `rematch` are per game seat. On a shared seat the view's
   * seat has this guest as its main player and the partner as `mate`.
   */
  | { t: 'view'; view: GameView; links: ('ok' | 'lost')[]; rematch: boolean[]; acted?: number }
  | { t: 'refuse'; error: SessionError }
  | { t: 'nack'; error: string; rev: number }
  | { t: 'end'; record: GameRecord }
  // both ways
  | { t: 'emote'; seat: number; emote: Emote }
  | { t: 'ping' } | { t: 'pong' }
  // invite room
  | { t: 'invite'; from: PlayerProfile; code: string; players: Players; target: 121 | 61 }
  | { t: 'inviteReply'; accepted: boolean }

/** A player's recent daily-hand choices, swapped with friends on connecting: date 'YYYY-MM-DD' -> thrown cards. */
export type DailyPicks = Record<string, [number, number]>
