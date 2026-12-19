/** Board-only mode: the cards are real, the phone is just the pegging board. Pure rules, no drawing. */
import type { Settings } from '../../store/types'

export type Pegs = [number, number]
export type Target = 121 | 61
export type BoardStyle = Settings['board']

export const PEG_COLOURS = {
  red: '#e5534b', blue: '#4f9cf0', gold: '#f0b23e', green: '#62c25c', purple: '#a673ea', pink: '#f283b6', teal: '#2fbcae', white: '#f4f1ec',
} as const
export type PegColour = keyof typeof PEG_COLOURS
export const COLOUR_KEYS = Object.keys(PEG_COLOURS) as PegColour[]
/** Colours given to new players in turn: the app's red, blue and amber first, then the three that stay apart from them. */
export const START_COLOURS: readonly PegColour[] = ['red', 'blue', 'gold', 'purple', 'teal', 'white']
/** Most players on one board: a player here is one set of pegs, so a pair sets up as one. */
export const MAX_PLAYERS = 6
/** A colour nobody in `taken` has, in the order new players get them. */
export const freeColour = (taken: { colour: PegColour }[]): PegColour =>
  [...START_COLOURS, ...COLOUR_KEYS].find(c => !taken.some(p => p.colour === c))!

export interface BoardPlayer { name: string; colour: PegColour }

export interface BoardGame {
  v: 1
  target: Target
  style: BoardStyle
  players: BoardPlayer[]
  /** Two pegs each. The score is whichever is further on. */
  pegs: Pegs[]
  /** Earlier positions, newest last. */
  past: Pegs[][]
}

const MAX_PAST = 300
export const MAX_PLAYER_NAME = 14
export const BOARD_STYLES = ['walnut', 'maple', 'cherry', 'slate', 'ocean', 'beans', 'jumper'] as const satisfies readonly BoardStyle[]

export const scoreOf = (p: Pegs) => Math.max(p[0], p[1])
export const scores = (g: BoardGame) => g.pegs.map(scoreOf)
export const started = (g: BoardGame) => g.past.length > 0

/** The seat that has reached the end, or null while the game is on. */
export function winnerOf(g: BoardGame): number | null {
  const i = g.pegs.findIndex(p => scoreOf(p) >= g.target)
  return i < 0 ? null : i
}

export function newBoard(o: { target: Target; style: BoardStyle; players: BoardPlayer[] }): BoardGame {
  return { v: 1, target: o.target, style: o.style, players: o.players.map(p => ({ ...p })), pegs: o.players.map(() => [0, 0] as Pegs), past: [] }
}

function moved(g: BoardGame, seat: number, pegs: Pegs): BoardGame {
  if (pegs[0] === g.pegs[seat][0] && pegs[1] === g.pegs[seat][1]) return g
  return { ...g, pegs: g.pegs.map((p, i) => (i === seat ? pegs : p)), past: [...g.past, g.pegs].slice(-MAX_PAST) }
}

/**
 * Puts a player on a total. Going up, the back peg jumps past the front one, as on a real board. Going down (a
 * correction), the front peg comes back, and the back one too if it would be in front or in the same hole.
 */
export function setTotal(g: BoardGame, seat: number, total: number): BoardGame {
  const to = Math.max(0, Math.min(g.target, Math.round(total)))
  const cur = g.pegs[seat]
  const back = cur[0] <= cur[1] ? 0 : 1, front = back === 0 ? 1 : 0
  const next: Pegs = [...cur]
  if (to === cur[front]) return g
  if (to > cur[front]) next[back] = to
  else {
    next[front] = to
    if (next[back] >= to) next[back] = Math.max(0, to - 1)
  }
  return moved(g, seat, next)
}

export function addPoints(g: BoardGame, seat: number, points: number): BoardGame {
  if (winnerOf(g) !== null || !(points > 0)) return g
  return setTotal(g, seat, scoreOf(g.pegs[seat]) + points)
}

/** A peg dragged to a hole. Two pegs of one player cannot share a hole, except at the start. */
export function placePeg(g: BoardGame, seat: number, peg: 0 | 1, to: number): BoardGame {
  const hole = Math.max(0, Math.min(g.target, Math.round(to)))
  if (hole > 0 && g.pegs[seat][peg === 0 ? 1 : 0] === hole) return g
  const next: Pegs = [...g.pegs[seat]]
  next[peg] = hole
  return moved(g, seat, next)
}

export function undo(g: BoardGame): BoardGame {
  const pegs = g.past[g.past.length - 1]
  return pegs ? { ...g, pegs, past: g.past.slice(0, -1) } : g
}

// ---- Kept on this phone, so closing the app does not lose the score

const KEY = 'cribbage.board.v1'

export function parseBoard(text: string | null): BoardGame | null {
  if (!text) return null
  try {
    const g = JSON.parse(text) as BoardGame
    const n = g.players.length
    const goodPegs = (p: unknown) => Array.isArray(p) && p.length === n
      && p.every(x => Array.isArray(x) && x.length === 2 && x.every(s => Number.isInteger(s) && s >= 0 && s <= g.target))
    const ok = g.v === 1 && (g.target === 121 || g.target === 61) && Number.isInteger(n) && n >= 2 && n <= MAX_PLAYERS
      && (BOARD_STYLES as readonly string[]).includes(g.style)
      && g.players.every(p => typeof p.name === 'string' && p.name.length <= MAX_PLAYER_NAME && COLOUR_KEYS.includes(p.colour))
      && goodPegs(g.pegs) && Array.isArray(g.past) && g.past.length <= MAX_PAST && g.past.every(goodPegs)
    return ok ? g : null
  } catch {
    return null
  }
}

export function loadBoard(): BoardGame | null {
  try { return parseBoard(localStorage.getItem(KEY)) } catch { return null }
}
export function keepBoard(g: BoardGame) {
  try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* storage is full or off: the board still works until the app closes */ }
}
