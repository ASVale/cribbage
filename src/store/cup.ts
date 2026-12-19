/** The family cup: a one-day tournament of 2-player games. Pure rules plus its own place in storage. */
import { skunkLevel } from '../engine/game'
import type { GameRecord } from '../engine/types'
import { MAX_PLAYER_NAME, scores, winnerOf, type BoardGame } from '../ui/scoreboard/model'

/** id is the phone owner's profile id for the owner, a friend's id for a friend, otherwise 'cup-<n>'. */
export interface CupPlayer { id: string; name: string; avatar: string }
export type CupFormat = 'league' | 'knockout'
export interface CupMatch {
  id: string
  /** 1-based. In a league every group game is round 1 and the final is round 2. */
  round: number
  /** Indexes into players. Null while the place is not decided yet. */
  a: number | null
  b: number | null
  winner: number | null
  /** 0 none, 1 skunk, 2 double skunk. */
  skunk: 0 | 1 | 2
  at: number | null
  /** Knockout: the two earlier matches whose winners meet here. '' for a place filled by a bye at the draw. */
  from?: [string, string]
  final?: true
}
export interface Cup {
  v: 1
  id: string
  format: CupFormat
  target: 121 | 61
  players: CupPlayer[]
  matches: CupMatch[]
  startedAt: number
  finishedAt: number | null
  /** Ids of saved game records already used for a result, and a mark for the last board game used. */
  seen: string[]
  seenBoard: string | null
}

export const MIN_CUP_PLAYERS = 3
export const MAX_CUP_PLAYERS = 8
const MAX_SEEN = 200

export function gameCount(players: number, format: CupFormat): number {
  if (players < 2) return 0
  return format === 'league' ? players * (players - 1) / 2 + 1 : players - 1
}

function shuffled<T>(list: T[], rand: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const blank = (id: string, round: number, a: number | null, b: number | null): CupMatch =>
  ({ id, round, a, b, winner: null, skunk: 0, at: null })

/** Everyone plays everyone (the circle method), then ordered so nobody plays twice in a row where it can be helped. */
function leagueGames(order: number[]): [number, number][] {
  const list: (number | null)[] = order.length % 2 ? [...order, null] : [...order]
  const n = list.length
  const games: [number, number][] = []
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const x = list[i], y = list[n - 1 - i]
      if (x !== null && y !== null) games.push([x, y])
    }
    list.splice(1, 0, list.pop()!)
  }
  const out: [number, number][] = []
  while (games.length) {
    const last = out[out.length - 1]
    const i = last ? games.findIndex(g => !g.includes(last[0]) && !g.includes(last[1])) : 0
    out.push(games.splice(Math.max(0, i), 1)[0])
  }
  return out
}

function knockoutGames(order: number[]): CupMatch[] {
  const n = order.length
  let size = 1
  while (size < n) size *= 2
  const matches: CupMatch[] = []
  const id = () => `g${matches.length + 1}`
  const firstGames = n - size / 2
  for (let i = 0; i < firstGames; i++) matches.push(blank(id(), 1, order[2 * i], order[2 * i + 1]))
  let round = [...matches]
  if (n < size) {
    // Players with a bye go straight into round 2, met by a first-round winner where there is one.
    const byes = order.slice(2 * firstGames)
    const winners = matches.map(m => m.id)
    const second: CupMatch[] = []
    while (byes.length || winners.length) {
      if (byes.length && winners.length) {
        second.push({ ...blank(id(), 2, byes.shift()!, null), from: ['', winners.shift()!] })
      } else if (byes.length) {
        const [x, y] = byes.splice(0, 2)
        second.push(blank(id(), 2, x, y))
      } else {
        const [x, y] = winners.splice(0, 2)
        second.push({ ...blank(id(), 2, null, null), from: [x, y] })
      }
      matches.push(second[second.length - 1])
    }
    round = second
  }
  while (round.length > 1) {
    const next: CupMatch[] = []
    for (let i = 0; i < round.length; i += 2) {
      const m: CupMatch = { ...blank(id(), round[0].round + 1, null, null), from: [round[i].id, round[i + 1].id] }
      matches.push(m)
      next.push(m)
    }
    round = next
  }
  matches[matches.length - 1].final = true
  return matches
}

export function newCup(o: { players: CupPlayer[]; format: CupFormat; target: 121 | 61; now: number; rand?: () => number }): Cup {
  const rand = o.rand ?? Math.random
  const order = shuffled(o.players.map((_, i) => i), rand)
  const matches = o.format === 'league'
    ? leagueGames(order).map(([a, b], i) => blank(`g${i + 1}`, 1, a, b))
    : knockoutGames(order)
  return {
    v: 1, id: `cup-${o.now.toString(36)}`, format: o.format, target: o.target,
    players: o.players.map(p => ({ ...p })), matches,
    startedAt: o.now, finishedAt: null, seen: [], seenBoard: null,
  }
}

/** The first game ready to play: both players known and no result yet. */
export function nextMatch(cup: Cup): CupMatch | null {
  return cup.matches.find(m => m.a !== null && m.b !== null && m.winner === null) ?? null
}

/** The position of each player in the draw: the order they first appear in the fixtures. */
function drawOrder(cup: Cup): number[] {
  const pos: number[] = cup.players.map(() => Infinity)
  let n = 0
  for (const m of cup.matches) for (const p of [m.a, m.b]) if (p !== null && pos[p] === Infinity) pos[p] = n++
  return pos
}

const pointsFor = (skunk: 0 | 1 | 2) => 2 + skunk

/** The league table, best first. Only group games count; the final decides the cup. */
export function standings(cup: Cup): { player: number; played: number; won: number; points: number }[] {
  const rows = cup.players.map((_, player) => ({ player, played: 0, won: 0, points: 0 }))
  const group = cup.matches.filter(m => !m.final || cup.format === 'knockout')
  for (const m of group) {
    if (m.winner === null || m.a === null || m.b === null) continue
    rows[m.a].played++
    rows[m.b].played++
    rows[m.winner].won++
    rows[m.winner].points += pointsFor(m.skunk)
  }
  const draw = drawOrder(cup)
  const level = (x: typeof rows[number], y: typeof rows[number]) => x.points === y.points && x.won === y.won
  const beat = (x: number, y: number) => group.some(m => m.winner === x && (m.a === y || m.b === y))
  return [...rows].sort((x, y) => {
    if (x.points !== y.points) return y.points - x.points
    if (x.won !== y.won) return y.won - x.won
    if (rows.filter(r => level(r, x)).length === 2) {
      if (beat(x.player, y.player)) return -1
      if (beat(y.player, x.player)) return 1
    }
    return draw[x.player] - draw[y.player]
  })
}

export function champion(cup: Cup): number | null {
  return cup.matches.find(m => m.final)?.winner ?? null
}

/** Ids of the games that would be undone if this result were cleared. */
export function dependents(cup: Cup, matchId: string): string[] {
  const m = cup.matches.find(x => x.id === matchId)
  if (!m) return []
  if (cup.format === 'league') return m.final ? [] : cup.matches.filter(x => x.final).map(x => x.id)
  const out: string[] = []
  const walk = (id: string) => {
    for (const d of cup.matches) if (d.from?.includes(id)) { out.push(d.id); walk(d.id) }
  }
  walk(matchId)
  return out
}

export function clearResult(cup: Cup, matchId: string): Cup {
  const at = cup.matches.findIndex(m => m.id === matchId)
  if (at < 0) return cup
  let matches = cup.matches.map(m => ({ ...m }))
  const wipe = (m: CupMatch) => { m.winner = null; m.skunk = 0; m.at = null }
  wipe(matches[at])
  if (cup.format === 'league') {
    if (!matches[at].final) matches = matches.filter(m => !m.final)
  } else {
    const undo = (id: string) => {
      for (const d of matches) {
        if (!d.from?.includes(id)) continue
        if (d.from[0] === id) d.a = null
        if (d.from[1] === id) d.b = null
        wipe(d)
        undo(d.id)
      }
    }
    undo(matchId)
  }
  return { ...cup, matches, finishedAt: null }
}

export function setResult(cup: Cup, matchId: string, winner: number, skunk: 0 | 1 | 2, at: number): Cup {
  const old = cup.matches.find(m => m.id === matchId)
  if (!old || old.a === null || old.b === null || (winner !== old.a && winner !== old.b) || ![0, 1, 2].includes(skunk)) return cup
  const base = old.winner === null ? cup : clearResult(cup, matchId)
  let matches = base.matches.map(m => m.id === matchId ? { ...m, winner, skunk, at } : m)
  const done = matches.find(m => m.id === matchId)!
  if (cup.format === 'league') {
    if (!done.final && !matches.some(m => m.final) && matches.every(m => m.winner !== null)) {
      const top = standings({ ...base, matches })
      matches = [...matches, { ...blank(`g${matches.length + 1}`, 2, top[0].player, top[1].player), final: true }]
    }
  } else {
    matches = matches.map(m => {
      if (!m.from?.includes(matchId)) return m
      return { ...m, a: m.from[0] === matchId ? winner : m.a, b: m.from[1] === matchId ? winner : m.b }
    })
  }
  return { ...base, matches, finishedAt: done.final ? at : base.finishedAt }
}

// ---- Picking up results from games played on this phone

const norm = (s: string) => s.trim().slice(0, MAX_PLAYER_NAME).toLowerCase()

function openMatch(cup: Cup, x: number, y: number): CupMatch | null {
  if (x < 0 || y < 0 || x === y) return null
  return cup.matches.find(m => m.winner === null && m.a !== null && m.b !== null
    && ((m.a === x && m.b === y) || (m.a === y && m.b === x))) ?? null
}

/** A saved game between two of the cup's players, for a game they still have to play. */
export function matchFromRecord(cup: Cup, record: GameRecord): { matchId: string; winner: number; skunk: 0 | 1 | 2 } | null {
  if (cup.finishedAt !== null || record.seats.length !== 2 || record.config.pairs || record.seats.some(s => s.kind !== 'human' || s.mate)) return null
  if (!(record.endedAt >= cup.startedAt) || cup.seen.includes(record.id)) return null
  if (record.winner !== 0 && record.winner !== 1) return null
  const who = record.seats.map(s => {
    const byId = cup.players.findIndex(p => p.id === s.id)
    return byId >= 0 ? byId : cup.players.findIndex(p => norm(p.name) === norm(s.name))
  })
  const m = openMatch(cup, who[0], who[1])
  if (!m) return null
  const loser = 1 - record.winner
  const skunk = record.skunks[loser]
  return { matchId: m.id, winner: who[record.winner], skunk: skunk === 1 || skunk === 2 ? skunk : 0 }
}

/** A finished 2-player game on the board-only screen between two of the cup's players. Each finished board counts once. */
export function matchFromBoard(cup: Cup, board: BoardGame): { matchId: string; winner: number; skunk: 0 | 1 | 2; mark: string } | null {
  if (cup.finishedAt !== null || board.players.length !== 2) return null
  const w = winnerOf(board)
  if (w === null) return null
  const totals = scores(board)
  const mark = `${board.players.map(p => norm(p.name)).join('|')}|${totals.join('-')}|${board.past.length}`
  if (mark === cup.seenBoard) return null
  const who = board.players.map(p => cup.players.findIndex(c => norm(c.name) === norm(p.name)))
  const m = openMatch(cup, who[0], who[1])
  if (!m) return null
  return { matchId: m.id, winner: who[w], skunk: skunkLevel(totals[1 - w], board.target), mark }
}

/** Notes a saved game as used, so it is never counted twice. */
export function markSeen(cup: Cup, recordId: string): Cup {
  return { ...cup, seen: [...cup.seen, recordId].slice(-MAX_SEEN) }
}

// ---- Kept on this phone

const KEY = 'cribbage.cup.v1'

const isStr = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max
const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

export function parseCup(text: string | null): Cup | null {
  if (!text) return null
  try {
    const c = JSON.parse(text) as Cup
    if (!c || typeof c !== 'object' || c.v !== 1 || !isStr(c.id, 64)) return null
    if ((c.format !== 'league' && c.format !== 'knockout') || (c.target !== 121 && c.target !== 61)) return null
    if (!isTime(c.startedAt) || (c.finishedAt !== null && !isTime(c.finishedAt))) return null
    if (!Array.isArray(c.seen) || c.seen.length > MAX_SEEN || !c.seen.every(s => isStr(s, 200))) return null
    if (c.seenBoard !== null && !isStr(c.seenBoard, 400)) return null
    const ps = c.players
    if (!Array.isArray(ps) || ps.length < MIN_CUP_PLAYERS || ps.length > MAX_CUP_PLAYERS) return null
    if (!ps.every(p => p && isStr(p.id, 64) && isStr(p.name, 32) && p.name.trim().length > 0 && isStr(p.avatar, 200_000))) return null
    if (new Set(ps.map(p => p.id)).size !== ps.length) return null
    const n = ps.length
    const seat = (x: unknown) => x === null || (Number.isInteger(x) && (x as number) >= 0 && (x as number) < n)
    const ms = c.matches
    if (!Array.isArray(ms) || ms.length === 0 || ms.length > gameCount(n, 'league')) return null
    const ok = ms.every(m => m && isStr(m.id, 16) && Number.isInteger(m.round) && m.round >= 1 && m.round <= 4
      && seat(m.a) && seat(m.b) && (m.winner === null || (m.winner !== undefined && (m.winner === m.a || m.winner === m.b) && m.a !== null && m.b !== null))
      && (m.skunk === 0 || m.skunk === 1 || m.skunk === 2) && (m.at === null || isTime(m.at))
      && (m.from === undefined || (Array.isArray(m.from) && m.from.length === 2 && m.from.every(f => isStr(f, 16))))
      && (m.final === undefined || m.final === true))
    if (!ok || new Set(ms.map(m => m.id)).size !== ms.length || ms.filter(m => m.final).length > 1) return null
    return c
  } catch {
    return null
  }
}

export function loadCup(): Cup | null {
  try { return parseCup(localStorage.getItem(KEY)) } catch { return null }
}
export function keepCup(cup: Cup) {
  try { localStorage.setItem(KEY, JSON.stringify(cup)) } catch { /* storage is full or off: the cup still works until the app closes */ }
}
export function dropCup() {
  try { localStorage.removeItem(KEY) } catch { /* nothing to drop */ }
}
