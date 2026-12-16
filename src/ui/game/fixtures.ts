/** Development only: game positions for the gallery page, made by playing real games with bots. */
import { chooseAction } from '../../ai/bot'
import { createGame, reduce, viewFor, waitingFor } from '../../engine/game'
import type { GameConfig, GameState, ScoringMode, SeatInfo } from '../../engine/types'
import type { GameSession, SessionSnapshot } from '../../net/types'

export const SEATS: SeatInfo[] = [
  { id: 'a', name: 'Sam', avatar: 'preset:fox', kind: 'human' },
  { id: 's', name: 'Sam', avatar: 'preset:owl', kind: 'human' },
  { id: 'j', name: 'Jo', avatar: 'preset:bear', kind: 'bot', botLevel: 'medium' },
]

function rng(seed: number) {
  let x = seed >>> 0 || 1
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296 }
}

/** Play bots for every seat until `stop` says so (checked after each action). */
export function playUntil(state: GameState, stop: (s: GameState) => boolean, seed = 1, max = 4000): GameState {
  const random = rng(seed)
  let s = state
  for (let i = 0; i < max && !stop(s) && s.phase !== 'gameOver'; i++) {
    const seat = waitingFor(s)[0]
    if (seat === undefined) break
    const action = chooseAction(viewFor(s, seat), i % 7 === 0 ? 'easy' : 'medium', random)
    if (!action) break
    const r = reduce(s, seat, action)
    if (!r.ok) break
    s = r.state
  }
  return s
}

export function newGame(players: 2 | 3, scoring: ScoringMode = 'lost', seed = 7, target: 121 | 61 = 121): GameState {
  const config: GameConfig = { players, target, scoring }
  const seats = SEATS.slice(0, players).map((x, i) => (i === 1 && players === 2 ? { ...x, kind: 'bot' as const, botLevel: 'medium' as const } : x))
  return createGame(config, seats, seed, { id: `fx${seed}`, now: Date.now() })
}

/**
 * A session over a fixed position. Seats in `mySeats` are played by taps; the rest by bots after a short pause.
 * Lets the gallery open the real game screen at any point of a game.
 */
export function fixtureSession(start: GameState, mySeats: number[], o: { mode?: SessionSnapshot['mode']; pause?: number; links?: ('ok' | 'lost')[]; status?: SessionSnapshot['status']; isHost?: boolean } = {}): GameSession {
  let state = start
  const listeners = new Set<() => void>()
  const p = state.config.players
  let snap: SessionSnapshot
  let emotes: SessionSnapshot['emotes'] = Array.from({ length: p }, () => null)
  let timer: number | undefined
  const build = (): SessionSnapshot => ({
    mode: o.mode ?? 'bot', isHost: o.isHost ?? true, status: o.status ?? (state.phase === 'gameOver' ? 'finished' : 'playing'), error: null, lobby: null,
    mySeats, views: Object.fromEntries(mySeats.map(x => [x, viewFor(state, x)])),
    links: o.links ?? Array.from({ length: p }, () => 'ok' as const), emotes, rematch: Array.from({ length: p }, () => false), record: null, code: null, notice: null,
  })
  snap = build()
  const publish = () => { snap = build(); listeners.forEach(f => f()); bots() }
  const random = rng(99)
  function bots() {
    clearTimeout(timer)
    const seat = waitingFor(state).find(x => !mySeats.includes(x))
    if (seat === undefined || o.pause === undefined) return
    timer = window.setTimeout(() => {
      const a = chooseAction(viewFor(state, seat), 'medium', random)
      if (!a) return
      const r = reduce(state, seat, a)
      if (r.ok) { state = r.state; publish() }
    }, o.pause)
  }
  bots()
  return {
    getSnapshot: () => snap,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    act(seat, action) {
      if (!mySeats.includes(seat)) return 'Not your seat'
      const r = reduce(state, seat, action)
      if (!r.ok) return r.error
      state = r.state
      publish()
      return null
    },
    emote(seat, e) { emotes = emotes.map((x, i) => (i === seat ? { emote: e, n: (x?.n ?? 0) + 1 } : x)); publish() },
    setReady() {},
    requestRematch() { state = newGame(p as 2 | 3, state.config.scoring, Math.floor(Math.random() * 1e6)); publish() },
    setConfig() {}, addBot() {}, removeSeat() {}, start() {}, substituteBot() {},
    leave() { clearTimeout(timer) },
  }
}

type Fixture = () => { state: GameState; mySeats: number[]; opts?: Parameters<typeof fixtureSession>[2] }

const at = (players: 2 | 3, scoring: ScoringMode, stop: (s: GameState) => boolean, seed = 7, mySeats = [0], target: 121 | 61 = 121) =>
  () => ({ state: playUntil(newGame(players, scoring, seed, target), stop, seed), mySeats })

export const FIXTURES: Record<string, Fixture> = {
  cut2: () => ({ state: newGame(2), mySeats: [0] }),
  cut3: at(3, 'lost', s => s.cuts[1] !== null && s.phase === 'cutForDeal'),
  discard2: at(2, 'lost', s => s.phase === 'discard' && s.dealNo >= 2 && s.scores[0] > 20),
  discard3: at(3, 'lost', s => s.phase === 'discard' && s.dealNo >= 2),
  cutStarter2: at(2, 'lost', s => s.phase === 'cutStarter' && s.dealer === 1),
  play2: at(2, 'lost', s => s.phase === 'play' && s.turn === 0 && s.played.length >= 3 && s.scores[0] > 30),
  play3: at(3, 'lost', s => s.phase === 'play' && s.turn === 0 && s.played.length >= 4),
  pegClaim2: at(2, 'lost', s => s.phase === 'pegClaim' && s.claim?.seat === 0 && s.played.length >= 2, 11),
  mug2: at(2, 'muggins', s => s.phase === 'play' && s.turn === 0 && s.played.length >= 3, 5),
  count2: at(2, 'lost', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.claimed.length >= 2, 9),
  count3: at(3, 'warn', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.claimed.length >= 1, 4),
  warn2: at(2, 'warn', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.warned, 9),
  muggins2: at(2, 'muggins', s => s.phase === 'muggins' && !!s.claim?.pending.includes(0), 3),
  reveal2: at(2, 'lost', s => s.phase === 'reveal' && s.claim!.available!.length > s.claim!.claimed.length, 13),
  over2: at(2, 'lost', s => s.phase === 'gameOver', 21),
  over3: at(3, 'muggins', s => s.phase === 'gameOver', 22),
  short2: at(2, 'lost', s => s.phase === 'play' && s.scores[0] > 25, 8, [0], 61),
  pass2: () => {
    const state = playUntil(newGame(2, 'lost', 31), s => s.phase === 'discard' && s.dealNo >= 2, 31)
    state.seats = state.seats.map(x => ({ ...x, kind: 'human' as const, botLevel: undefined }))
    return { state, mySeats: [0, 1] }
  },
  lost3: () => ({ state: playUntil(newGame(3, 'lost', 17), s => s.phase === 'play' && s.turn === 0 && s.played.length >= 2, 17), mySeats: [0], opts: { mode: 'online', links: ['ok', 'lost', 'ok'], isHost: true } }),
}
