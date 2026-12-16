import type { Action, GameConfig, GameMode, GameRecord, GameView, PlayerProfile, SeatInfo } from '../engine/types'

/** 2: 'hello' carries a seat token; a hello without one only asks who the host is. */
export const PROTOCOL = 2

export type Emote = 'nice' | 'ouch' | 'lucky' | 'thinking' | 'hurry' | 'gg' | 'hello' | 'laugh'

export interface LobbyState {
  code: string
  config: GameConfig
  /** Length = config.players. Index 0 is the host. null = open seat. */
  seats: (SeatInfo | null)[]
  /** Per seat: the player has pressed Ready. Host and bots are always ready. */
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
  | 'taken'           // that player is already seated from another phone (wrong or missing seat token)

export interface SessionSnapshot {
  mode: GameMode
  isHost: boolean
  /** Room code, for host and guest in every status. null for local games. */
  code: string | null
  status: SessionStatus
  error: SessionError | null
  lobby: LobbyState | null
  /** Seats played on this device: one online or against bots, several in pass-and-play. */
  mySeats: number[]
  /** View per seat in mySeats. */
  views: Record<number, GameView>
  /** Per seat. Bots and local seats are always 'ok'. */
  links: ('ok' | 'lost')[]
  /** Latest reaction per seat. `n` increases with each one. */
  emotes: ({ emote: Emote; n: number } | null)[]
  /** Per seat: wants a rematch. Only meaningful when finished. */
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
  /** Host, lobby only. */
  setConfig(config: GameConfig): void
  addBot(seat: number, level: 'easy' | 'medium' | 'hard'): void
  removeSeat(seat: number): void
  start(): void
  /** Host, while a guest is lost: let a bot play that seat until the guest is back. */
  substituteBot(seat: number): void
  leave(): void
}

/** Implemented over Trystero for real use and in memory for tests. */
export interface Transport {
  readonly selfId: string
  send(message: WireMessage, peerId?: string): void
  onMessage(handler: (message: WireMessage, peerId: string) => void): void
  onPeerJoin(handler: (peerId: string) => void): void
  onPeerLeave(handler: (peerId: string) => void): void
  /** Signalling worked but a direct connection could not be made. */
  onBlocked(handler: () => void): void
  close(): void
}

export type WireMessage =
  // guest to host
  /**
   * Without token: asks whether this peer is the host (the host answers 'pong'). Sent to every peer.
   * With token: takes or retakes a seat. Sent only to the peer that answered. The token is a random secret per room code,
   * kept on the guest's device; the host binds it to the player id on first join.
   */
  | { t: 'hello'; protocol: number; profile: PlayerProfile; daily?: DailyPicks; token?: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'act'; action: Action; rev: number }
  | { t: 'rematch' }
  | { t: 'bye' }
  // host to guests
  | { t: 'lobby'; lobby: LobbyState; yourSeat: number; daily?: DailyPicks }
  | { t: 'view'; view: GameView; links: ('ok' | 'lost')[]; rematch: boolean[] }
  | { t: 'refuse'; error: SessionError }
  | { t: 'nack'; error: string; rev: number }
  | { t: 'end'; record: GameRecord }
  // both ways
  | { t: 'emote'; seat: number; emote: Emote }
  | { t: 'ping' } | { t: 'pong' }
  // invite room
  | { t: 'invite'; from: PlayerProfile; code: string; players: 2 | 3; target: 121 | 61 }
  | { t: 'inviteReply'; accepted: boolean }

/** A player's recent daily-hand choices, swapped with friends on connecting: date 'YYYY-MM-DD' -> thrown cards. */
export type DailyPicks = Record<string, [number, number]>
