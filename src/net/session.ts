import { chooseAction } from '../ai/bot'
import { createGame, createPosition, reduce, toRecord, viewFor, waitingFor } from '../engine/game'
import type { Action, BotLevel, Card, GameConfig, GameMode, GameRecord, GameState, GameView, PlayerProfile, SeatInfo } from '../engine/types'
import type { Settings } from '../store/types'
import { normalizeCode, randomCode, randomId, randomSeed } from './codes'
import { setInGame } from './invites'
import { trysteroConnect, type Connect } from './transport'
import {
  PROTOCOL, type DailyPicks, type Emote, type GameSession, type LobbyState, type SessionError, type SessionSnapshot,
  type Transport, type WireMessage,
} from './types'
import { cleanAction, cleanConfig, cleanDaily, cleanEmote, cleanProfile, isObj, MAX_GUEST_MESSAGE, sizeOf } from './validate'

export { codeFromUrl, joinUrl, normalizeCode } from './codes'

/** How long a bot waits before an action. Tests pass a short one. */
export type BotPause = (action: Action) => number

export interface NetDeps {
  profile: PlayerProfile
  turn: Settings['turn']
  dailyPicks: () => DailyPicks
  onPeer: (p: PlayerProfile, daily: DailyPicks) => void
  onRecord: (r: GameRecord) => void
  /** Defaults to Trystero. Tests pass memoryNet().connect. */
  connect?: Connect
  botPause?: BotPause
  /** Defaults to localStorage. */
  storage?: KV
}

const TICK_MS = 1_000
const PING_MS = 4_000
const LOST_MS = 12_000
const FIND_MS = 15_000
const BLOCKED_GRACE_MS = 4_000
const RESEND_MS = 3_000
const WAKE_CHECK_MS = 3_000
const PROBE_MS = 15_000
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000]
const CLOSE_DELAY_MS = 400
const EMOTE_GAP_MS = 700
const PEER_MSGS_PER_SEC = 40

const BOT_NAMES: Record<BotLevel, string> = { easy: 'Easy bot', medium: 'Medium bot', hard: 'Hard bot' }
const ERRORS: SessionError[] = ['no-host', 'blocked', 'full', 'started', 'version', 'kicked', 'host-left', 'offline', 'taken']
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/

/** Natural pace: quick for acknowledgements, a moment's thought for anything else. */
export const naturalPause: BotPause = a =>
  a.type === 'ack' ? 250 + Math.random() * 250 : a.type === 'finish' ? 450 + Math.random() * 350 : 600 + Math.random() * 600

const gameRoom = (code: string) => `game:${code}`
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

// ---------------------------------------------------------------------------------------------
// Storage: one saved unfinished game per device, and the ids of games already recorded.

const SAVE_KEY = 'cribbage.net.game'
const RECORDED_KEY = 'cribbage.net.recorded'
const TOKENS_KEY = 'cribbage.net.tokens'

/** Where a device keeps its saved game. localStorage in the app; each simulated phone gets its own in tests. */
export interface KV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function memoryKV(): KV {
  const m = new Map<string, string>()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }
}

const fallback = memoryKV()
const local = (): KV => {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch { /* blocked */ }
  return fallback
}
/** localStorage, or memory if it is missing or refuses (private mode, full). */
export const deviceKV: KV = {
  getItem: k => {
    try {
      return local().getItem(k)
    } catch {
      return fallback.getItem(k)
    }
  },
  setItem: (k, v) => {
    try {
      local().setItem(k, v)
    } catch {
      fallback.setItem(k, v)
    }
  },
  removeItem: k => {
    try {
      local().removeItem(k)
    } catch { /* nothing to remove */ }
    fallback.removeItem(k)
  },
}

type Saved =
  | {
    v: 1; kind: 'host'; at: number; code: string; profileId: string; lobby: LobbyState; state: GameState; subs: number[]
    lastActRev: number[]; endedAt: number | null; tokens?: Record<string, string>
  }
  | { v: 1; kind: 'guest'; at: number; code: string; players: string[]; scores: number[] }
  | { v: 1; kind: 'local'; at: number; mode: GameMode; state: GameState; mySeats: number[] }

function readSaved(kv: KV): Saved | null {
  try {
    const s = JSON.parse(kv.getItem(SAVE_KEY) ?? 'null')
    return isObj(s) && s.v === 1 && ['host', 'guest', 'local'].includes(s.kind as string) ? s as unknown as Saved : null
  } catch {
    return null
  }
}

const writeSaved = (kv: KV, s: Saved) => kv.setItem(SAVE_KEY, JSON.stringify(s))

export function savedGame(kv: KV = deviceKV): { kind: 'host' | 'guest' | 'local'; code?: string; players: string[]; scores: number[]; at: number } | null {
  const s = readSaved(kv)
  if (!s) return null
  if (s.kind === 'guest') return { kind: s.kind, code: s.code, players: s.players, scores: s.scores, at: s.at }
  if (s.state.phase === 'gameOver') return null
  return { kind: s.kind, code: s.kind === 'host' ? s.code : undefined, players: s.state.seats.map(x => x.name), scores: s.state.scores, at: s.at }
}

export const discardSaved = (kv: KV = deviceKV) => kv.removeItem(SAVE_KEY)

/** Clears the save only if it is still the given game's, so an old session cannot wipe a newer one. */
function discardIf(kv: KV, match: (s: Saved) => boolean) {
  const s = readSaved(kv)
  if (s && match(s)) discardSaved(kv)
}

/** onRecord fires once per game per device, even across reloads and rejoins. */
function claimRecord(kv: KV, id: string): boolean {
  let ids: unknown = []
  try {
    ids = JSON.parse(kv.getItem(RECORDED_KEY) ?? '[]')
  } catch { /* start over */ }
  const list = Array.isArray(ids) ? ids : []
  if (list.includes(id)) return false
  kv.setItem(RECORDED_KEY, JSON.stringify([...list, id].slice(-50)))
  return true
}

/**
 * This device's secret for a room code. Random, never derived from anything public, one per code so a host cannot reuse it
 * in another room. Sent only to the host.
 */
function seatToken(kv: KV, code: string): string {
  let all: Record<string, string> = {}
  try {
    const v = JSON.parse(kv.getItem(TOKENS_KEY) ?? '{}')
    if (isObj(v)) all = v as Record<string, string>
  } catch { /* start over */ }
  if (typeof all[code] === 'string' && TOKEN.test(all[code])) return all[code]
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')
  const kept = Object.entries(all).slice(-19)
  kv.setItem(TOKENS_KEY, JSON.stringify(Object.fromEntries([...kept, [code, token]])))
  return token
}

export function resumeSaved(deps: NetDeps): GameSession | null {
  const kv = deps.storage ?? deviceKV
  const s = readSaved(kv)
  if (!s) return null
  if (s.kind === 'guest') return joinSession(deps, s.code)
  if (s.state.phase === 'gameOver') return null
  if (s.kind === 'local') {
    return runLocal({ mode: s.mode, state: s.state, mySeats: s.mySeats, onRecord: deps.onRecord, botPause: deps.botPause, storage: kv })
  }
  if (s.profileId !== deps.profile.id) return null
  return runHost(deps, s.lobby.config, {
    code: s.code, lobby: s.lobby, state: s.state, subs: s.subs, lastActRev: s.lastActRev, endedAt: s.endedAt, tokens: s.tokens ?? {},
  })
}

// ---------------------------------------------------------------------------------------------
// Shared pieces

function snapshotStore(initial: SessionSnapshot) {
  let snap = initial
  const listeners = new Set<() => void>()
  return {
    get: () => snap,
    set(patch: Partial<SessionSnapshot>) {
      snap = { ...snap, ...patch }
      listeners.forEach(l => l())
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
  }
}

const blankSnapshot = (mode: GameMode, isHost: boolean, players: number, code: string | null): SessionSnapshot => ({
  mode, isHost, code, status: 'connecting', error: null, lobby: null, mySeats: [], views: {},
  links: range(players).map((): 'ok' | 'lost' => 'ok'), emotes: range(players).map(() => null), rematch: range(players).map(() => false),
  record: null, notice: null,
})

const bumpEmote = (emotes: SessionSnapshot['emotes'], seat: number, emote: Emote) =>
  emotes.map((e, i) => (i === seat ? { emote, n: (e?.n ?? 0) + 1 } : e))

/** Plays bot seats one action at a time, with a pause before each. */
function botDriver(o: {
  state: () => GameState | null
  level: (seat: number) => BotLevel | null
  apply: (seat: number, action: Action) => boolean
  pause: BotPause
}) {
  let timer: ReturnType<typeof setTimeout> | null = null
  const failed = new Set<string>()

  const schedule = () => {
    if (timer) return
    const s = o.state()
    if (!s || s.phase === 'gameOver') return
    for (const seat of waitingFor(s)) {
      const level = o.level(seat)
      if (!level || failed.has(`${s.rev}:${seat}`)) continue
      const action = chooseAction(viewFor(s, seat), level)
      if (!action) continue
      const rev = s.rev
      timer = setTimeout(() => {
        timer = null
        const now = o.state()
        if (now && now.rev === rev && !o.apply(seat, action)) failed.add(`${rev}:${seat}`)
        schedule()
      }, Math.max(0, o.pause(action)))
      return
    }
  }
  return {
    schedule,
    stop() {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}

/** Calls `fn` when the phone wakes up or comes back online. */
function onWake(fn: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  const vis = () => {
    if (document.visibilityState === 'visible') fn()
  }
  document.addEventListener('visibilitychange', vis)
  window.addEventListener('online', fn)
  return () => {
    document.removeEventListener('visibilitychange', vis)
    window.removeEventListener('online', fn)
  }
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

// ---------------------------------------------------------------------------------------------
// Local: pass-and-play, bots, daily hand

export function createLocalSession(o: {
  mode: 'local' | 'bot' | 'daily'
  config: GameConfig
  seats: SeatInfo[]
  mySeats: number[]
  position?: { dealer: number; scores: number[]; seat0Cards: Card[] }
  onRecord: (r: GameRecord) => void
  botPause?: BotPause
  storage?: KV
}): GameSession {
  const opts = { id: randomId(), now: Date.now() }
  const state = o.position
    ? createPosition({ config: o.config, seats: o.seats, seed: randomSeed(), ...o.position, ...opts })
    : createGame(o.config, o.seats, randomSeed(), opts)
  return runLocal({ mode: o.mode, state, mySeats: o.mySeats, onRecord: o.onRecord, botPause: o.botPause, storage: o.storage })
}

function runLocal(o: {
  mode: GameMode; state: GameState; mySeats: number[]; onRecord: (r: GameRecord) => void; botPause?: BotPause; storage?: KV
}): GameSession {
  const kv = o.storage ?? deviceKV
  let state = o.state
  let closed = false
  const players = state.config.players
  const snap = snapshotStore({ ...blankSnapshot(o.mode, false, players, null), mySeats: [...o.mySeats] })

  const bots = botDriver({
    state: () => (closed ? null : state),
    level: seat => (state.seats[seat].kind === 'bot' ? state.seats[seat].botLevel ?? 'medium' : null),
    apply: (seat, action) => update(seat, action) === null,
    pause: o.botPause ?? naturalPause,
  })

  const publish = () => {
    const views: Record<number, GameView> = {}
    for (const s of o.mySeats) views[s] = viewFor(state, s)
    const over = state.phase === 'gameOver'
    let record = snap.get().record
    if (over && !record) {
      record = toRecord(state, o.mode, o.mySeats[0], Date.now())
      if (claimRecord(kv, record.id)) o.onRecord(record)
    }
    snap.set({ status: over ? 'finished' : 'playing', views, record })
  }

  const save = () => {
    if (state.phase === 'gameOver') discardIf(kv, s => s.kind === 'local' && s.state.id === state.id)
    else writeSaved(kv, { v: 1, kind: 'local', at: Date.now(), mode: o.mode, state, mySeats: o.mySeats })
  }

  function update(seat: number, action: Action): string | null {
    if (closed) return 'Game closed'
    const r = reduce(state, seat, action)
    if (!r.ok) return r.error
    state = r.state
    save()
    publish()
    bots.schedule()
    return null
  }

  save()
  publish()
  bots.schedule()

  return {
    getSnapshot: snap.get,
    subscribe: snap.subscribe,
    act(seat, action) {
      if (!o.mySeats.includes(seat)) return 'Not your seat'
      return update(seat, action)
    },
    emote(seat, emote) {
      if (o.mySeats.includes(seat) && cleanEmote(emote)) snap.set({ emotes: bumpEmote(snap.get().emotes, seat, emote) })
    },
    setReady() {},
    requestRematch() {
      if (closed || state.phase !== 'gameOver') return
      state = createGame(state.config, state.seats, randomSeed(), { id: randomId(), now: Date.now() })
      snap.set({ record: null, rematch: range(players).map(() => false) })
      save()
      publish()
      bots.schedule()
    },
    setConfig() {},
    addBot() {},
    removeSeat() {},
    start() {},
    substituteBot() {},
    /** Stops the bots. The save stays, so the game can be continued from the home screen; discardSaved() abandons it. */
    leave() {
      closed = true
      bots.stop()
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Host: runs the game, the only place the full state exists

interface HostPeer {
  seat: number | null
  lastSeen: number
  alive: boolean
  emoteAt: number
  window: number
  count: number
}

export function hostSession(deps: NetDeps, config: GameConfig): GameSession {
  return runHost(deps, config, null)
}

function runHost(
  deps: NetDeps,
  initialConfig: GameConfig,
  resume: {
    code: string; lobby: LobbyState; state: GameState; subs: number[]; lastActRev: number[]; endedAt: number | null
    tokens: Record<string, string>
  } | null,
): GameSession {
  const connect = deps.connect ?? trysteroConnect
  const kv = deps.storage ?? deviceKV
  const me: SeatInfo = { ...deps.profile, kind: 'human' }
  let code = resume?.code ?? randomCode()
  let lobby: LobbyState = resume
    ? { ...resume.lobby, seats: resume.lobby.seats.map((s, i) => (i === 0 ? { ...s!, name: me.name, avatar: me.avatar } : s)) }
    : { code, config: initialConfig, seats: [me, ...range(initialConfig.players - 1).map(() => null)], ready: range(initialConfig.players).map(i => i === 0) }
  let state: GameState | null = resume?.state ?? null
  let endedAt = resume?.endedAt ?? null
  let lastActRev: number[] = resume?.lastActRev ?? range(lobby.config.players).map(() => -1)
  const subs = new Set<number>(resume?.subs ?? [])
  /** Player id -> seat token, bound on first join. Only the phone holding the token can take or retake that seat. */
  let tokens: Record<string, string> = { ...resume?.tokens }
  let rematch: boolean[] = range(lobby.config.players).map(() => false)
  let seatPeer: (string | null)[] = range(lobby.config.players).map(() => null)
  const peers = new Map<string, HostPeer>()
  let closed = false
  let probing = !resume
  const probed = new Set<string>()
  /** Other new hosts checking this code: peer -> when they started. The one that started first keeps the code. */
  const probers = new Map<string, string>()
  let codeChanges = 0
  let view0: { state: GameState | null; view: GameView | null } = { state: null, view: null }
  let wakeCheck: number | null = null
  let transport: Transport
  const startedAt = Date.now()
  const probeId = `probe-${String(startedAt).padStart(15, '0')}-${randomId()}`

  const snap = snapshotStore({ ...blankSnapshot('online', true, lobby.config.players, code), mySeats: [0] })
  const players = () => lobby.config.players
  const pause = deps.botPause ?? naturalPause

  const linkOf = (seat: number): 'ok' | 'lost' => {
    const info = state ? state.seats[seat] : lobby.seats[seat]
    if (seat === 0 || !info || info.kind === 'bot') return 'ok'
    const p = seatPeer[seat]
    return p && peers.get(p)?.alive ? 'ok' : 'lost'
  }
  const links = () => range(players()).map(linkOf)
  const send = (m: WireMessage, peer: string) => transport.send(m, peer)

  function publish() {
    let views: Record<number, GameView> = {}
    if (state) {
      if (view0.state !== state) view0 = { state, view: viewFor(state, 0) }
      views = { 0: view0.view! }
    }
    const status = state ? (state.phase === 'gameOver' ? 'finished' : 'playing') : 'lobby'
    const prev = snap.get()
    const l = links()
    snap.set({
      status, code, lobby, views,
      links: l.every((x, i) => x === prev.links[i]) && l.length === prev.links.length ? prev.links : l,
      rematch,
    })
  }

  function save() {
    if (!state || state.phase === 'gameOver') {
      if (state) discardIf(kv, s => s.kind === 'host' && s.state.id === state!.id)
      return
    }
    writeSaved(kv, {
      v: 1, kind: 'host', at: Date.now(), code, profileId: deps.profile.id, lobby, state, subs: [...subs], lastActRev, endedAt, tokens,
    })
  }

  // ---- outgoing

  const recordFor = (seat: number) => toRecord(state!, 'online', seat, endedAt ?? Date.now())

  function sendView(seat: number) {
    const p = seatPeer[seat]
    if (!state || !p) return
    send({ t: 'view', view: viewFor(state, seat), links: links(), rematch }, p)
  }

  function sendEnd(seat: number) {
    const p = seatPeer[seat]
    if (state?.phase === 'gameOver' && p) send({ t: 'end', record: recordFor(seat) }, p)
  }

  function broadcastViews() {
    for (let s = 1; s < players(); s++) sendView(s)
  }

  function broadcastLobby() {
    for (let s = 1; s < players(); s++) {
      const p = seatPeer[s]
      if (p) send({ t: 'lobby', lobby, yourSeat: s }, p)
    }
  }

  const broadcast = () => (state ? broadcastViews() : broadcastLobby())

  // ---- game

  const bots = botDriver({
    state: () => (closed ? null : state),
    level: seat => {
      const info = state?.seats[seat]
      if (!info || seat === 0) return null
      if (info.kind === 'bot') return info.botLevel ?? 'medium'
      return subs.has(seat) ? 'medium' : null
    },
    apply: (seat, action) => {
      if (!state) return false
      const r = reduce(state, seat, action)
      if (r.ok) setState(r.state)
      return r.ok
    },
    pause,
  })

  function setState(next: GameState) {
    const ended = next.phase === 'gameOver' && state?.phase !== 'gameOver'
    state = next
    if (ended) {
      endedAt = Date.now()
      const r = recordFor(0)
      snap.set({ record: r })
      if (claimRecord(kv, r.id)) deps.onRecord(r)
    }
    save()
    broadcastViews()
    if (ended) for (let s = 1; s < players(); s++) sendEnd(s)
    publish()
    bots.schedule()
  }

  function newGame(seats: SeatInfo[]) {
    state = createGame(lobby.config, seats, randomSeed(), { id: randomId(), now: Date.now() })
    endedAt = null
    lastActRev = range(players()).map(() => -1)
    rematch = range(players()).map(() => false)
    snap.set({ record: null })
    save()
    broadcastViews()
    publish()
    bots.schedule()
  }

  function checkRematch() {
    if (!state || state.phase !== 'gameOver') return
    if (state.seats.every((s, i) => s.kind === 'bot' || rematch[i])) newGame(state.seats)
    else {
      broadcastViews()
      publish()
    }
  }

  // ---- incoming

  function seatOf(id: string) {
    const seats = state ? state.seats : lobby.seats
    return seats.findIndex((s, i) => i > 0 && s?.kind === 'human' && s.id === id)
  }

  function unseat(peerId: string) {
    const p = peers.get(peerId)
    peers.delete(peerId)
    if (!p || p.seat === null || seatPeer[p.seat] !== peerId) return
    const seat = p.seat
    seatPeer[seat] = null
    if (!state) {
      unbind(seat)
      lobby = { ...lobby, seats: lobby.seats.map((s, i) => (i === seat ? null : s)), ready: lobby.ready.map((r, i) => (i === seat ? false : r)) }
    }
    broadcast()
    publish()
  }

  /** A lobby seat that empties releases its player id, so the seat can be taken afresh. */
  function unbind(seat: number) {
    const id = lobby.seats[seat]?.id
    if (id && tokens[id]) tokens = Object.fromEntries(Object.entries(tokens).filter(([k]) => k !== id))
  }

  function hello(peerId: string, peer: HostPeer, m: Record<string, unknown>) {
    if (m.protocol !== PROTOCOL) return send({ t: 'refuse', error: 'version' }, peerId)
    const profile = cleanProfile(m.profile)
    if (!profile) return
    // An empty name is another host checking whether this code is taken.
    if (!profile.name) probers.set(peerId, profile.id)
    if (!profile.name || profile.id === deps.profile.id) return send({ t: 'refuse', error: 'full' }, peerId)
    // Without a token the guest is only asking who the host is.
    if (m.token === undefined) return send({ t: 'pong' }, peerId)
    const token = m.token
    if (typeof token !== 'string' || !TOKEN.test(token)) return
    let seat = seatOf(profile.id)
    // Player ids are public (friend codes). A seated player id belongs to the phone that first joined with it.
    const bound = tokens[profile.id]
    if (seat >= 0 && bound !== undefined && bound !== token) return send({ t: 'refuse', error: 'taken' }, peerId)
    if (state && seat < 0) return send({ t: 'refuse', error: 'started' }, peerId)
    if (!state) {
      if (seat < 0) seat = lobby.seats.indexOf(null)
      if (seat < 0) return send({ t: 'refuse', error: 'full' }, peerId)
      const info: SeatInfo = { ...profile, kind: 'human' }
      lobby = {
        ...lobby,
        seats: lobby.seats.map((s, i) => (i === seat ? info : s)),
        ready: lobby.ready.map((r, i) => (i === seat ? (lobby.seats[seat] ? r : false) : r)),
      }
    }
    // The newest connection for a player id takes the seat: that is how a reloaded phone gets back in.
    const old = seatPeer[seat]
    if (old && old !== peerId) {
      const o = peers.get(old)
      if (o) o.seat = null
    }
    seatPeer[seat] = peerId
    peer.seat = seat
    tokens = { ...tokens, [profile.id]: token }
    probing = false
    subs.delete(seat)
    deps.onPeer(profile, cleanDaily(m.daily) ?? {})
    if (state) {
      sendView(seat)
      sendEnd(seat)
      broadcastViews()
      save()
    } else {
      send({ t: 'lobby', lobby, yourSeat: seat, daily: deps.dailyPicks() }, peerId)
      broadcastLobby()
    }
    publish()
    bots.schedule()
  }

  function act(peerId: string, seat: number, m: Record<string, unknown>) {
    if (!state) return
    const action = cleanAction(m.action)
    const rev = m.rev
    if (!action || typeof rev !== 'number' || !Number.isInteger(rev) || rev < 0) return
    // From a future the host never sent, or a repeat of an action already taken: just bring the guest up to date.
    if (rev > state.rev || rev <= lastActRev[seat]) return sendView(seat)
    const r = reduce(state, seat, action)
    if (!r.ok) return send({ t: 'nack', error: r.error, rev }, peerId)
    lastActRev = lastActRev.map((x, i) => (i === seat ? rev : x))
    setState(r.state)
  }

  function onMessage(raw: unknown, peerId: string) {
    if (closed || !isObj(raw) || typeof raw.t !== 'string') return
    const now = Date.now()
    let peer = peers.get(peerId)
    if (!peer) {
      peer = { seat: null, lastSeen: now, alive: true, emoteAt: 0, window: now, count: 0 }
      peers.set(peerId, peer)
    }
    if (now - peer.window >= 1_000) {
      peer.window = now
      peer.count = 0
    }
    if (++peer.count > PEER_MSGS_PER_SEC || sizeOf(raw) > MAX_GUEST_MESSAGE) return
    peer.lastSeen = now
    if (!peer.alive) {
      peer.alive = true
      if (peer.seat !== null) {
        broadcastViews()
        publish()
      }
    }

    if (probing && probed.has(peerId) && (raw.t === 'lobby' || raw.t === 'view' || raw.t === 'refuse')) {
      const theirs = probers.get(peerId)
      return theirs === undefined || theirs < probeId ? changeCode() : undefined
    }
    if (raw.t === 'hello') return hello(peerId, peer, raw)
    if (raw.t === 'ping') return send({ t: 'pong' }, peerId)
    const seat = peer.seat
    if (seat === null || seatPeer[seat] !== peerId) return

    switch (raw.t) {
      case 'act':
        return act(peerId, seat, raw)
      case 'ready':
        if (state || typeof raw.ready !== 'boolean') return
        lobby = { ...lobby, ready: lobby.ready.map((r, i) => (i === seat ? raw.ready as boolean : r)) }
        broadcastLobby()
        return publish()
      case 'emote': {
        const emote = cleanEmote(raw.emote)
        if (!emote || raw.seat !== seat || now - peer.emoteAt < EMOTE_GAP_MS) return
        peer.emoteAt = now
        snap.set({ emotes: bumpEmote(snap.get().emotes, seat, emote) })
        for (const [id, p] of peers) if (id !== peerId && p.seat !== null) send({ t: 'emote', seat, emote }, id)
        return
      }
      case 'rematch':
        if (state?.phase !== 'gameOver') return
        rematch = rematch.map((r, i) => r || i === seat)
        return checkRematch()
      case 'bye':
        return unseat(peerId)
    }
  }

  // ---- connection

  function open() {
    transport = connect(gameRoom(code), deps.turn)
    const t = transport
    t.onMessage((m, p) => t === transport && onMessage(m, p))
    t.onPeerJoin(p => {
      if (t !== transport || !probing || lobby.seats.some((s, i) => i > 0 && s?.kind === 'human')) return
      probed.add(p)
      send({ t: 'hello', protocol: PROTOCOL, profile: { id: probeId, name: '', avatar: '' } }, p)
    })
    t.onPeerLeave(p => t === transport && unseat(p))
  }

  function changeCode() {
    if (codeChanges++ >= 3) return
    transport.close()
    probed.clear()
    probers.clear()
    peers.clear()
    code = randomCode()
    tokens = {}
    lobby = { ...lobby, code }
    open()
    publish()
  }

  /** Called when coming back to the foreground: if every guest looks gone, the room itself may be dead. Reopen it. */
  function wake() {
    if (closed) return
    wakeCheck = Date.now() + WAKE_CHECK_MS
  }

  const tick = setInterval(() => {
    if (closed) return
    const now = Date.now()
    let changed = false
    for (const [id, p] of peers) {
      if (p.alive && now - p.lastSeen > LOST_MS) {
        p.alive = false
        changed = true
        if (!state && p.seat !== null) unseat(id)
      }
    }
    if (probing && now - startedAt > PROBE_MS) probing = false
    if (wakeCheck !== null && now >= wakeCheck) {
      wakeCheck = null
      const humans = range(players()).filter(s => s > 0 && (state ? state.seats[s] : lobby.seats[s])?.kind === 'human')
      if (humans.length && humans.every(s => linkOf(s) === 'lost')) {
        transport.close()
        peers.clear()
        seatPeer = seatPeer.map(() => null)
        open()
        changed = true
      }
    }
    if (changed) {
      broadcastViews()
      publish()
    }
  }, TICK_MS)
  const stopWake = onWake(wake)

  setInGame(true)
  open()
  publish()
  if (state) save()
  bots.schedule()

  return {
    getSnapshot: snap.get,
    subscribe: snap.subscribe,
    act(seat, action) {
      if (seat !== 0) return 'Not your seat'
      if (!state) return 'The game has not started'
      const r = reduce(state, 0, action)
      if (!r.ok) return r.error
      setState(r.state)
      return null
    },
    emote(seat, emote) {
      if (seat !== 0 || !cleanEmote(emote)) return
      snap.set({ emotes: bumpEmote(snap.get().emotes, 0, emote) })
      for (const [id, p] of peers) if (p.seat !== null) send({ t: 'emote', seat: 0, emote }, id)
    },
    setReady() {},
    requestRematch() {
      if (state?.phase !== 'gameOver') return
      rematch = rematch.map((r, i) => r || i === 0)
      checkRematch()
    },
    setConfig(next) {
      const c = cleanConfig(next)
      if (!c || state) return
      const n = c.players
      if (n !== lobby.config.players) {
        // Keep everyone who still fits, people before bots, in their current order.
        const taken = range(lobby.config.players).filter(i => i > 0 && lobby.seats[i])
        const order = [...taken.filter(i => lobby.seats[i]!.kind === 'human'), ...taken.filter(i => lobby.seats[i]!.kind === 'bot')]
        const keep = new Set(order.slice(0, n - 1))
        const kept = taken.filter(i => keep.has(i))
        for (const i of taken) {
          if (keep.has(i)) continue
          unbind(i)
          if (!seatPeer[i]) continue
          send({ t: 'refuse', error: 'kicked' }, seatPeer[i]!)
          peers.delete(seatPeer[i]!)
        }
        const seats: (SeatInfo | null)[] = [lobby.seats[0], ...range(n - 1).map(k => (kept[k] !== undefined ? lobby.seats[kept[k]] : null))]
        const ready = [true, ...range(n - 1).map(k => (kept[k] !== undefined ? lobby.ready[kept[k]] : false))]
        const sp = [null, ...range(n - 1).map(k => (kept[k] !== undefined ? seatPeer[kept[k]] : null))]
        seatPeer = sp
        for (const [id, p] of peers) p.seat = sp.indexOf(id) > 0 ? sp.indexOf(id) : null
        lobby = { ...lobby, config: c, seats, ready }
        rematch = range(n).map(() => false)
        lastActRev = range(n).map(() => -1)
        snap.set({ emotes: range(n).map(() => null) })
      } else {
        lobby = { ...lobby, config: c }
      }
      broadcastLobby()
      publish()
    },
    addBot(seat, level) {
      if (state || seat < 1 || seat >= players() || lobby.seats[seat] || !BOT_NAMES[level]) return
      const bot: SeatInfo = { id: `bot-${randomId()}`, name: BOT_NAMES[level], avatar: `preset:bot-${level}`, kind: 'bot', botLevel: level }
      lobby = {
        ...lobby,
        seats: lobby.seats.map((s, i) => (i === seat ? bot : s)),
        ready: lobby.ready.map((r, i) => (i === seat ? true : r)),
      }
      broadcastLobby()
      publish()
    },
    removeSeat(seat) {
      if (state || seat < 1 || seat >= players() || !lobby.seats[seat]) return
      unbind(seat)
      const p = seatPeer[seat]
      if (p) {
        send({ t: 'refuse', error: 'kicked' }, p)
        peers.delete(p)
        seatPeer[seat] = null
      }
      lobby = { ...lobby, seats: lobby.seats.map((s, i) => (i === seat ? null : s)), ready: lobby.ready.map((r, i) => (i === seat ? false : r)) }
      broadcastLobby()
      publish()
    },
    start() {
      if (state || closed) return
      if (!lobby.seats.every(Boolean) || !lobby.ready.every(Boolean)) return
      if (range(players()).some(s => linkOf(s) === 'lost')) return
      probing = false
      newGame(lobby.seats as SeatInfo[])
    },
    substituteBot(seat) {
      if (!state || seat < 1 || seat >= players() || state.seats[seat].kind !== 'human' || linkOf(seat) !== 'lost') return
      subs.add(seat)
      save()
      bots.schedule()
    },
    leave() {
      if (closed) return
      closed = true
      for (const [id, p] of peers) if (p.seat !== null) send({ t: 'refuse', error: 'host-left' }, id)
      const t = transport
      setTimeout(() => t.close(), CLOSE_DELAY_MS)
      clearInterval(tick)
      stopWake()
      bots.stop()
      discardIf(kv, s => s.kind === 'host' && s.code === code)
      setInGame(false)
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Guest: sends actions, shows the views the host sends

export function joinSession(deps: NetDeps, rawCode: string): GameSession {
  const connect = deps.connect ?? trysteroConnect
  const kv = deps.storage ?? deviceKV
  const code = normalizeCode(rawCode) ?? rawCode.toUpperCase()
  const snap = snapshotStore(blankSnapshot('online', false, 3, code))
  const token = seatToken(kv, code)
  /** Peers asked who the host is, and peers that answered and were sent the token. */
  const asked = new Set<string>()
  const candidates = new Set<string>()
  let transport: Transport | null = null
  let hostPeer: string | null = null
  const roomPeers = new Set<string>()
  let lastHeard = 0
  let lastPing = 0
  let blocked = false
  let closed = false
  let found = false
  let pending: { action: Action; rev: number; sentAt: number } | null = null
  let attempt = 0
  let retry: ReturnType<typeof setTimeout> | null = null
  let wakeCheck: { at: number; heard: number } | null = null
  let gaveDaily = false
  let findTimer: ReturnType<typeof setTimeout> | null = null

  /** Ask a peer whether it is the host. Carries no secret. */
  const ask = (p: string) => {
    asked.add(p)
    transport?.send({ t: 'hello', protocol: PROTOCOL, profile: deps.profile }, p)
  }
  /** Sent only to a peer that answered as host. */
  const claimSeat = (p: string) => {
    candidates.add(p)
    transport?.send({ t: 'hello', protocol: PROTOCOL, profile: deps.profile, daily: deps.dailyPicks(), token }, p)
  }
  const toHost = (m: WireMessage) => {
    if (hostPeer) transport?.send(m, hostPeer)
  }
  const mySeat = () => snap.get().mySeats[0] ?? null
  const myView = () => {
    const s = mySeat()
    return s === null ? null : snap.get().views[s] ?? null
  }

  function fail(error: SessionError) {
    if (closed) return
    closed = true
    stop()
    snap.set({ status: 'failed', error })
    if (error !== 'no-host' && error !== 'blocked' && error !== 'offline') discardIf(kv, s => s.kind === 'guest' && s.code === code)
  }

  function stop() {
    if (findTimer) clearTimeout(findTimer)
    if (retry) clearTimeout(retry)
    clearInterval(tick)
    stopWake()
    const t = transport
    if (t) setTimeout(() => t.close(), CLOSE_DELAY_MS)
    setInGame(false)
  }

  function startFindTimer(ms: number) {
    if (findTimer) clearTimeout(findTimer)
    findTimer = setTimeout(() => {
      if (!found) fail(isOffline() ? 'offline' : blocked ? 'blocked' : 'no-host')
    }, ms)
  }

  function open() {
    transport?.close()
    roomPeers.clear()
    asked.clear()
    candidates.clear()
    const t = connect(gameRoom(code), deps.turn)
    transport = t
    t.onPeerJoin(p => {
      if (t !== transport) return
      roomPeers.add(p)
      ask(p)
    })
    t.onPeerLeave(p => {
      if (t !== transport) return
      roomPeers.delete(p)
      if (p === hostPeer) lostHost()
    })
    t.onMessage((m, p) => t === transport && onMessage(m, p))
    t.onBlocked(() => {
      if (t !== transport) return
      blocked = true
      if (!found) startFindTimer(BLOCKED_GRACE_MS)
    })
  }

  function lostHost() {
    hostPeer = null
    if (closed || !found) return
    const s = snap.get()
    if (s.status !== 'reconnecting') snap.set({ status: 'reconnecting' })
    roomPeers.forEach(ask)
    scheduleRetry()
  }

  function scheduleRetry() {
    if (retry || closed) return
    const ms = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)] * (0.8 + Math.random() * 0.4)
    attempt++
    retry = setTimeout(() => {
      retry = null
      if (closed || hostPeer) return
      open()
      scheduleRetry()
    }, ms)
  }

  function reconnected() {
    attempt = 0
    if (retry) clearTimeout(retry)
    retry = null
    if (findTimer) clearTimeout(findTimer)
    found = true
  }

  function onMessage(raw: unknown, peer: string) {
    if (closed || !isObj(raw) || typeof raw.t !== 'string') return
    if (peer !== hostPeer) {
      // A peer we asked says it is the host (for example after the host's phone reloaded): give it the seat token.
      if (raw.t === 'pong' && asked.has(peer)) {
        asked.delete(peer)
        return claimSeat(peer)
      }
      // Only the answer to the token, from a peer that was sent it, introduces a (new) host.
      // A refusal (wrong version, full) can already come back to the question.
      const answers = candidates.has(peer) && (raw.t === 'lobby' || raw.t === 'view' || raw.t === 'refuse')
      if (!answers && !(raw.t === 'refuse' && asked.has(peer))) return
      hostPeer = peer
    }
    lastHeard = Date.now()

    switch (raw.t) {
      case 'lobby': {
        const lobby = raw.lobby
        const seat = raw.yourSeat
        if (!isObj(lobby) || !Array.isArray(lobby.seats) || typeof seat !== 'number' || !Number.isInteger(seat)) return
        reconnected()
        const l = lobby as unknown as LobbyState
        const n = l.seats.length
        const prev = snap.get()
        snap.set({
          status: prev.views[seat] ? prev.status : 'lobby', error: null, lobby: l, mySeats: [seat],
          links: prev.links.length === n ? prev.links : range(n).map((): 'ok' | 'lost' => 'ok'),
          emotes: prev.emotes.length === n ? prev.emotes : range(n).map(() => null),
          rematch: prev.rematch.length === n ? prev.rematch : range(n).map(() => false),
        })
        const host = l.seats[0]
        const daily = cleanDaily(raw.daily)
        if (!gaveDaily && host && daily) {
          gaveDaily = true
          const p = cleanProfile(host)
          if (p) deps.onPeer(p, daily)
        }
        return
      }
      case 'view': {
        const v = raw.view
        if (!isObj(v) || typeof v.seat !== 'number' || typeof v.rev !== 'number' || !Array.isArray(v.seats)) return
        if (!Array.isArray(raw.links) || !Array.isArray(raw.rematch)) return
        const wasLost = snap.get().status === 'reconnecting' || !found
        reconnected()
        const view = v as unknown as GameView
        const over = view.phase === 'gameOver'
        const prev = snap.get()
        const shown = prev.views[view.seat]
        // Never step back to an older view of the same game.
        if (shown && shown.id === view.id && view.rev < shown.rev) return
        const n = view.seats.length
        snap.set({
          status: over ? 'finished' : 'playing', error: null, mySeats: [view.seat], views: { [view.seat]: view },
          links: raw.links.map(x => (x === 'lost' ? 'lost' : 'ok')), rematch: raw.rematch.map(Boolean),
          emotes: prev.emotes.length === n ? prev.emotes : range(n).map(() => null),
        })
        if (pending && view.rev > pending.rev) pending = null
        else if (pending && wasLost) sendPending()
        if (over) discardIf(kv, s => s.kind === 'guest' && s.code === code)
        else writeSaved(kv, { v: 1, kind: 'guest', at: Date.now(), code, players: view.seats.map(s => s.name), scores: [...view.scores] })
        return
      }
      case 'end': {
        const r = raw.record
        if (!isObj(r) || typeof r.id !== 'string') return
        const record = r as unknown as GameRecord
        snap.set({ record, status: 'finished' })
        if (claimRecord(kv, record.id)) deps.onRecord(record)
        discardIf(kv, s => s.kind === 'guest' && s.code === code)
        return
      }
      case 'refuse': {
        const error = ERRORS.find(e => e === raw.error)
        if (error) fail(error)
        return
      }
      case 'nack': {
        if (typeof raw.rev !== 'number') return
        if (pending && raw.rev === pending.rev) pending = null
        const n = (snap.get().notice?.n ?? 0) + 1
        snap.set({ notice: { text: 'rejected', error: typeof raw.error === 'string' ? raw.error.slice(0, 80) : '', n } })
        return
      }
      case 'emote': {
        const emote = cleanEmote(raw.emote)
        const seat = raw.seat
        if (!emote || typeof seat !== 'number' || seat < 0 || seat >= snap.get().emotes.length) return
        snap.set({ emotes: bumpEmote(snap.get().emotes, seat, emote) })
        return
      }
      case 'ping':
        toHost({ t: 'pong' })
        return
    }
  }

  function sendPending() {
    if (!pending) return
    pending.sentAt = Date.now()
    toHost({ t: 'act', action: pending.action, rev: pending.rev })
  }

  function wake() {
    if (closed) return
    if (!hostPeer) {
      attempt = 0
      if (retry) clearTimeout(retry)
      retry = null
      if (found) {
        open()
        scheduleRetry()
      }
      return
    }
    wakeCheck = { at: Date.now() + WAKE_CHECK_MS, heard: lastHeard }
    lastPing = Date.now()
    toHost({ t: 'ping' })
  }

  const tick = setInterval(() => {
    if (closed) return
    const now = Date.now()
    if (hostPeer) {
      if (now - lastPing >= PING_MS) {
        lastPing = now
        toHost({ t: 'ping' })
      }
      if (pending && now - pending.sentAt >= RESEND_MS) sendPending()
      const silentWake = wakeCheck && now >= wakeCheck.at && lastHeard === wakeCheck.heard
      if (wakeCheck && now >= wakeCheck.at) wakeCheck = null
      if (now - lastHeard > LOST_MS || silentWake) {
        lostHost()
        if (silentWake) {
          attempt = 0
          open()
        }
      }
    }
  }, TICK_MS)
  const stopWake = onWake(wake)

  setInGame(true)
  open()
  startFindTimer(FIND_MS)

  return {
    getSnapshot: snap.get,
    subscribe: snap.subscribe,
    act(seat, action) {
      const view = myView()
      if (seat !== mySeat() || !view) return 'Not your seat'
      if (closed) return 'Not connected'
      if (pending) return 'Waiting for the host'
      if (!view.waitingFor.includes(seat)) return 'Not your turn'
      pending = { action, rev: view.rev, sentAt: 0 }
      sendPending()
      return null
    },
    emote(seat, emote) {
      if (seat !== mySeat() || !cleanEmote(emote) || closed) return
      snap.set({ emotes: bumpEmote(snap.get().emotes, seat, emote) })
      toHost({ t: 'emote', seat, emote })
    },
    setReady(ready) {
      if (!closed) toHost({ t: 'ready', ready })
    },
    requestRematch() {
      const seat = mySeat()
      if (closed || seat === null || snap.get().status !== 'finished') return
      snap.set({ rematch: snap.get().rematch.map((r, i) => r || i === seat) })
      toHost({ t: 'rematch' })
    },
    setConfig() {},
    addBot() {},
    removeSeat() {},
    start() {},
    substituteBot() {},
    leave() {
      if (closed) return
      toHost({ t: 'bye' })
      closed = true
      stop()
      discardIf(kv, s => s.kind === 'guest' && s.code === code)
    },
  }
}
