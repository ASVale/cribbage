/** Development only: game positions for the gallery page, made by playing real games with bots. */
import { chooseAction } from '../../ai/bot'
import { createGame, reduce, viewFor, waitingFor } from '../../engine/game'
import { handCombos, valueOf } from '../../engine/score'
import { seatTable } from '../../engine/table'
import type { GameConfig, GameState, Players, ScoringMode, SeatInfo } from '../../engine/types'
import type { GameSession, SessionSnapshot } from '../../net/types'

export const SEATS: SeatInfo[] = [
  { id: 'a', name: 'Sam', avatar: 'preset:fox', kind: 'human' },
  { id: 's', name: 'Sam', avatar: 'preset:owl', kind: 'human' },
  { id: 'j', name: 'Jo', avatar: 'preset:bear', kind: 'bot', botLevel: 'medium' },
  { id: 'k', name: 'Kit', avatar: 'preset:cat', kind: 'bot', botLevel: 'medium' },
  { id: 'n', name: 'Nell', avatar: 'preset:penguin', kind: 'bot', botLevel: 'medium' },
  { id: 'b', name: 'Bea', avatar: 'preset:heart', kind: 'bot', botLevel: 'medium' },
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

/**
 * A new game for two to six seats. `pairs` with four or six: partners opposite. Five in pairs is `newTable5p`.
 */
export function newGame(players: Players, scoring: ScoringMode = 'lost', seed = 7, target: 121 | 61 = 121, pairs = false): GameState {
  const config: GameConfig = { players, target, scoring, ...(pairs && (players === 4 || players === 6) ? { pairs: true } : {}) }
  const seats = SEATS.slice(0, players).map((x, i) => (i === 1 && players === 2 ? { ...x, kind: 'bot' as const, botLevel: 'medium' as const } : x))
  return createGame(config, seats, seed, { id: `fx${seed}`, now: Date.now() })
}

/** Five people in pairs: three seats, the first two shared by two people each (seat.mate), the fifth alone. */
export function newTable5p(scoring: ScoringMode = 'lost', seed = 7, target: 121 | 61 = 121): GameState {
  const people = [SEATS[0], SEATS[3], SEATS[2], SEATS[4], SEATS[5]]
  const t = seatTable({ target, scoring, pairs: true }, people)
  return createGame(t.config, t.seats, seed, { id: `fx${seed}`, now: Date.now() })
}

const FAMILY: Record<string, string> = { alex: 'Alex', rachel: 'Rachel', jack: 'Jack', adam: 'Adam', simon: 'Simon', helena: 'Helena', richard: 'Richard' }
/** Puts the drawn family in the seats, in table order (a shared seat takes two), as people at their own phones. */
export function family(state: GameState, ids: string[]): GameState {
  let k = 0
  const person = () => { const id = ids[k++ % ids.length]; return { name: FAMILY[id] ?? id[0].toUpperCase() + id.slice(1), avatar: `preset:${id}`, kind: 'human' as const, botLevel: undefined } }
  state.seats = state.seats.map(x => {
    const main = { ...x, ...person() }
    return x.mate ? { ...main, mate: { ...x.mate, ...person() } } : main
  })
  return state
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
    requestRematch() { state = createGame(state.config, state.seats, Math.floor(Math.random() * 1e6), { id: `fx${Date.now()}` }); publish() },
    setConfig() {}, addBot() {}, removeSeat() {}, swapSeats() {}, start() {}, substituteBot() {},
    leave() { clearTimeout(timer) },
  }
}

type Fixture = () => { state: GameState; mySeats: number[]; opts?: Parameters<typeof fixtureSession>[2] }

const at = (players: Players, scoring: ScoringMode, stop: (s: GameState) => boolean, seed = 7, mySeats = [0], target: 121 | 61 = 121, pairs = false) =>
  () => ({ state: playUntil(newGame(players, scoring, seed, target, pairs), stop, seed), mySeats })
/** The same for five people in pairs (three seats, two of them shared). */
const at5p = (scoring: ScoringMode, stop: (s: GameState) => boolean, seed = 7, mySeats = [0]) =>
  () => ({ state: playUntil(newTable5p(scoring, seed), stop, seed), mySeats })

/** The end of a game with the family in the seats. `behind` puts every losing seat on that score (a skunk, say). */
const overWith = (start: () => GameState, ids: string[], me = 0, behind?: number): Fixture => () => {
  const state = family(playUntil(start(), s => s.phase === 'gameOver', 23), ids)
  const { config } = state
  if (behind !== undefined) {
    const w = state.winner!
    const side = (x: number) => (config.pairs ? x % (config.players / 2) : x)
    state.scores = state.scores.map((x, i) => (side(i) === side(w) ? x : behind))
    state.prevScores = [...state.scores]
  }
  return { state, mySeats: [me], opts: { mode: 'online' } }
}
/** Before the first cut, with the family in the seats. */
const versusWith = (start: () => GameState, ids: string[], me = 0): Fixture => () => ({ state: family(start(), ids), mySeats: [me], opts: { mode: 'online' } })
const play = (s: GameState, n: number) => s.phase === 'play' && s.turn === 0 && s.played.length >= n

/** A hand about to be counted by seat 0, with chosen cards and scores and two of the drawn people. */
const counting = (hand: number[], starter: number, scores: number[]): Fixture => () => {
  const s = playUntil(newGame(2, 'lost', 9), x => x.phase === 'count' && x.claim?.seat === 0 && x.claim.item === 'hand' && !x.claim.claimed.length, 9)
  const state = structuredClone(s)
  state.hands[0] = hand
  state.starter = starter
  state.scores = scores
  state.prevScores = scores.map(x => Math.max(0, x - 4))
  state.claim!.available = handCombos(hand, starter, false)
  state.seats = state.seats.map((x, i) => ({ ...x, kind: 'human' as const, botLevel: undefined, name: ['Alex', 'Adam'][i], avatar: ['preset:alex', 'preset:adam'][i] }))
  return { state, mySeats: [0], opts: { mode: 'online' } }
}

/** The same hand with every combination already scored: the longest list a count can show. */
const counted = (f: Fixture): Fixture => () => {
  const x = f()
  x.state.claim!.claimed = [...x.state.claim!.available!]
  return x
}

export const FIXTURES: Record<string, Fixture> = {
  // 5 5 5 J with the fourth 5 (29); 4 4 5 5 with a 6 (24); the same 24 to win by a skunk and by a double skunk.
  perfect: counting([4, 17, 30, 49], 43, [60, 72]),
  big: counting([3, 16, 4, 17], 31, [40, 52]),
  nineteen: counting([1, 16, 31, 46], 11, [40, 52]),
  // Every row of the 24 and of the 29 scored: ten rows and more, to check that the list can always be scrolled.
  fullCount: counted(counting([3, 16, 4, 17], 31, [40, 52])),
  perfectCount: counted(counting([4, 17, 30, 49], 43, [60, 72])),
  versus: () => {
    const state = newGame(2)
    state.seats = state.seats.map((x, i) => ({ ...x, kind: 'human' as const, botLevel: undefined, name: ['Rachel', 'Richard'][i], avatar: ['preset:rachel', 'preset:richard'][i] }))
    return { state, mySeats: [0], opts: { mode: 'online' } }
  },
  // Three people from the family at one table. Seen from the third seat, so the phone's owner is often not one of the two who speak.
  versus3: () => {
    const state = newGame(3)
    state.seats = state.seats.map((x, i) => ({ ...x, kind: 'human' as const, botLevel: undefined, name: ['Rachel', 'Richard', 'Helena'][i], avatar: ['preset:rachel', 'preset:richard', 'preset:helena'][i] }))
    return { state, mySeats: [2], opts: { mode: 'online' } }
  },
  // The end of a game for three of the family, seen from each seat's phone in turn. Nobody is skunked in these;
  // in overFamilySkunk one of the two who lost is skunked and the other skunked twice over.
  ...Object.fromEntries(([0, 1, 2, 'Skunk'] as const).map(me => [`overFamily${me}`, (): ReturnType<Fixture> => {
    const f = FIXTURES.over3()
    const { target } = f.state.config
    const winner = f.state.scores.indexOf(Math.max(...f.state.scores))
    const behind = me === 'Skunk' ? [target * 0.6, target * 0.3] : [target - 9, target - 17]
    f.state.scores = f.state.scores.map((x, i) => (i === winner ? x : Math.round(behind[(i + 3 - winner) % 3 - 1])))
    f.state.prevScores = [...f.state.scores]
    f.state.seats = f.state.seats.map((x, i) => ({ ...x, kind: 'human' as const, botLevel: undefined, name: ['Rachel', 'Richard', 'Helena'][i], avatar: ['preset:rachel', 'preset:richard', 'preset:helena'][i] }))
    return { ...f, mySeats: [me === 'Skunk' ? 0 : me], opts: { mode: 'online' } }
  }])),
  skunk: counting([3, 16, 4, 17], 31, [110, 74]),
  skunk2: counting([3, 16, 4, 17], 31, [110, 48]),
  // The same skunk with nobody called Alex at the table: confetti falls, not baked beans.
  skunkOthers: () => {
    const f = counting([3, 16, 4, 17], 31, [110, 74])()
    f.state.seats = f.state.seats.map((x, i) => ({ ...x, name: ['Rachel', 'Richard'][i], avatar: ['preset:rachel', 'preset:richard'][i] }))
    return f
  },
  // The same game seen from the phone that loses it: open with a pause so the other seat counts its hand by itself.
  lostOthers: () => ({ ...FIXTURES.skunkOthers(), mySeats: [1] }),
  cut2: () => ({ state: newGame(2), mySeats: [0] }),
  cut3: at(3, 'lost', s => s.cuts[1] !== null && s.phase === 'cutForDeal'),
  discard2: at(2, 'lost', s => s.phase === 'discard' && s.dealNo >= 2 && s.scores[0] > 20),
  discard3: at(3, 'lost', s => s.phase === 'discard' && s.dealNo >= 2),
  cutStarter2: at(2, 'lost', s => s.phase === 'cutStarter' && s.dealer === 1),
  play2: at(2, 'lost', s => s.phase === 'play' && s.turn === 0 && s.played.length >= 3 && s.scores[0] > 30),
  play3: at(3, 'lost', s => s.phase === 'play' && s.turn === 0 && s.played.length >= 4),
  // A card away from 31. `my31`: I hold it. `their31`: the other player's only card that fits makes it, and I play next.
  my31: at(2, 'lost', s => { const v = viewFor(s, 0); return v.pegAction === 'play' && v.playable.some(c => s.count + valueOf(c) === 31) }, 7),
  their31: at(2, 'lost', s => s.phase === 'play' && s.turn === 1 && viewFor(s, 0).hand.length > 0 && viewFor(s, 1).playable.some(c => s.count + valueOf(c) === 31), 5),
  // Seat 0 cannot play: only Can't go. Then seat 0 played last and nobody can go on: only Done for 1.
  cantGo2: at(2, 'lost', s => viewFor(s, 0).pegAction === 'go', 11),
  done2: at(2, 'lost', s => viewFor(s, 0).pegAction === 'last' && s.played.length < 8, 11),
  lastCard2: at(2, 'lost', s => viewFor(s, 0).pegAction === 'last' && s.played.length === 8, 11),
  cantGo3: at(3, 'lost', s => viewFor(s, 0).pegAction === 'go', 5),
  count2: at(2, 'lost', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.claimed.length >= 2, 9),
  count3: at(3, 'warn', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.claimed.length >= 1, 4),
  warn2: at(2, 'warn', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.warned, 9),
  // The computer is about to score its hand, with three combinations or more to score. With `pause` it scores them one by one.
  theirCount2: at(2, 'lost', s => s.phase === 'count' && s.claim?.seat === 1 && s.claim.item === 'hand' && s.claim.claimed.length === 0 && (s.claim.available?.length ?? 0) >= 3, 9),
  // The dealer's own count: the hand just counted (the button names the crib as next), then the crib itself.
  handDone2: at(2, 'lost', s => s.phase === 'reveal' && s.claim?.item === 'hand' && s.claim.seat === 0 && s.dealer === 0, 9),
  crib2: at(2, 'lost', s => s.phase === 'count' && s.claim?.item === 'crib' && s.claim.seat === 0, 9),
  crib3: at(3, 'warn', s => s.phase === 'count' && s.claim?.item === 'crib' && s.claim.seat === 0, 4),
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
  // Four, five and six at the table, with and without pairs. Five in pairs is three seats, two of them shared.
  cut4p: at(4, 'lost', s => s.cuts[1] !== null && s.phase === 'cutForDeal', 7, [0], 121, true),
  cut6: at(6, 'lost', s => s.cuts.filter(c => c !== null).length >= 3 && s.phase === 'cutForDeal'),
  cut5p: at5p('lost', s => s.cuts[1] !== null && s.phase === 'cutForDeal'),
  // Partner deals: "our" crib. Six: seat 0 deals and is dealt four, nothing to throw. Six in pairs, the dealer's partner gets four.
  discard4p: at(4, 'lost', s => s.phase === 'discard' && s.dealer === 2, 7, [0], 121, true),
  discard5: at(5, 'lost', s => s.phase === 'discard' && s.dealer === 2),
  discard6: at(6, 'lost', s => s.phase === 'discard' && s.dealer === 0),
  discard6p: at(6, 'lost', s => s.phase === 'discard' && s.dealer === 1, 7, [0], 121, true),
  discard6pZero: at(6, 'lost', s => s.phase === 'discard' && s.dealer === 3, 7, [0], 121, true),
  discard5p: at5p('lost', s => s.phase === 'discard' && s.dealNo >= 2),
  play4: at(4, 'lost', s => play(s, 5)),
  play4p: at(4, 'lost', s => play(s, 6), 7, [0], 121, true),
  play5: at(5, 'lost', s => play(s, 7)),
  play5p: at5p('lost', s => play(s, 4)),
  play6: at(6, 'lost', s => play(s, 9)),
  play6p: at(6, 'lost', s => play(s, 8), 7, [0], 121, true),
  // Seven steps in the count: six hands and the crib. Then a partner's hand and a partner's crib being counted.
  count6: at(6, 'warn', s => s.phase === 'count' && s.claim?.seat === 0 && s.claim.item === 'hand' && s.claim.claimed.length >= 1, 4),
  count6p: at(6, 'lost', s => s.phase === 'count' && s.claim?.seat === 3 && s.claim.item === 'hand' && s.claim.claimed.length >= 1, 4, [0], 121, true),
  crib4p: at(4, 'lost', s => s.phase === 'count' && s.claim?.seat === 2 && s.claim.item === 'crib', 5, [0], 121, true),
  count5p: at5p('lost', s => s.phase === 'count' && s.claim?.seat === 1 && s.claim.claimed.length >= 1, 4),
  muggins6p: at(6, 'muggins', s => s.phase === 'muggins' && !!s.claim?.pending.includes(0), 3, [0], 121, true),
  reveal6: at(6, 'muggins', s => s.phase === 'reveal' && !!s.claim?.taken.some(t => t.length), 3),
  versus4: versusWith(() => newGame(4), ['rachel', 'richard', 'helena', 'jack']),
  versus4p: versusWith(() => newGame(4, 'lost', 7, 121, true), ['alex', 'jack', 'rachel', 'adam']),
  versus5: versusWith(() => newGame(5), ['simon', 'fox', 'helena', 'owl', 'bear'], 1),
  versus5p: versusWith(() => newTable5p(), ['alex', 'rachel', 'jack', 'adam', 'helena']),
  versus6: versusWith(() => newGame(6), ['alex', 'rachel', 'jack', 'adam', 'simon', 'helena']),
  versus6p: versusWith(() => newGame(6, 'lost', 7, 121, true), ['alex', 'jack', 'simon', 'rachel', 'adam', 'helena']),
  // Nobody here has lines: everybody is shown and nobody speaks.
  versus6quiet: versusWith(() => newGame(6), ['fox', 'owl', 'bear', 'cat', 'penguin', 'heart']),
  over4: overWith(() => newGame(4, 'muggins', 23), ['rachel', 'richard', 'helena', 'jack']),
  over4p: overWith(() => newGame(4, 'lost', 23, 121, true), ['alex', 'jack', 'rachel', 'adam']),
  over4pSkunk: overWith(() => newGame(4, 'lost', 23, 121, true), ['alex', 'jack', 'rachel', 'adam'], 1, 80),
  over5p: overWith(() => newTable5p('lost', 23), ['alex', 'rachel', 'jack', 'adam', 'helena']),
  over6: overWith(() => newGame(6, 'muggins', 23), ['alex', 'rachel', 'jack', 'adam', 'simon', 'helena'], 2),
  over6p: overWith(() => newGame(6, 'lost', 23, 121, true), ['alex', 'jack', 'simon', 'rachel', 'adam', 'helena']),
  over6pSkunk: overWith(() => newGame(6, 'lost', 23, 121, true), ['alex', 'jack', 'simon', 'rachel', 'adam', 'helena'], 4, 55),
  pass4p: () => {
    const state = playUntil(newGame(4, 'lost', 31, 121, true), s => s.phase === 'discard' && s.dealNo >= 2, 31)
    state.seats = state.seats.map(x => ({ ...x, kind: 'human' as const, botLevel: undefined }))
    return { state, mySeats: [0, 1, 2, 3] }
  },
  pass5p: () => {
    const state = playUntil(newTable5p('lost', 31), s => s.phase === 'discard' && s.dealNo >= 2, 31)
    state.seats = state.seats.map(x => ({ ...x, kind: 'human' as const, botLevel: undefined }))
    return { state, mySeats: [0, 1, 2] }
  },
  lost6: () => ({ state: playUntil(newGame(6, 'lost', 17), s => s.phase === 'play' && s.turn === 0 && s.played.length >= 2, 17), mySeats: [0], opts: { mode: 'online', links: ['ok', 'ok', 'ok', 'lost', 'ok', 'ok'], isHost: true } }),
  lost3: () => ({ state: playUntil(newGame(3, 'lost', 17), s => s.phase === 'play' && s.turn === 0 && s.played.length >= 2, 17), mySeats: [0], opts: { mode: 'online', links: ['ok', 'lost', 'ok'], isHost: true } }),
}

/** Six seats of its own for the board gallery (boards of up to six tracks). In pairs seat 0 sits with seat 3, 1 with 4 and 2 with 5. */
export const SIX_SEATS: SeatInfo[] = [
  { id: 'a', name: 'Sam', avatar: 'preset:fox', kind: 'human' },
  { id: 'u', name: 'Sue', avatar: 'preset:owl', kind: 'human' },
  { id: 'j', name: 'Jo', avatar: 'preset:bear', kind: 'bot', botLevel: 'medium' },
  { id: 'k', name: 'Kit', avatar: 'preset:cat', kind: 'bot', botLevel: 'medium' },
  { id: 'n', name: 'Nell', avatar: 'preset:penguin', kind: 'bot', botLevel: 'medium' },
  { id: 'b', name: 'Bea', avatar: 'preset:heart', kind: 'bot', botLevel: 'medium' },
]
