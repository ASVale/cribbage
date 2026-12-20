import { opponentOf, SKUNKS_ID } from '../ai/family'
import { sameSide } from '../engine/sides'
import type { GameRecord } from '../engine/types'
import type { SkunkProgress } from './types'

/**
 * What happens to a player who is skunked twice over. Pure: the store applies it to each finished game.
 * The whole thing is a surprise: keep it out of the help, the badge list and the README.
 */
export const NO_SKUNKS: SkunkProgress = { stunk: null, visits: 0, beaten: null, smelly: 0, scene: null }
/** Games somebody smells for after wearing it home. */
export const SMELLY_GAMES = 3

/** The owner of this record played against Cam and Bert in it. */
export const againstSkunks = (r: GameRecord) =>
  r.seats.some((s, i) => !sameSide(r.config, i, r.mySeat) && opponentOf(s)?.id === SKUNKS_ID)

/** After a finished game. A double skunk locks the player in; beating the pair lets them out; losing to them does not. */
export function afterGame(s: SkunkProgress, r: GameRecord): SkunkProgress {
  if (r.mode === 'daily') return s
  const won = sameSide(r.config, r.winner, r.mySeat)
  if (s.stunk) {
    // Only a game against the two of them counts while locked in.
    if (!againstSkunks(r)) return s
    return won
      ? { ...s, stunk: null, smelly: 0, beaten: s.beaten ?? r.endedAt, scene: s.beaten === null ? 'win' : 'winAgain' }
      : { ...s, stunk: { at: s.stunk.at, score: s.stunk.score, wear: s.stunk.wear, tries: s.stunk.tries + 1, ...(r.skunks[r.mySeat] > 0 && { skunked: true as const }) }, scene: 'lose' }
  }
  const smelly = Math.max(0, s.smelly - 1)
  if (r.skunks[r.mySeat] === 2) {
    const visits = s.visits + 1
    // Wearing it home is for the second time on, and not for somebody who still smells from the last time.
    return { ...s, smelly: 0, visits, scene: visits === 1 ? 'first' : 'again', stunk: { at: r.endedAt, score: r.scores[r.mySeat], tries: 0, wear: visits > 1 && s.smelly === 0 } }
  }
  return smelly === s.smelly ? s : { ...s, smelly }
}

const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0)
const when = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 4e12 ? v : null)
const SCENES = ['first', 'again', 'lose', 'win', 'winAgain'] as const

/** Read back from storage or a backup. Like badges: extra, so anything not understood is left out rather than refused. */
export function readSkunks(v: unknown): SkunkProgress {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const k = (typeof o.stunk === 'object' && o.stunk !== null ? o.stunk : {}) as Record<string, unknown>
  const at = when(k.at)
  const scene = SCENES.find(x => x === o.scene) ?? null
  const stunk = at === null ? null : { at, score: count(k.score, 60), tries: count(k.tries, 10_000), wear: k.wear === true, ...(k.skunked === true && { skunked: true as const }) }
  const inside = scene === 'first' || scene === 'again' || scene === 'lose'
  return {
    stunk, visits: Math.max(count(o.visits, 100_000), stunk ? 1 : 0), beaten: when(o.beaten), smelly: count(o.smelly, SMELLY_GAMES),
    // A scene that does not go with the rest is dropped, so nobody is shown a lock that is not there.
    scene: scene !== null && inside === (stunk !== null) ? scene : null,
  }
}
