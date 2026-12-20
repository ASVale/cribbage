import { chooseAction } from '../ai/bot'
import { headStart } from '../ai/family'
import { createGame, createPosition, reduce, toRecord, viewFor, waitingFor } from '../engine/game'
import { seatTable } from '../engine/table'
import type {
  Action, BotLevel, Card, GameConfig, GameMode, GameRecord, GameState, GameView, Mate, PlayerProfile, Players, SeatInfo, ShuffleStyle,
} from '../engine/types'
import type { Settings } from '../store/types'
import { normalizeCode, randomCode, randomId, randomSeed, secureDice } from './codes'
import { setInGame } from './invites'
import { deviceLock, type SessionLock } from './lock'
import { claimRecord, deviceKV, discardIf, isLive, readSaved, seatLabel, writeSaved, type KV } from './saved'
import { trysteroConnect, type Connect } from './transport'
import {
  PROTOCOL, type DailyPicks, type Emote, type GameSession, type LobbyState, type SessionError, type SessionSnapshot,
  type Transport, type WireMessage,
} from './types'
import {
  cleanAction, cleanConfig, cleanDaily, cleanEmote, cleanFlags, cleanLinks, cleanLobby, cleanProfile, cleanShuffle, cleanView, isObj,
  MAX_GUEST_MESSAGE, sizeOf,
} from './validate'

export { codeFromUrl, joinUrl, normalizeCode } from './codes'
export { deviceLock, memoryLock, type SessionLock } from './lock'
export { deviceKV, discardSaved, memoryKV, savedGame, type KV } from './saved'

/** How long a bot waits before an action, given the game as it stands. Tests pass a short one. */
export type BotPause = (action: Action, state: GameState) => number

export interface NetDeps {
  profile: PlayerProfile
  /** The shuffle chosen on this phone. Asked for each time, so a change made after joining reaches the others too. */
  shuffle?: () => ShuffleStyle
  /** The owner of this phone smells of skunk just now: the others see it. Asked for each time, like the shuffle. */
  smelly?: () => boolean
  turn: Settings['turn']
  dailyPicks: () => DailyPicks
  onPeer: (p: PlayerProfile, daily: DailyPicks) => void
  onRecord: (r: GameRecord) => void
  /** Defaults to Trystero. Tests pass memoryNet().device(...). */
  connect?: Connect
  botPause?: BotPause
  /** Defaults to localStorage. */
  storage?: KV
  /** Defaults to the browser's one-session-per-phone lock. */
  lock?: SessionLock
}

const TICK_MS = 1_000
const PING_MS = 4_000
const LOST_MS = 12_000
const FIND_MS = 20_000
/** While finding the host, another try at these times if nobody has answered: see retryFinding. */
const FIND_RETRY_MS = [4_000, 9_000, 14_000]
/** Rooms this page has been connected in, by player and code. */
const beenIn = new Set<string>()
/** A guest stops waiting for a silent host after this long online. Offline time does not count. */
const GIVE_UP_MS = 600_000
const BLOCKED_GRACE_MS = 4_000
const RESEND_MS = 3_000
const WAKE_CHECK_MS = 3_000
const PROBE_MS = 15_000
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000]
/** A host that has lost every player rejoins its room this often: after a network change its old one may be dead. */
const REJOIN_MS = [2_000, 15_000, 30_000]
/**
 * A connection opened this recently is given time to say hello rather than torn down for a fresh room. Kept short:
 * Trystero gives every room of a page the same peer id, so a new connection can be refused while the other side
 * still holds the old one, and the cure is another fresh room soon.
 */
const JOIN_GRACE_MS = 3_000
/** A host leaves a room it joined this recently alone: connections through the relays take a few seconds. */
const HOST_ROOM_AGE_MS = 15_000
/** How long after a lobby guest drops out the host keeps rejoining its room for them. */
const LOBBY_REJOIN_MS = 120_000
const LOCK_RETRY_MS = [0, 300, 900]
const CLOSE_DELAY_MS = 400
const EMOTE_GAP_MS = 700
const PEER_MSGS_PER_SEC = 40

const BOT_NAMES: Record<BotLevel, string> = { easy: 'Easy bot', medium: 'Medium bot', hard: 'Hard bot' }
const ERRORS: SessionError[] = ['no-host', 'blocked', 'full', 'started', 'version', 'kicked', 'host-left', 'offline', 'taken', 'other-tab']

/**
 * Natural pace: quick for acknowledgements, a beat for Can't go, a moment's thought for anything else. Each combination
 * a computer player scores in a count is held up long enough for the others to read which cards made it and what it
 * came to, and Done at the end waits as long for the last one.
 */
export const naturalPause: BotPause = (a, s) =>
  (a.type === 'ack' ? 250 + Math.random() * 250
    : a.type === 'claim' ? 1500 + Math.random() * 400
      : a.type === 'finish' ? 1500 + Math.random() * 300
        : a.type === 'go' || a.type === 'last' ? 700 + Math.random() * 400 : 600 + Math.random() * 600)
  // A 31 is left on the table for everyone to see before a computer player moves on (the screens hold it this long).
  + (madeThirtyOne(s) ? AFTER_31_MS : 0)

const AFTER_31_MS = 1700
/** True when the last thing that happened was a card making 31 and its two points: nothing has been done since. */
function madeThirtyOne(s: GameState): boolean {
  const i = s.events.map(e => e.type).lastIndexOf('played')
  const e = s.events[i]
  if (!e || e.type !== 'played' || e.count !== 31 || s.phase === 'gameOver') return false
  const after = s.events.slice(i + 1)
  return after.length <= 2 && after.every((x, k) => (k === 0 ? x.type === 'claimed' : x.type === 'points' && x.reason === 'peg'))
}

const gameRoom = (code: string) => `game:${code}`
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const sameList = <T>(a: T[], b: T[]) => a.length === b.length && a.every((x, i) => x === b[i])

// ---------------------------------------------------------------------------------------------
// Saved games

export function resumeSaved(deps: NetDeps): GameSession | null {
  const kv = deps.storage ?? deviceKV
  const s = readSaved(kv)
  if (!s || !isLive(s)) return null
  if (s.kind === 'guest') return joinSession(deps, s.code)
  if (s.kind === 'local') {
    return runLocal({ mode: s.mode, state: s.state, mySeats: s.mySeats, onRecord: deps.onRecord, botPause: deps.botPause, storage: kv, lock: deps.lock })
  }
  if (s.profileId !== deps.profile.id) return null
  return runHost(deps, s.lobby.config, {
    code: s.code, lobby: s.lobby, state: s.state, subs: s.subs, lastActRev: s.lastActRev, endedAt: s.endedAt, users: s.users ?? {},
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

/** Takes the one-session lock, retrying briefly so a session being replaced in the same page can let go first. */
function takeLock(lock: SessionLock, then: (release: (() => void) | null) => void) {
  let i = 0
  const attempt = () => {
    lock().then(release => {
      if (release || ++i >= LOCK_RETRY_MS.length) then(release)
      else setTimeout(attempt, LOCK_RETRY_MS[i])
    }, () => then(() => {}))
  }
  setTimeout(attempt, LOCK_RETRY_MS[0])
}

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
    // His heels are given at the cut now. A game saved before that can come back still waiting for the dealer to
    // take them: they are given here, whoever deals, so nobody has to tap for them.
    if (s.phase === 'heels' && s.starter !== null && !failed.has(`${s.rev}:heels`)) {
      if (o.apply(s.dealer, { type: 'claim', cards: [s.starter] })) return schedule()
      failed.add(`${s.rev}:heels`)
    }
    for (const seat of waitingFor(s)) {
      const level = o.level(seat)
      if (!level || failed.has(`${s.rev}:${seat}`)) continue
      const action = chooseAction(viewFor(s, seat), level)
      if (!action) continue
      const rev = s.rev
      timer = setTimeout(() => {
        timer = null
        const now = o.state()
        // The seat may have been handed back to its player while the bot was thinking.
        if (now && now.rev === rev && o.level(seat) && !o.apply(seat, action)) failed.add(`${rev}:${seat}`)
        schedule()
      }, Math.max(0, o.pause(action, s)))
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

/**
 * The level a computer plays a seat at, or null when a person plays it. A seat shared with a person (`mate`) waits
 * for the person; two computers on one seat play as one, at the main one's level.
 */
const botLevelOf = (s: SeatInfo): BotLevel | null =>
  s.kind === 'bot' && (!s.mate || s.mate.kind === 'bot') ? s.botLevel ?? 'medium' : null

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
  /** Game id, at most 64 characters. A random one if missing. */
  id?: string
  botPause?: BotPause
  storage?: KV
  lock?: SessionLock
}): GameSession {
  const opts = { id: o.id ?? randomId(), now: Date.now(), dice: secureDice }
  const state = o.position
    ? createPosition({ config: o.config, seats: o.seats, seed: randomSeed(), ...o.position, ...opts })
    : createGame(o.config, o.seats, randomSeed(), { ...opts, start: headStart(o.seats) })
  return runLocal({ mode: o.mode, state, mySeats: o.mySeats, onRecord: o.onRecord, botPause: o.botPause, storage: o.storage, lock: o.lock })
}

function runLocal(o: {
  mode: GameMode; state: GameState; mySeats: number[]; onRecord: (r: GameRecord) => void; botPause?: BotPause; storage?: KV
  lock?: SessionLock
}): GameSession {
  const kv = o.storage ?? deviceKV
  let state = o.state
  let closed = false
  let started = false
  let release: (() => void) | null = null
  const players = state.config.players
  const snap = snapshotStore({ ...blankSnapshot(o.mode, false, players, null), mySeats: [...o.mySeats] })

  const bots = botDriver({
    state: () => (closed || !started ? null : state),
    level: seat => botLevelOf(state.seats[seat]),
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
    if (!started) return 'Starting'
    const r = reduce(state, seat, action, secureDice)
    if (!r.ok) return r.error
    state = r.state
    save()
    publish()
    bots.schedule()
    return null
  }

  takeLock(o.lock ?? deviceLock, r => {
    if (closed) return r?.()
    if (!r) return snap.set({ status: 'failed', error: 'other-tab' })
    release = r
    started = true
    save()
    publish()
    bots.schedule()
  })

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
      if (closed || !started || state.phase !== 'gameOver') return
      state = createGame(state.config, state.seats, randomSeed(), { id: randomId(), now: Date.now(), start: headStart(state.seats), dice: secureDice })
      snap.set({ record: null, rematch: range(players).map(() => false) })
      save()
      publish()
      bots.schedule()
    },
    setConfig() {},
    addBot() {},
    removeSeat() {},
    swapSeats() {},
    start() {},
    substituteBot() {},
    /** Stops the bots. The save stays, so the game can be continued from the home screen; discardSaved() abandons it. */
    leave() {
      if (closed) return
      closed = true
      bots.stop()
      release?.()
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Host: runs the game, the only place the full state exists
//
// A place is a person in the room (an index into lobby.seats); a seat is a seat in the game. Before the game they are
// the same. Once it starts the places hold the people in table order, and the person in place i plays seat
// i % state.config.players: the same number everywhere except five in pairs, where places 3 and 4 share seats 0 and 1
// with places 0 and 1. Connections, ready marks and who moved last are kept per place; the game, bot cover, rematch
// wishes, links and emotes per seat, so the game screen can line them up with the view's seats.

/** The seat with its mate as the main player and the main player as the mate. */
const swapMate = ({ mate, ...main }: SeatInfo): SeatInfo => (mate ? { ...mate, mate: main } : main)

/** Shown to the second person on a shared seat whose move came after their partner's. */
const PARTNER_FIRST = 'Your partner moved first'

interface HostPeer {
  /** The place this connection speaks for. */
  place: number | null
  /** Verified device identity behind this connection. */
  user: string
  lastSeen: number
  alive: boolean
  emoteAt: number
  window: number
  count: number
}

interface HostResume {
  code: string; lobby: LobbyState; state: GameState | null; subs: number[]; lastActRev: number[]; endedAt: number | null
  users: Record<string, string>
}

export function hostSession(deps: NetDeps, config: GameConfig): GameSession {
  return runHost(deps, config, null)
}

function runHost(deps: NetDeps, initialConfig: GameConfig, resume: HostResume | null): GameSession {
  const connect = deps.connect ?? trysteroConnect
  const kv = deps.storage ?? deviceKV
  const myShuffle = deps.shuffle?.()
  const me: SeatInfo = { ...deps.profile, kind: 'human', ...(myShuffle && { shuffle: myShuffle }), ...(deps.smelly?.() && { smelly: true as const }) }
  let code = resume?.code ?? randomCode()
  let lobby: LobbyState = resume
    ? { ...resume.lobby, seats: resume.lobby.seats.map((s, i) => (i === 0 ? { ...s!, name: me.name, avatar: me.avatar } : s)) }
    : { code, config: initialConfig, seats: [me, ...range(initialConfig.players - 1).map(() => null)], ready: range(initialConfig.players).map(i => i === 0) }
  let state: GameState | null = resume?.state ?? null
  let endedAt = resume?.endedAt ?? null
  const firstSeats = state?.config.players ?? lobby.config.players
  /** Per seat: the game rev just before the last action taken for that seat, by anyone. Older acts are stale. */
  let lastActRev: number[] = resume?.lastActRev ?? range(firstSeats).map(() => -1)
  /** Per seat: the place that took that action (null for a bot), and per place the rev of its own last one. Not saved. */
  let actedBy: (number | null)[] = range(firstSeats).map(() => null)
  let placeActRev: number[] = range(lobby.config.players).map(() => -1)
  /** Seats a bot covers for while their people are away. */
  const subs = new Set<number>(resume?.subs ?? [])
  /** Player id -> the verified device identity that holds that seat. Bound on first join; the id alone is public. */
  let users: Record<string, string> = { ...resume?.users }
  /**
   * Player ids and device identities the host took out of the room. A phone that never heard it was removed (asleep,
   * or between networks) would otherwise walk back into the seat when it wakes, and the person meant to have it finds
   * the room full. Someone who asks to join again is let in: being removed is not a ban.
   */
  const removed = new Set<string>()
  /** Per seat. */
  let rematch: boolean[] = range(firstSeats).map(() => false)
  /** Per place: the connection of the person there. */
  let placePeer: (string | null)[] = range(lobby.config.players).map(() => null)
  const peers = new Map<string, HostPeer>()
  let closed = false
  let started = false
  let release: (() => void) | null = null
  let probing = !resume
  const probed = new Set<string>()
  /** Other new hosts checking this code: peer -> their probe id (starts with their start time). Earlier start keeps the code. */
  const probers = new Map<string, string>()
  let codeChanged = false
  let view0: { state: GameState | null; view: GameView | null } = { state: null, view: null }
  /** While every player is lost: when to rejoin the room next, and how many times so far. */
  let rejoin: { at: number; n: number } | null = null
  let lastJoin = 0
  let openedAt = 0
  /** When a lobby guest last dropped out without saying goodbye. */
  let lobbyLostAt: number | null = null
  let transport: Transport | null = null
  let tick: ReturnType<typeof setInterval> | null = null
  let stopWake = () => {}
  const startedAt = Date.now()
  const probeId = `probe-${String(startedAt).padStart(15, '0')}-${randomId()}`

  const snap = snapshotStore({ ...blankSnapshot('online', true, firstSeats, code), mySeats: [0], lobby })
  /** Places in the room: people, once the game is on. */
  const players = () => lobby.config.players
  const seatCount = () => (state ? state.config.players : players())
  const pause = deps.botPause ?? naturalPause

  /** The game seat played from a place; in the room, the place itself. */
  const seatOf = (place: number) => (state ? place % state.config.players : place)
  /** The places playing a seat: one, or two on a shared seat. */
  const placesOf = (seat: number) => (state ? range(players()).filter(p => seatOf(p) === seat) : [seat])
  /** The second person on a shared seat: their phone is shown the seat the other way round. */
  const isMate = (place: number) => !!state && place >= state.config.players
  /** The people on a seat who are not computer players: only they can be lost, or covered for. */
  const humansOf = (seat: number) => placesOf(seat).filter(p => lobby.seats[p]?.kind === 'human')
  const connected = (place: number) => {
    const p = placePeer[place]
    return place === 0 || (!!p && !!peers.get(p)?.alive)
  }
  /** A seat is lost only when every person on it is: a partner still here keeps it going. */
  const linkOf = (seat: number): 'ok' | 'lost' => {
    const humans = humansOf(seat)
    return humans.length === 0 || humans.some(connected) ? 'ok' : 'lost'
  }
  const links = () => range(seatCount()).map(linkOf)
  const send = (m: WireMessage, peer: string) => transport?.send(m, peer)

  function publish() {
    let views: Record<number, GameView> = {}
    if (state) {
      if (view0.state !== state) view0 = { state, view: viewFor(state, 0) }
      views = { 0: view0.view! }
    }
    const status = !started ? 'connecting' : state ? (state.phase === 'gameOver' ? 'finished' : 'playing') : 'lobby'
    const prev = snap.get()
    if (prev.status === 'failed') return
    const l = links()
    snap.set({ status, code, lobby, views, links: sameList(l, prev.links) ? prev.links : l, rematch })
  }

  /** Saved after every change: the lobby (with seat bindings), the game, and a finished game until leave or rematch. */
  function save() {
    if (!started || closed) return
    writeSaved(kv, { v: 1, kind: 'host', at: Date.now(), code, profileId: deps.profile.id, lobby, state, subs: [...subs], lastActRev, endedAt, users })
  }

  // ---- outgoing

  /** On a shared seat each phone shows its own person as the seat's main player and the partner as the mate. */
  const ownerFirst = (place: number, seats: SeatInfo[]) => seats.map((s, i) => (i === seatOf(place) ? swapMate(s) : s))

  function recordFor(place: number): GameRecord {
    const r = toRecord(state!, 'online', seatOf(place), endedAt ?? Date.now())
    return isMate(place) ? { ...r, seats: ownerFirst(place, r.seats) } : r
  }

  function viewOf(place: number): GameView {
    const v = viewFor(state!, seatOf(place))
    return isMate(place) ? { ...v, seats: ownerFirst(place, v.seats) } : v
  }

  function sendView(place: number) {
    const p = placePeer[place]
    if (!state || !p) return
    // `acted` tells the guest which of its actions are in, so it neither loses nor repeats one after a reconnect.
    send({ t: 'view', view: viewOf(place), links: links(), rematch, acted: lastActRev[seatOf(place)] }, p)
  }

  function sendEnd(place: number) {
    const p = placePeer[place]
    if (state?.phase === 'gameOver' && p) send({ t: 'end', record: recordFor(place) }, p)
  }

  function broadcastViews() {
    for (let i = 1; i < players(); i++) sendView(i)
  }

  function broadcastLobby() {
    for (let i = 1; i < players(); i++) {
      const p = placePeer[i]
      if (p) send({ t: 'lobby', lobby, yourSeat: i }, p)
    }
  }

  const broadcast = () => (state ? broadcastViews() : broadcastLobby())

  // ---- game

  const subLevel = (seat: number): BotLevel | null => {
    const info = state?.seats[seat]
    if (!info || seat === 0) return null
    // Two computer players on one seat play as one, at the main one's level. One sharing a person's seat never plays.
    if (humansOf(seat).length === 0) return info.botLevel ?? 'medium'
    return subs.has(seat) ? 'medium' : null
  }

  const bots = botDriver({
    state: () => (closed || !started ? null : state),
    level: subLevel,
    apply: (seat, action) => applyFor(seat, action) === null,
    pause,
  })

  /** Applies an action for a seat, whoever sent it: `by` is the place it came from, or null for a bot. */
  function applyFor(seat: number, action: Action, by: number | null = null): string | null {
    if (!state) return 'The game has not started'
    const r = reduce(state, seat, action, secureDice)
    if (!r.ok) return r.error
    lastActRev = lastActRev.map((x, i) => (i === seat ? Math.max(x, state!.rev) : x))
    actedBy[seat] = by
    if (by !== null) placeActRev[by] = state.rev
    setState(r.state)
    return null
  }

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
    if (ended) for (let i = 1; i < players(); i++) sendEnd(i)
    publish()
    bots.schedule()
  }

  /** `config` and `seats` are the table (engine/table.ts): a rematch passes the last game's, so nobody moves. */
  function newGame(config: GameConfig, seats: SeatInfo[]) {
    state = createGame(config, seats, randomSeed(), { id: randomId(), now: Date.now(), dice: secureDice })
    endedAt = null
    const n = config.players
    lastActRev = range(n).map(() => -1)
    actedBy = range(n).map(() => null)
    placeActRev = range(players()).map(() => -1)
    rematch = range(n).map(() => false)
    subs.clear()
    const emotes = snap.get().emotes
    snap.set({ record: null, emotes: emotes.length === n ? emotes : range(n).map(() => null) })
    save()
    broadcastViews()
    publish()
    bots.schedule()
  }

  function checkRematch() {
    if (!state || state.phase !== 'gameOver') return
    if (state.seats.every((_, i) => humansOf(i).length === 0 || rematch[i])) newGame(state.config, state.seats)
    else {
      broadcastViews()
      publish()
      save()
    }
  }

  /**
   * A person's looks, kept on their seat in the room and in a game under way: the shuffle every phone draws when they
   * deal, and whether they smell.
   * It only changes what is shown, so it is put straight on the seat and is not a move in the game. True if it changed.
   */
  function setLooks(place: number, shuffle: ShuffleStyle | null | undefined, smelly: boolean) {
    const put = <T extends Mate | null>(s: T): T => {
      if (!s || s.kind !== 'human' || ((!shuffle || s.shuffle === shuffle) && !!s.smelly === smelly)) return s
      const { smelly: _, ...rest } = s
      return { ...rest, ...(shuffle && { shuffle }), ...(smelly && { smelly: true as const }) } as T
    }
    const inRoom = put(lobby.seats[place])
    const roomChanged = inRoom !== lobby.seats[place]
    if (roomChanged) lobby = { ...lobby, seats: lobby.seats.map((s, i) => (i === place ? inRoom : s)) }
    if (!state) return roomChanged
    // In the game the person is their seat's main player, or the mate on a shared seat.
    const seat = seatOf(place)
    const was = state.seats[seat]
    const now = !isMate(place) ? put(was) : was.mate ? { ...was, mate: put(was.mate) } : was
    const gameChanged = isMate(place) ? now.mate !== was.mate : now !== was
    if (gameChanged) state = { ...state, seats: state.seats.map((s, i) => (i === seat ? now : s)) }
    return roomChanged || gameChanged
  }

  /** Tells everyone, after somebody's looks changed. */
  function restyled() {
    if (state) broadcastViews()
    else broadcastLobby()
    save()
    publish()
  }

  // ---- incoming

  /** The place of a guest by player id, or -1. Places hold everyone, in the room and in the game. */
  function placeOfId(id: string) {
    return lobby.seats.findIndex((s, i) => i > 0 && s?.kind === 'human' && s.id === id)
  }

  /** A lobby place that empties releases its player id, so it can be taken afresh. */
  function unbind(place: number, byHost = false) {
    const id = lobby.seats[place]?.id
    if (byHost && id && lobby.seats[place]?.kind === 'human') {
      removed.add(id)
      if (users[id]) removed.add(users[id])
    }
    if (id && users[id]) users = Object.fromEntries(Object.entries(users).filter(([k]) => k !== id))
  }

  /** `lost`: the connection died, rather than the guest saying goodbye. */
  function unseat(peerId: string, lost = true) {
    const p = peers.get(peerId)
    peers.delete(peerId)
    if (!p || p.place === null || placePeer[p.place] !== peerId) return
    const place = p.place
    placePeer[place] = null
    if (!state) {
      if (lost) lobbyLostAt = Date.now()
      unbind(place)
      lobby = { ...lobby, seats: lobby.seats.map((s, i) => (i === place ? null : s)), ready: lobby.ready.map((r, i) => (i === place ? false : r)) }
    }
    broadcast()
    publish()
    save()
  }

  /** The player is back (either one, on a shared seat): their own moves again. */
  function giveBack(seat: number) {
    if (subs.delete(seat)) save()
  }

  function hello(peerId: string, peer: HostPeer, m: Record<string, unknown>) {
    if (m.protocol !== PROTOCOL) return send({ t: 'refuse', error: 'version' }, peerId)
    const profile = cleanProfile(m.profile)
    if (!profile) return
    const shuffle = cleanShuffle(m.shuffle)
    // An empty name is another host checking whether this code is taken.
    if (!profile.name) probers.set(peerId, profile.id)
    if (!profile.name || profile.id === deps.profile.id) return send({ t: 'refuse', error: 'full' }, peerId)
    if (!state && (removed.has(profile.id) || removed.has(peer.user))) {
      if (m.again === true) return send({ t: 'refuse', error: 'kicked' }, peerId)
      removed.delete(profile.id)
      removed.delete(peer.user)
    }
    let place = placeOfId(profile.id)
    // Player ids are public (friend codes): a seated id belongs to the device that first joined with it.
    const bound = users[profile.id]
    if (place >= 0 && bound !== undefined && bound !== peer.user) return send({ t: 'refuse', error: 'taken' }, peerId)
    // One device, one place.
    const other = Object.entries(users).find(([id, u]) => u === peer.user && id !== profile.id && placeOfId(id) >= 0)
    if (other) return send({ t: 'refuse', error: 'taken' }, peerId)
    if (state && place < 0) return send({ t: 'refuse', error: 'started' }, peerId)
    if (!state) {
      if (place < 0) place = lobby.seats.indexOf(null)
      if (place < 0) return send({ t: 'refuse', error: 'full' }, peerId)
      const info: SeatInfo = { ...profile, kind: 'human', ...(shuffle && { shuffle }), ...(m.smelly === true && { smelly: true as const }) }
      lobby = {
        ...lobby,
        seats: lobby.seats.map((s, i) => (i === place ? info : s)),
        ready: lobby.ready.map((r, i) => (i === place ? (lobby.seats[place] ? r : false) : r)),
      }
    }
    // The newest connection of the same device takes the place: that is how a reloaded phone gets back in.
    const old = placePeer[place]
    if (old && old !== peerId) {
      const o = peers.get(old)
      if (o) o.place = null
    }
    placePeer[place] = peerId
    peer.place = place
    users = { ...users, [profile.id]: peer.user }
    probing = false
    lastJoin = 0
    giveBack(seatOf(place))
    if (state) setLooks(place, shuffle, m.smelly === true)
    deps.onPeer(profile, cleanDaily(m.daily) ?? {})
    if (state) {
      sendView(place)
      sendEnd(place)
      broadcastViews()
    } else {
      send({ t: 'lobby', lobby, yourSeat: place, daily: deps.dailyPicks() }, peerId)
      broadcastLobby()
    }
    save()
    publish()
    bots.schedule()
  }

  function act(peerId: string, place: number, m: Record<string, unknown>) {
    if (!state) return
    const action = cleanAction(m.action)
    const rev = m.rev
    if (!action || typeof rev !== 'number' || !Number.isInteger(rev) || rev < 0) return
    // The seat comes from who sent it, never from the message: a guest can act only for its own seat.
    const seat = seatOf(place)
    // From a future the host never sent: just bring the guest up to date.
    if (rev > state.rev) return sendView(place)
    if (rev <= lastActRev[seat]) {
      // Older than the seat's last action. A repeat of this phone's own, or overtaken by a bot, only needs the guest
      // brought up to date. On a shared seat the partner may have moved first from the same view: say so, so the
      // second phone knows its move was not taken.
      const by = actedBy[seat]
      if (by !== null && by !== place && rev > placeActRev[place]) send({ t: 'nack', error: PARTNER_FIRST, rev }, peerId)
      return sendView(place)
    }
    giveBack(seat)
    const error = applyFor(seat, action, place)
    if (error) send({ t: 'nack', error, rev }, peerId)
  }

  function onMessage(raw: unknown, peerId: string, user: string) {
    if (closed || !isObj(raw) || typeof raw.t !== 'string') return
    const now = Date.now()
    let peer = peers.get(peerId)
    if (!peer) {
      peer = { place: null, user, lastSeen: now, alive: true, emoteAt: 0, window: now, count: 0 }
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
      if (peer.place !== null && placePeer[peer.place] === peerId) {
        giveBack(seatOf(peer.place))
        broadcastViews()
        publish()
        bots.schedule()
      }
    }

    if (probing && probed.has(peerId) && (raw.t === 'lobby' || raw.t === 'view' || raw.t === 'refuse')) {
      const theirs = probers.get(peerId)
      return theirs === undefined || theirs < probeId ? changeCode() : undefined
    }
    if (raw.t === 'hello') return hello(peerId, peer, raw)
    if (raw.t === 'ping') return send({ t: 'pong' }, peerId)
    const place = peer.place
    if (place === null || placePeer[place] !== peerId) return

    switch (raw.t) {
      case 'act':
        return act(peerId, place, raw)
      case 'ready':
        if (state || typeof raw.ready !== 'boolean') return
        lobby = { ...lobby, ready: lobby.ready.map((r, i) => (i === place ? raw.ready as boolean : r)) }
        broadcastLobby()
        save()
        return publish()
      case 'emote': {
        const emote = cleanEmote(raw.emote)
        const seat = seatOf(place)
        if (!emote || raw.seat !== seat || now - peer.emoteAt < EMOTE_GAP_MS) return
        peer.emoteAt = now
        snap.set({ emotes: bumpEmote(snap.get().emotes, seat, emote) })
        for (const [id, p] of peers) if (id !== peerId && p.place !== null) send({ t: 'emote', seat, emote }, id)
        return
      }
      case 'rematch':
        if (state?.phase !== 'gameOver') return
        rematch = rematch.map((r, i) => r || i === seatOf(place))
        return checkRematch()
      case 'style': {
        const shuffle = cleanShuffle(raw.shuffle)
        if (shuffle && setLooks(place, shuffle, raw.smelly === true)) restyled()
        return
      }
      case 'bye':
        return unseat(peerId, false)
    }
  }

  // ---- connection

  function open() {
    const t = connect(gameRoom(code), deps.turn)
    transport = t
    openedAt = Date.now()
    t.onMessage((m, p, u) => t === transport && onMessage(m, p, u))
    t.onPeerJoin(p => {
      if (t !== transport) return
      lastJoin = Date.now()
      if (!probing || lobby.seats.some((s, i) => i > 0 && s?.kind === 'human')) return
      probed.add(p)
      send({ t: 'hello', protocol: PROTOCOL, profile: { id: probeId, name: '', avatar: '' } }, p)
    })
    t.onPeerLeave(p => t === transport && unseat(p))
  }

  /** Another host answered on this code. Move once only, so a peer answering every probe cannot keep the room moving. */
  function changeCode() {
    probing = false
    if (codeChanged) return
    codeChanged = true
    transport?.close()
    probed.clear()
    probers.clear()
    peers.clear()
    code = randomCode()
    users = {}
    lobby = { ...lobby, code }
    open()
    publish()
    save()
  }

  /** Called when coming back to the foreground or online: if every guest still looks gone soon after, rejoin straight away. */
  function wake() {
    if (!closed && started) rejoin = { at: Date.now() + WAKE_CHECK_MS, n: 0 }
  }

  /**
   * Every player is lost. After a network change the room can look open while its connections and relay sockets are
   * dead, and nothing says so; then only leaving and joining the room again (fresh sockets, fresh announcements) works.
   */
  function stranded(now: number) {
    const humans = range(players()).filter(p => p > 0 && lobby.seats[p]?.kind === 'human')
    if (state) return state.phase !== 'gameOver' && humans.length > 0 && !humans.some(connected)
    return lobbyLostAt !== null && now - lobbyLostAt < LOBBY_REJOIN_MS && !humans.some(connected)
  }

  function reopen() {
    transport?.close()
    transport = null
    peers.clear()
    placePeer = placePeer.map(() => null)
    try {
      open()
    } catch {
      // The library refused (it may still be leaving the old room): the next tick tries again.
    }
  }

  function onTick() {
    if (closed) return
    const now = Date.now()
    let changed = false
    // The host chose another shuffle since the room opened, or no longer smells.
    const mine = deps.shuffle?.()
    if ((mine || deps.smelly) && setLooks(0, mine, !!deps.smelly?.())) {
      changed = true
      if (!state) broadcastLobby()
      save()
    }
    for (const [id, p] of peers) {
      if (p.alive && now - p.lastSeen > LOST_MS) {
        p.alive = false
        changed = true
        if (!state && p.place !== null) unseat(id)
      }
    }
    if (probing && now - startedAt > PROBE_MS) probing = false
    if (!stranded(now)) rejoin = null
    else {
      rejoin ??= { at: now + REJOIN_MS[0], n: 0 }
      const settled = now - lastJoin >= JOIN_GRACE_MS && now - openedAt >= HOST_ROOM_AGE_MS
      if (now >= rejoin.at && (settled || !transport)) {
        reopen()
        changed = true
        const n = rejoin.n + 1
        rejoin = { at: now + REJOIN_MS[Math.min(n, REJOIN_MS.length - 1)], n }
      }
    }
    if (changed) {
      broadcastViews()
      publish()
    }
  }

  takeLock(deps.lock ?? deviceLock, r => {
    if (closed) return r?.()
    if (!r) return snap.set({ status: 'failed', error: 'other-tab' })
    release = r
    started = true
    tick = setInterval(onTick, TICK_MS)
    stopWake = onWake(wake)
    setInGame(true)
    open()
    publish()
    save()
    bots.schedule()
  })

  /** Each connection's place, after the places were moved about. */
  function movePeers(next: (string | null)[]) {
    placePeer = next
    for (const [id, p] of peers) p.place = next.indexOf(id) > 0 ? next.indexOf(id) : null
  }

  /** A different number of places: everyone who still fits stays, people before bots, in their current order. */
  function resize(c: GameConfig) {
    const n = c.players
    const taken = range(lobby.config.players).filter(i => i > 0 && lobby.seats[i])
    const order = [...taken.filter(i => lobby.seats[i]!.kind === 'human'), ...taken.filter(i => lobby.seats[i]!.kind === 'bot')]
    const keep = new Set(order.slice(0, n - 1))
    const kept = taken.filter(i => keep.has(i))
    for (const i of taken) {
      if (keep.has(i)) continue
      unbind(i, true)
      if (!placePeer[i]) continue
      send({ t: 'refuse', error: 'kicked' }, placePeer[i]!)
      peers.delete(placePeer[i]!)
    }
    const seats: (SeatInfo | null)[] = [lobby.seats[0], ...range(n - 1).map(k => (kept[k] !== undefined ? lobby.seats[kept[k]] : null))]
    const ready = [true, ...range(n - 1).map(k => (kept[k] !== undefined ? lobby.ready[kept[k]] : false))]
    movePeers([null, ...range(n - 1).map(k => (kept[k] !== undefined ? placePeer[kept[k]] : null))])
    lobby = { ...lobby, config: c, seats, ready }
    rematch = range(n).map(() => false)
    lastActRev = range(n).map(() => -1)
    snap.set({ emotes: range(n).map(() => null) })
  }

  return {
    getSnapshot: snap.get,
    subscribe: snap.subscribe,
    act(seat, action) {
      if (seat !== 0) return 'Not your seat'
      if (!started || closed) return 'Not connected'
      return applyFor(0, action, 0)
    },
    emote(seat, emote) {
      if (seat !== 0 || !cleanEmote(emote) || !started) return
      snap.set({ emotes: bumpEmote(snap.get().emotes, 0, emote) })
      for (const [id, p] of peers) if (p.place !== null) send({ t: 'emote', seat: 0, emote }, id)
    },
    setReady() {},
    requestRematch() {
      if (state?.phase !== 'gameOver' || !started) return
      rematch = rematch.map((r, i) => r || i === 0)
      checkRematch()
    },
    setConfig(next) {
      const c = cleanConfig(next)
      if (!c || state || closed) return
      if (c.players !== lobby.config.players) resize(c)
      else lobby = { ...lobby, config: c }
      broadcastLobby()
      publish()
      save()
    },
    addBot(seat, level) {
      if (state || closed || seat < 1 || seat >= players() || lobby.seats[seat] || !BOT_NAMES[level]) return
      const bot: SeatInfo = { id: `bot-${randomId()}`, name: BOT_NAMES[level], avatar: `preset:bot-${level}`, kind: 'bot', botLevel: level }
      lobby = {
        ...lobby,
        seats: lobby.seats.map((s, i) => (i === seat ? bot : s)),
        ready: lobby.ready.map((r, i) => (i === seat ? true : r)),
      }
      broadcastLobby()
      publish()
      save()
    },
    removeSeat(seat) {
      if (state || closed || seat < 1 || seat >= players() || !lobby.seats[seat]) return
      unbind(seat, true)
      const p = placePeer[seat]
      if (p) {
        send({ t: 'refuse', error: 'kicked' }, p)
        peers.delete(p)
        placePeer[seat] = null
      }
      lobby = { ...lobby, seats: lobby.seats.map((s, i) => (i === seat ? null : s)), ready: lobby.ready.map((r, i) => (i === seat ? false : r)) }
      broadcastLobby()
      publish()
      save()
    },
    swapSeats(a, b) {
      const ok = (x: number) => Number.isInteger(x) && x >= 1 && x < players()
      if (state || closed || !ok(a) || !ok(b) || a === b) return
      // A person takes their ready mark and connection with them; each guest is told its new place.
      const swap = <T>(xs: T[]) => xs.map((x, i) => (i === a ? xs[b] : i === b ? xs[a] : x))
      lobby = { ...lobby, seats: swap(lobby.seats), ready: swap(lobby.ready) }
      movePeers(swap(placePeer))
      snap.set({ emotes: swap(snap.get().emotes) })
      broadcastLobby()
      publish()
      save()
    },
    start() {
      if (state || closed || !started) return
      // Two to six at the table. A place nobody took is closed, and the game is for those who are here.
      const taken = range(players()).filter(i => lobby.seats[i])
      if (taken.length < 2 || !taken.every(i => lobby.ready[i])) return
      if (taken.some(s => linkOf(s) === 'lost')) return
      // Seat them, in pairs if chosen, and keep the places in table order from now on: place i plays seat i % players.
      const { players: _, ...setup } = lobby.config
      const table = seatTable(setup, taken.map(i => lobby.seats[i]!))
      const from = table.order.map(k => taken[k])
      lobby = {
        ...lobby, config: { ...lobby.config, players: from.length as Players }, seats: from.map(i => lobby.seats[i]), ready: from.map(i => lobby.ready[i]),
      }
      movePeers(from.map(i => placePeer[i]))
      probing = false
      broadcastLobby()
      newGame(table.config, table.seats)
    },
    substituteBot(seat) {
      // Only when everyone on the seat is away: a partner who is here plays it.
      if (!state || seat < 1 || seat >= state.config.players || humansOf(seat).length === 0 || linkOf(seat) !== 'lost') return
      subs.add(seat)
      save()
      bots.schedule()
    },
    leave() {
      if (closed) return
      if (started) {
        for (const [id, p] of peers) if (p.place !== null) send({ t: 'refuse', error: 'host-left' }, id)
        discardIf(kv, s => s.kind === 'host' && s.code === code)
        setInGame(false)
      }
      closed = true
      const t = transport
      if (t) setTimeout(() => t.close(), CLOSE_DELAY_MS)
      if (tick) clearInterval(tick)
      stopWake()
      bots.stop()
      release?.()
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Guest: sends actions, shows the views the host sends

export function joinSession(deps: NetDeps, rawCode: string): GameSession {
  const connect = deps.connect ?? trysteroConnect
  const kv = deps.storage ?? deviceKV
  const code = normalizeCode(rawCode) ?? rawCode.toUpperCase().slice(0, 10)
  const snap = snapshotStore(blankSnapshot('online', false, 3, code))
  const saved = readSaved(kv)
  /**
   * The host's verified identity. Known from the save when rejoining; otherwise trusted on first answer (joining by code).
   * Once known, nothing from any other identity is listened to, and a reloaded host is recognised by it.
   */
  let hostUser: string | null = saved?.kind === 'guest' && saved.code === code ? saved.host : null
  let transport: Transport | null = null
  let hostPeer: string | null = null
  const roomPeers = new Set<string>()
  let lastHeard = Date.now()
  let lastPing = 0
  let blocked = false
  let closed = false
  let found = false
  let started = false
  let release: (() => void) | null = null
  /** The action sent and not yet seen in by the host, kept and re-sent across reconnects. `id` is the game it is for. */
  let pending: { action: Action; rev: number; id: string; sentAt: number } | null = null
  let lastJoin = 0
  let attempt = 0
  let retry: ReturnType<typeof setTimeout> | null = null
  let wakeCheck: { at: number; heard: number } | null = null
  let gaveDaily = false
  let endMsg: unknown = null
  let findTimer: ReturnType<typeof setTimeout> | null = null
  let findRetry: ReturnType<typeof setTimeout> | null = null
  const visit = `${deps.profile.id} ${code}`
  /** This page was connected in this room before this session. */
  const returning = beenIn.has(visit)
  let tick: ReturnType<typeof setInterval> | null = null
  let stopWake = () => {}

  /** The shuffle the host was last told of. */
  let toldShuffle: ShuffleStyle | undefined
  let toldSmelly = false
  const hello = (p: string) => {
    toldShuffle = deps.shuffle?.()
    toldSmelly = !!deps.smelly?.()
    transport?.send({
      t: 'hello', protocol: PROTOCOL, profile: deps.profile, daily: deps.dailyPicks(), again: found || hostUser !== null,
      ...(toldShuffle && { shuffle: toldShuffle }), ...(toldSmelly && { smelly: true as const }),
    }, p)
  }
  const toHost = (m: WireMessage) => {
    if (hostPeer) transport?.send(m, hostPeer)
  }
  const mySeat = () => snap.get().mySeats[0] ?? null
  const myView = () => {
    const s = mySeat()
    return s === null ? null : snap.get().views[s] ?? null
  }

  function saveGuest(players: string[], scores: number[], stage: 'lobby' | 'game') {
    if (hostUser) writeSaved(kv, { v: 1, kind: 'guest', at: Date.now(), code, players, scores, host: hostUser, stage })
  }
  const dropSave = () => discardIf(kv, s => s.kind === 'guest' && s.code === code)

  function fail(error: SessionError) {
    if (closed) return
    // Nothing is left to send, so the room is left at once: "Try again" can then join it afresh without delay.
    stop(false)
    snap.set({ status: 'failed', error })
    if (error !== 'no-host' && error !== 'blocked' && error !== 'offline' && error !== 'other-tab') dropSave()
  }

  /** `linger`: give a last message (bye) time to leave before the room is closed. */
  function stop(linger: boolean) {
    closed = true
    if (findTimer) clearTimeout(findTimer)
    if (findRetry) clearTimeout(findRetry)
    if (retry) clearTimeout(retry)
    if (tick) clearInterval(tick)
    stopWake()
    const t = transport
    if (t && linger) setTimeout(() => t.close(), CLOSE_DELAY_MS)
    else t?.close()
    if (started) setInGame(false)
    release?.()
  }

  function startFindTimer(ms: number) {
    if (findTimer) clearTimeout(findTimer)
    findTimer = setTimeout(() => {
      if (!found) fail(isOffline() ? 'offline' : blocked ? 'blocked' : 'no-host')
    }, ms)
  }

  /**
   * While no host has answered, try again a few times before the verdict. Stops as soon as a host answers.
   *
   * A page that has been in this room before joins it afresh: the host may still hold the old connection (Trystero
   * reuses one peer id per page, as after being removed and tapping Try again) and then never answers the new one.
   *
   * On a first visit the join is left alone, and hello is only said again to whoever is there. On a slow network a join
   * takes 4 to 15 seconds, and one that is dropped halfway is worse than none: the host goes on waiting for it and
   * ignores the next ones for up to 23 seconds, so the guest was told there is no room with that code.
   */
  function retryFinding(i = 0) {
    if (i >= FIND_RETRY_MS.length) return
    findRetry = setTimeout(() => {
      findRetry = null
      if (closed || found) return
      if (returning) freshRoom()
      else roomPeers.forEach(hello)
      retryFinding(i + 1)
    }, FIND_RETRY_MS[i] - (FIND_RETRY_MS[i - 1] ?? 0))
  }

  function open() {
    transport?.close()
    roomPeers.clear()
    const t = connect(gameRoom(code), deps.turn)
    transport = t
    t.onPeerJoin((p, user) => {
      if (t !== transport || (hostUser && user !== hostUser)) return
      lastJoin = Date.now()
      beenIn.add(visit)
      roomPeers.add(p)
      hello(p)
    })
    t.onPeerLeave(p => {
      if (t !== transport) return
      roomPeers.delete(p)
      if (p === hostPeer) lostHost()
    })
    t.onMessage((m, p, u) => t === transport && onMessage(m, p, u))
    t.onBlocked(() => {
      if (t !== transport) return
      // Only the first time: a fresh room opened while finding must not push the verdict back.
      if (!found && !blocked) startFindTimer(BLOCKED_GRACE_MS)
      blocked = true
    })
  }

  function lostHost() {
    // A connection that went silent is dead (a network change leaves it half open): stop counting on it.
    if (hostPeer) roomPeers.delete(hostPeer)
    hostPeer = null
    if (closed || !found) return
    if (snap.get().status !== 'reconnecting') snap.set({ status: 'reconnecting' })
    roomPeers.forEach(hello)
    scheduleRetry()
  }

  /** Leaves and joins the room again, for fresh connections, unless one to the host has only just opened. */
  function freshRoom() {
    if (Date.now() - lastJoin < JOIN_GRACE_MS) return roomPeers.forEach(hello)
    try {
      open()
    } catch {
      // The library refused (it may still be leaving the old room): the next retry tries again.
    }
  }

  function scheduleRetry() {
    if (retry || closed) return
    const ms = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)] * (0.8 + Math.random() * 0.4)
    attempt++
    retry = setTimeout(() => {
      retry = null
      if (closed || hostPeer) return
      freshRoom()
      scheduleRetry()
    }, ms)
  }

  function reconnected() {
    attempt = 0
    if (retry) clearTimeout(retry)
    retry = null
    if (findTimer) clearTimeout(findTimer)
    if (findRetry) clearTimeout(findRetry)
    findRetry = null
    found = true
  }

  function onMessage(raw: unknown, peer: string, user: string) {
    if (closed || !isObj(raw) || typeof raw.t !== 'string') return
    if (hostUser) {
      // Only the host's own identity is listened to. A new connection of it is the host back after a reload.
      if (user !== hostUser) return
      hostPeer = peer
      // The connection is made: nothing is being set up any more.
      lastJoin = 0
    } else {
      // Before any host is known, only an answer to 'hello' can make a peer the host (trust on first use).
      if (raw.t !== 'lobby' && raw.t !== 'view' && raw.t !== 'refuse') return
      if (raw.t !== 'refuse') hostUser = user
      hostPeer = peer
      lastJoin = 0
    }
    lastHeard = Date.now()

    switch (raw.t) {
      case 'lobby': {
        const l = cleanLobby(raw.lobby, raw.yourSeat)
        if (!l) return
        const seat = raw.yourSeat as number
        reconnected()
        const n = l.seats.length
        const prev = snap.get()
        const inGame = !!prev.views[prev.mySeats[0] ?? -1]
        snap.set({
          status: inGame ? prev.status : 'lobby', error: null, lobby: l, mySeats: inGame ? prev.mySeats : [seat],
          links: prev.links.length === n ? prev.links : range(n).map((): 'ok' | 'lost' => 'ok'),
          emotes: prev.emotes.length === n ? prev.emotes : range(n).map(() => null),
          rematch: prev.rematch.length === n ? prev.rematch : range(n).map(() => false),
        })
        if (!inGame) saveGuest(l.seats.flatMap(s => (s ? [s.name] : [])), l.seats.flatMap(s => (s ? [0] : [])), 'lobby')
        const daily = cleanDaily(raw.daily)
        if (!gaveDaily && daily && l.seats[0]) {
          gaveDaily = true
          deps.onPeer(l.seats[0], daily)
        }
        return
      }
      case 'view': {
        const view = cleanView(raw.view)
        if (!view) return
        const n = view.seats.length
        const links = cleanLinks(raw.links, n)
        const rematch = cleanFlags(raw.rematch, n)
        if (!links || !rematch) return
        const prev = snap.get()
        const shown = prev.views[view.seat]
        // Never step back to an older view of the same game.
        if (shown && shown.id === view.id && view.rev < shown.rev) return
        const wasLost = prev.status === 'reconnecting' || !found
        reconnected()
        const over = view.phase === 'gameOver'
        // A rematch: the previous game's result no longer applies.
        const record = prev.record && prev.record.id === view.id ? prev.record : null
        snap.set({
          status: over ? 'finished' : 'playing', error: null, mySeats: [view.seat], views: { [view.seat]: view },
          links: sameList(links, prev.links) ? prev.links : links, rematch, record,
          emotes: prev.emotes.length === n ? prev.emotes : range(n).map(() => null),
        })
        if (pending && pending.id !== view.id) pending = null
        if (pending && view.rev > pending.rev) {
          // The game moved on. The action is in if the host says so, or if this seat is no longer asked for anything
          // (a bot covered it). Otherwise it was lost on the way, perhaps while the host was moving first: send it again.
          const acted = typeof raw.acted === 'number' ? raw.acted : null
          if (acted === null || acted >= pending.rev || !view.waitingFor.includes(view.seat)) pending = null
          else sendPending()
        } else if (pending && wasLost) sendPending()
        // The save stays until the result has arrived, so a phone that reloads at the end still gets it.
        if (!record || !over) saveGuest(view.seats.map(seatLabel), [...view.scores], 'game')
        takeEnd()
        return
      }
      case 'end':
        // Kept (only the latest) in case it overtook the final view.
        endMsg = raw.record
        return takeEnd()
      case 'refuse': {
        const error = ERRORS.find(e => e === raw.error && e !== 'other-tab')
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

  /** Only the result of the game on screen, once it is over, matching it, and only once. */
  function takeEnd() {
    const s = snap.get()
    const v = myView()
    const r = endMsg
    if (s.record || !v || v.phase !== 'gameOver' || !isObj(r)) return
    endMsg = null
    if (r.id !== v.id || r.mySeat !== v.seat || !Array.isArray(r.scores) || !sameList(r.scores, v.scores)) return
    if (!Array.isArray(r.seats) || !sameList(r.seats.map(x => (isObj(x) ? x.id : null)), v.seats.map(x => x.id))) return
    const record = { ...(r as unknown as GameRecord), seats: v.seats }
    snap.set({ record, status: 'finished' })
    if (claimRecord(kv, record.id)) deps.onRecord(record)
    dropSave()
  }

  function sendPending() {
    if (!pending) return
    pending.sentAt = Date.now()
    toHost({ t: 'act', action: pending.action, rev: pending.rev })
  }

  function wake() {
    if (closed || !started) return
    if (!hostPeer) {
      attempt = 0
      if (retry) clearTimeout(retry)
      retry = null
      if (found) {
        freshRoom()
        scheduleRetry()
      }
      return
    }
    wakeCheck = { at: Date.now() + WAKE_CHECK_MS, heard: lastHeard }
    lastPing = Date.now()
    toHost({ t: 'ping' })
  }

  function onTick() {
    if (closed) return
    const now = Date.now()
    // The host has been silent for many minutes while this phone was online: the room is gone.
    if (isOffline()) lastHeard = Math.max(lastHeard, now - LOST_MS - TICK_MS)
    if (found && now - lastHeard > GIVE_UP_MS) return fail('host-left')
    if (!hostPeer) return
    if (now - lastPing >= PING_MS) {
      lastPing = now
      toHost({ t: 'ping' })
    }
    if (pending && now - pending.sentAt >= RESEND_MS) sendPending()
    // Another shuffle was chosen on this phone since the host last heard, or its owner no longer smells.
    const mine = deps.shuffle?.()
    const smelly = !!deps.smelly?.()
    if (found && mine && (mine !== toldShuffle || smelly !== toldSmelly)) {
      toldShuffle = mine
      toldSmelly = smelly
      toHost({ t: 'style', shuffle: mine, ...(smelly && { smelly: true as const }) })
    }
    const silentWake = wakeCheck && now >= wakeCheck.at && lastHeard === wakeCheck.heard
    if (wakeCheck && now >= wakeCheck.at) wakeCheck = null
    if (now - lastHeard > LOST_MS || silentWake) {
      lostHost()
      if (silentWake) {
        attempt = 0
        freshRoom()
      }
    }
  }

  takeLock(deps.lock ?? deviceLock, r => {
    if (closed) return r?.()
    if (!r) {
      closed = true
      return snap.set({ status: 'failed', error: 'other-tab' })
    }
    release = r
    started = true
    lastHeard = Date.now()
    tick = setInterval(onTick, TICK_MS)
    stopWake = onWake(wake)
    setInGame(true)
    open()
    startFindTimer(FIND_MS)
    retryFinding()
  })

  return {
    getSnapshot: snap.get,
    subscribe: snap.subscribe,
    act(seat, action) {
      const view = myView()
      if (seat !== mySeat() || !view) return 'Not your seat'
      if (closed) return 'Not connected'
      if (pending) return 'Waiting for the host'
      if (!view.waitingFor.includes(seat)) return 'Not your turn'
      pending = { action, rev: view.rev, id: view.id, sentAt: 0 }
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
    swapSeats() {},
    start() {},
    substituteBot() {},
    leave() {
      if (closed) return
      toHost({ t: 'bye' })
      const wasStarted = started
      stop(true)
      if (wasStarted) dropSave()
    },
  }
}
