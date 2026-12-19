import { useFestive } from '../festive'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { skunkLevel } from '../../engine/game'
import { useAppData } from '../../store/store'
import { prefersReduced, type Move } from '../board/Board'
import { BoardStyles } from '../board/BoardStyles'
import { buzz, hush, play, speak } from '../feedback'
import { alexPlays, MomentLayer } from '../game/Moments'
import { sayable, voiceOf, VOICE_STYLE, WIN_LINES } from '../game/voices'
import { beanHatOn } from '../kit/decor'
import { Avatar, Icon, Sheet } from '../kit'
import { go } from '../screens/parts'
import { useWakeLock } from '../wakeLock'
import { faceFor, nameOr, PlayerFields, useColours } from './fields'
import { addPoints, keepBoard, loadBoard, newBoard, placePeg, scores, setTotal, started, undo, winnerOf, type BoardGame } from './model'
import { Pad } from './Pad'
import { Stage } from './Stage'
import '../game/game.css'
import './scoreboard.css'

/** The pegging board on its own, filling the screen, for a game with real cards. */
export function PlayBoard() {
  const [first] = useState(loadBoard)
  useEffect(() => { if (!first) go('#/board') }, [first])
  return first && <Playing first={first} />
}

function Playing({ first }: { first: BoardGame }) {
  const { profile, friends, settings } = useAppData()
  const [game, setGame] = useState(first)
  const [moves, setMoves] = useState<Move[]>([])
  const [pad, setPad] = useState<number | null>(null)
  const [custom, setCustom] = useState(false)
  const [rain, setRain] = useState(false)
  const [say, setSay] = useState('')
  const colours = useColours(game.players)
  const points = scores(game)
  const winner = winnerOf(game)
  const names = game.players.map(nameOr)
  const festive = useFestive()
  const faces = names.map(n => faceFor(n, profile, friends))
  // Beans fall for Alex only while his picture wears the bean hat. In a Santa hat or a crown it is snow or confetti.
  const beans = alexPlays(names.map(name => ({ name }))) && beanHatOn(faces)
  const fall = useMemo(() => ({ kind: 'win' as const, beans, ...(festive ? { fall: 'snow' as const } : {}) }), [beans, festive])
  const speed = prefersReduced() ? 0 : settings.speed === 'fast' ? 0.5 : 1
  useWakeLock(winner === null)
  useEffect(() => hush, [])
  const rainDone = useCallback(() => setRain(false), [])

  /** Shows and keeps a new position. `glide` slides the pegs there; a dragged peg is already in place. */
  const change = (next: BoardGame, glide = true) => {
    if (next === game) return
    setGame(next)
    keepBoard(next)
    // Only a name, a colour or the board changed: the pegs stay where they are.
    if (next.pegs === game.pegs) return
    const mv: Move[] = []
    if (glide && speed > 0) next.pegs.forEach((p, seat) => ([0, 1] as const).forEach(peg => {
      const from = game.pegs[seat][peg]
      if (p[peg] !== from) mv.push({ seat, peg, from, to: p[peg], delay: 0 })
    }))
    setMoves(mv)
    const now = scores(next)
    const who = now.findIndex((s, i) => s !== points[i])
    if (who >= 0) setSay(`${names[who]} is on ${now[who]}`)
    const won = winnerOf(next)
    if (won !== null && winner === null) {
      play('win')
      buzz('heavy')
      setRain(true)
      setSay(`${names[won]} wins`)
      const voice = voiceOf({ id: '', kind: 'human', ...faces[won] })
      if (voice) speak(sayable(WIN_LINES[voice][0], beanHatOn([faces[won]])), VOICE_STYLE[voice])
    } else if (won === null) {
      setRain(false)
      hush()
    }
  }
  const drop = (seat: number, peg: 0 | 1, to: number) => {
    const next = placePeg(game, seat, peg, to)
    play(next === game && to !== game.pegs[seat][peg] ? 'bad' : 'peg')
    change(next, false)
  }
  const skunk = winner === null ? 0 : Math.max(0, ...points.map((s, i) => (i === winner ? 0 : skunkLevel(s, game.target))))

  return (
    <div className="gs sb" data-scores={points.join()}>
      <header className="sb-top">
        <button type="button" className="icon-btn" onClick={() => go('#/')} aria-label="Home"><Icon name="back" /></button>
        <p className="sb-hint">{started(game) ? `First to ${game.target}` : 'Drag a peg, tap +1 or +2, or tap a name to type points'}</p>
        <button type="button" className="icon-btn" disabled={!started(game)} onClick={() => { play('tap'); change(undo(game)) }} aria-label="Undo">
          <Icon name="undo" />
        </button>
        <button type="button" className="icon-btn" onClick={() => setCustom(true)} aria-label="Customise"><Icon name="palette" /></button>
      </header>

      <Stage game={game} colours={colours} names={names} moves={moves} speed={speed} skunks={skunk} locked={winner !== null} onDrop={drop} />

      {winner === null ? (
        <div className={`sb-players${names.length > 3 ? ' many' : ''}`} data-n={names.length}>
          {names.map((n, i) => (
            <div key={i} className="sb-seat" style={{ ['--c' as string]: colours[i] }}>
              <button type="button" className="sb-player" onClick={() => { play('tap'); setPad(i) }}
                aria-label={`${n}, ${points[i]} points. Type points`}>
                <span className="sb-name"><Avatar profile={faces[i]} size={names.length > 3 ? 20 : 26} ring={colours[i]} /><span>{n}</span></span>
                <b className="num">{points[i]}</b>
                <span className="sb-to-go">{game.target - points[i]} to go</span>
              </button>
              <div className="sb-quick">
                {([1, 2] as const).map(k => (
                  <button key={k} type="button" className="sb-add" aria-label={`Add ${k} for ${n}`} onClick={() => { play('tap'); change(addPoints(game, i, k)) }}>+{k}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <section className="sb-result">
          <div className="row">
            <Avatar profile={faces[winner]} size={60} ring={colours[winner]} mood="gg" />
            <div className="grow">
              <h1>{names[winner]} wins</h1>
              <p className="num">{names.map((n, i) => `${n} ${points[i]}`).join(' · ')}</p>
            </div>
            {skunk > 0 && <span className="skunk-badge">{skunk === 2 ? 'Double skunk' : 'Skunk'}</span>}
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={() => change(undo(game))}>Not yet, undo</button>
            <button type="button" className="btn primary grow" onClick={() => change(newBoard(game))}>Play again</button>
          </div>
        </section>
      )}

      <MomentLayer moment={rain ? fall : null} onDone={rainDone} />
      <div className="visually-hidden" aria-live="polite">{say}</div>
      <Pad open={pad !== null} name={pad === null ? '' : names[pad]} score={pad === null ? 0 : points[pad]} target={game.target} onClose={() => setPad(null)}
        onAdd={n => { setPad(null); change(addPoints(game, pad!, n)) }} onSet={n => { setPad(null); change(setTotal(game, pad!, n)) }} />
      <Sheet open={custom} onClose={() => setCustom(false)} title="Customise">
        <div className="stack">
          <BoardStyles value={game.style} onChange={style => change({ ...game, style })} colours={colours} target={game.target} />
          <PlayerFields players={game.players} onChange={players => change({ ...game, players })} />
          <button type="button" className="btn wide" onClick={() => go('#/board')}>Change length or number of players</button>
        </div>
      </Sheet>
    </div>
  )
}
