import { useFestive } from '../festive'
import { useState } from 'react'
import { useAppData } from '../../store/store'
import { BoardStyles } from '../board/BoardStyles'
import { Icon, Sheet } from '../kit'
import { go, Page, Segmented, TopBar } from '../screens/parts'
import { nameOr, PlayerFields, useColours } from './fields'
import { freeColour, keepBoard, loadBoard, MAX_PLAYER_NAME, MAX_PLAYERS, newBoard, scores, started, winnerOf, type BoardPlayer, type Target } from './model'
import './scoreboard.css'

/** Choices for the board-only mode. Starts from the last board used. */
export function BoardSetup() {
  const { profile, settings } = useAppData()
  const [last] = useState(loadBoard)
  const [target, setTarget] = useState<Target>(last?.target ?? 121)
  // At Christmas a new board starts as the Christmas one. Any other can still be picked.
  const festive = useFestive()
  const [style, setStyle] = useState(festive ? 'jumper' : last?.style ?? settings.board)
  const [count, setCount] = useState<number>(last?.players.length ?? 2)
  // Always six, so going from 2 players to 5 and back loses nothing.
  const [all, setAll] = useState<BoardPlayer[]>(() => {
    const out: BoardPlayer[] = last ? [...last.players] : [{ name: profile?.name.slice(0, MAX_PLAYER_NAME) ?? '', colour: 'red' }]
    while (out.length < MAX_PLAYERS) out.push({ name: '', colour: freeColour(out) })
    return out
  })
  const [sure, setSure] = useState(false)
  const players = all.slice(0, count)
  const colours = useColours(players)
  const going = last && started(last) && winnerOf(last) === null ? last : null

  /** A colour taken from a hidden player goes back to them as a swap, so no two ever match. */
  const change = (next: BoardPlayer[]) => {
    const rest = all.slice(next.length).map(p => {
      const i = next.findIndex(n => n.colour === p.colour)
      return i < 0 ? p : { ...p, colour: players[i].colour }
    })
    setAll([...next, ...rest])
  }
  const start = () => {
    keepBoard(newBoard({ target, style, players }))
    go('#/board/play')
  }

  return (
    <Page className="is-two">
      <TopBar title="Just the board" back="#/" />
      <p className="dim sb-intro">For a game with real cards. Drag the pegs, or type the points and they move themselves.</p>

      {/* On a wide screen: who is playing on the left, the board to play on and Start on the right. */}
      <div className="cols">
      <div className="col">
      {going && (
        <a className="continue" href="#/board/play">
          <span className="play-dot"><Icon name="play" size={20} /></span>
          <span className="grow">
            <span className="row-title">Carry on</span>
            <span className="small" style={{ opacity: .85 }}>{going.players.map((p, i) => `${nameOr(p, i)} ${scores(going)[i]}`).join(' · ')}</span>
          </span>
          <Icon name="forward" size={20} />
        </a>
      )}

      <Segmented label="Players" value={count} onChange={setCount} options={[2, 3, 4, 5, 6].map(n => ({ value: n, label: String(n) }))} />
      {count >= 4 && <p className="dim small sb-intro">One set of pegs each. Playing in pairs? A pair is one player.</p>}
      <Segmented label="Length" value={target} onChange={setTarget} options={[{ value: 121, label: '121 holes' }, { value: 61, label: '61 holes' }]} />
      <PlayerFields players={players} onChange={change} />
      </div>
      <div className="col">
      <BoardStyles value={style} onChange={setStyle} colours={colours} target={target} />

      <button className="btn primary big wide" onClick={() => (going ? setSure(true) : start())}>{going ? 'Start a new board' : 'Start'}</button>
      <p className="dim small sb-intro">These games are not counted in your stats, because the app does not see the cards.</p>
      </div>
      </div>

      <Sheet open={sure} onClose={() => setSure(false)} title="Start a new board?">
        <div className="stack">
          <p>The pegs on the board now go back to the start.</p>
          <button className="btn wide" onClick={() => setSure(false)}>Keep the old one</button>
          <button className="btn primary wide" onClick={start}>Start again</button>
        </div>
      </Sheet>
    </Page>
  )
}
