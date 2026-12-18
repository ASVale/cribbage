// Measures how strong each family opponent is, by playing it against a fixed yardstick: the plain hard computer player.
// The ladder in src/ai/family.ts must come out in order, weakest first. Re-run after changing any opponent's style.
// Run: npx tsx scripts/ladder.ts [games per opponent, default 2000] [ids, comma separated]
import { chooseAction } from '../src/ai/bot'
import { LADDER, BOSS_ID, GUEST_ID, opponentSeat, headStart, type OpponentId } from '../src/ai/family'
import { createGame, reduce, viewFor, waitingFor } from '../src/engine/game'
import { mulberry32 } from '../src/engine/rng'
import type { GameConfig, SeatInfo } from '../src/engine/types'

const YARDSTICK: SeatInfo = { id: 'yard', name: 'Hard', avatar: 'preset:bot-hard', kind: 'bot', botLevel: 'hard' }

/** Plays one game between two computer seats. Returns the winner's seat and both scores. */
export function playOut(seats: SeatInfo[], config: GameConfig, seed: number, start = headStart(seats)) {
  const r = mulberry32(seed * 104729 + 7)
  let s = createGame(config, seats, seed, { now: 0, start })
  for (let step = 0; s.phase !== 'gameOver'; step++) {
    if (step > 20000) throw new Error('did not finish')
    const seat = waitingFor(s)[0]
    const a = chooseAction(viewFor(s, seat), seats[seat].botLevel ?? 'medium', r)
    if (!a) throw new Error(`no action in ${s.phase}`)
    const res = reduce(s, seat, a)
    if (!res.ok) throw new Error(`${s.phase} ${JSON.stringify(a)}: ${res.error}`)
    s = res.state
  }
  return { winner: s.winner!, scores: s.scores }
}

/** The yardstick's share of wins against `other`, over `games` games, in per cent. Seats swap every game. */
export function yardstickWins(other: SeatInfo, games: number, config: GameConfig, from = 1, lead?: number): number {
  let wins = 0
  for (let g = 0; g < games; g++) {
    const first = g % 2 === 0
    // `lead` tries a head start other than the one in family.ts.
    const { winner } = playOut(first ? [YARDSTICK, other] : [other, YARDSTICK], config, from + g, lead === undefined ? undefined : first ? [0, lead] : [lead, 0])
    if ((winner === 0) === first) wins++
  }
  return wins / games * 100
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/ladder.ts')) {
  const games = Number(process.argv[2] ?? 2000)
  const ids = (process.argv[3]?.split(',') ?? [...LADDER, BOSS_ID, GUEST_ID]) as OpponentId[]
  const plain = (level: 'easy' | 'medium' | 'hard'): SeatInfo => ({ id: level, name: level, avatar: `preset:bot-${level}`, kind: 'bot', botLevel: level })
  const rows: [string, SeatInfo, GameConfig][] = [
    ...(process.argv[3] ? [] : (['easy', 'medium', 'hard'] as const).map((l): [string, SeatInfo, GameConfig] => [`computer, ${l}`, plain(l), { players: 2, target: 121, scoring: 'warn' }])),
    ...ids.map((id): [string, SeatInfo, GameConfig] => [id, opponentSeat(id), { players: 2, target: 121, scoring: id === BOSS_ID ? 'muggins' : 'warn' }]),
  ]
  console.log(`A hard computer player against each, ${games} games to 121. Lower means the opponent is harder. About +/- ${(100 / Math.sqrt(games)).toFixed(1)} either way.`)
  for (const [name, seat, config] of rows) {
    const t = Date.now()
    const w = yardstickWins(seat, games, config)
    console.log(`${name.padEnd(18)} yardstick wins ${w.toFixed(1)} %   (${((Date.now() - t) / 1000).toFixed(0)} s)`)
  }
}
