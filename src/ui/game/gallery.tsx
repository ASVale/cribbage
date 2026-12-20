/** Development gallery: cards, boards and game fixtures. Open /src/ui/game/gallery.html?f=<name> with the dev server. Not part of the build. */
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito'
import '../tokens.css'
import { handCombos, pegCombos } from '../../engine/score'
import { seatTable } from '../../engine/table'
import { createLocalSession } from '../../net/session'
import { updateSettings, useAppData } from '../../store/store'
import type { Settings } from '../../store/types'
import { Board } from '../board/Board'
import { PlayingCard } from '../cards/PlayingCard'
import { FIXTURES, fixtureSession, SEATS, SIX_SEATS } from './fixtures'
import { GameScreen } from './GameScreen'
import { keepMomentsUp } from './Moments'
import { ShufflePanel } from './ShufflePanel'

const params = new URLSearchParams(location.search)
const f = params.get('f') ?? 'index'
if (params.get('fast')) updateSettings({ speed: 'fast' })
// `stay=1`: the versus screen and the perfect hand stay until tapped, so tests do not race their timers.
if (params.get('stay')) keepMomentsUp(true)
if (params.get('board')) updateSettings({ board: params.get('board') as Settings['board'] })
if (params.get('four')) updateSettings({ fourColour: params.get('four') === '1' })
if (params.get('family')) updateSettings({ familyDeck: params.get('family') === '1' })
if (params.get('shuffle')) updateSettings({ shuffleStyle: params.get('shuffle') as Settings['shuffleStyle'] })
if (params.get('crib')) updateSettings({ cribName: params.get('crib') === 'box' ? 'box' : 'crib' })
if (params.get('cut')) updateSettings({ cutStyle: params.get('cut') as Settings['cutStyle'] })

function Cards() {
  const { settings } = useAppData()
  const [sel, setSel] = useState<number[]>([])
  return (
    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 16, overflow: 'auto', height: '100%' }}>
      <label className="row"><input type="checkbox" checked={settings.fourColour} onChange={e => updateSettings({ fourColour: e.target.checked })} /> Four colours</label>
      <label className="row"><input type="checkbox" checked={settings.familyDeck} onChange={e => updateSettings({ familyDeck: e.target.checked })} /> Family deck</label>
      {params.get('court') && [Number(params.get('court')), 104, 72, 50].map(w => (
        <div key={w} data-court={w} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {[10, 11, 12].flatMap(r => [1, 3, 0, 2].map(s => s * 13 + r)).map(c => <PlayingCard key={c} card={c} width={w} />)}
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {[0, 4, 8, 9, 10, 11, 12, 13 + 6, 26 + 10, 39 + 11, 39 + 12].map(c => <PlayingCard key={c} card={c} width={104} />)}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <PlayingCard card={null} width={80} back="green" />
        <PlayingCard card={null} width={80} back="red" />
        <PlayingCard card={null} width={80} back="blue" />
        <PlayingCard card={5} width={80} dim />
        <PlayingCard card={18} width={80} badge="+2" />
      </div>
      {[0, 1, 2, 3].map(suit => (
        <div key={suit} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {Array.from({ length: 13 }, (_, r) => suit * 13 + r).map(c => (
            <PlayingCard key={c} card={c} width={52} selected={sel.includes(c)} onTap={() => setSel(s => s.includes(c) ? s.filter(x => x !== c) : [...s, c])} />
          ))}
        </div>
      ))}
    </div>
  )
}

function Boards() {
  const [s, setS] = useState({ scores: [0, 0, 0], prev: [0, 0, 0] })
  const add = (seat: number, n: number) => setS(x => {
    const scores = [...x.scores], prev = [...x.prev]
    prev[seat] = scores[seat]
    scores[seat] = Math.min(121, scores[seat] + n)
    return { scores, prev }
  })
  return (
    <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <Board scores={s.scores} prevScores={s.prev} seats={SEATS} target={121} theme="walnut" />
      <div className="row">
        {[0, 1, 2].map(i => <button key={i} className="btn" data-add={i} onClick={() => add(i, 3 + i * 4)}>+{3 + i * 4} P{i}</button>)}
      </div>
      <Board scores={[45, 92]} prevScores={[38, 80]} seats={SEATS.slice(0, 2)} target={121} theme="maple" />
      <Board scores={[88, 120, 91]} prevScores={[80, 116, 85]} seats={SEATS} target={121} theme="slate" />
      <Board scores={[22, 61]} prevScores={[14, 55]} seats={SEATS.slice(0, 2)} target={61} theme="walnut" />
      <Board scores={[12, 30, 44]} prevScores={[6, 28, 40]} seats={SEATS} target={61} theme="maple" />
      <Board scores={[88, 120, 91, 14]} prevScores={[80, 116, 85, 10]} seats={SIX_SEATS.slice(0, 4)} target={121} theme="walnut" />
      <Board scores={[88, 120, 91, 14, 57]} prevScores={[80, 116, 85, 10, 50]} seats={SIX_SEATS.slice(0, 5)} target={121} theme="walnut" />
      <Board scores={[88, 120, 91, 14, 57, 103]} prevScores={[80, 116, 85, 10, 50, 99]} seats={SIX_SEATS} target={121} theme="walnut" />
      <Board scores={[88, 120, 91, 88, 120, 91]} prevScores={[80, 116, 85, 80, 116, 85]} seats={SIX_SEATS} target={121} theme="maple" pairs />
      <Board scores={[12, 30, 44, 8, 51, 23]} prevScores={[6, 28, 40, 2, 48, 20]} seats={SIX_SEATS} target={61} theme="slate" />
    </div>
  )
}

function Index() {
  return (
    <div style={{ padding: 16, overflow: 'auto', height: '100%' }}>
      <h1>Gallery</h1>
      <ul>
        <li><a href="?f=cards">cards</a></li>
        <li><a href="?f=boards">boards</a></li>
        <li><a href="?f=live2">live 2 players vs bot</a> · <a href="?f=live3">live 3</a> · <a href="?f=livepp">pass and play</a></li>
        <li>{['live4', 'live4p', 'live5', 'live5p', 'live6', 'live6p'].map(x => <a key={x} href={`?f=${x}`} style={{ marginRight: 10 }}>{x}</a>)}</li>
        {Object.keys(FIXTURES).map(k => <li key={k}><a href={`?f=${k}`}>{k}</a></li>)}
      </ul>
    </div>
  )
}

function Game() {
  const [session] = useState(() => {
    const pause = params.get('pause') ? Number(params.get('pause')) : undefined
    if (f.startsWith('live')) {
      // live2 to live6 against the computer, live4p, live5p and live6p in pairs, livepp two on one phone.
      const m = /^live(\d)(p?)$/.exec(f)
      const people = m ? Number(m[1]) : 2
      const pp = f === 'livepp'
      const all = SEATS.slice(0, people).map((x, i) => (i === 0 || pp ? { ...x, kind: 'human' as const } : { ...x, kind: 'bot' as const, botLevel: 'medium' as const }))
      const scoring = (params.get('scoring') ?? 'lost') as 'lost'
      const table = seatTable({ target: params.get('short') ? 61 : 121, scoring, pairs: m?.[2] === 'p' }, all)
      return createLocalSession({
        mode: pp ? 'local' : 'bot', config: table.config, seats: table.seats,
        mySeats: pp ? [0, 1] : [0], onRecord: () => {}, ...(pause !== undefined ? { botPause: () => pause } : {}),
      } as Parameters<typeof createLocalSession>[0])
    }
    const fx = FIXTURES[f]()
    return fixtureSession(fx.state, fx.mySeats, { pause, ...fx.opts })
  })
  // Test hook for the Playwright driver: lets it work out which cards to tap.
  ;(window as unknown as { __crib: unknown }).__crib = { session, handCombos, pegCombos }
  const [gone, setGone] = useState(false)
  if (gone) return <p style={{ padding: 20 }}>Left the game. <a href="?">Back</a></p>
  return <GameScreen session={session} onExit={() => setGone(true)} onAddFriend={p => console.log('add friend', p)} />
}

function Shuffle() {
  const [n, setN] = useState(0)
  const [mine, setMine] = useState(params.get('auto') !== '1')
  return (
    <div className="gs" style={{ height: '100%' }}>
      <label className="row" style={{ padding: 8 }}><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> Mine</label>
      <div className="gs-mid" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <ShufflePanel key={`${n}${mine}`} mine={mine} name="Rachel" width={Number(params.get('w') ?? 360)} height={420}
          k={params.get('fast') ? .5 : Number(params.get('k') ?? 1)} wait={false} onDone={() => setN(x => x + 1)} />
      </div>
      <p data-done={n} style={{ padding: 8 }}>Shuffles finished: {n}</p>
    </div>
  )
}

function Root() {
  if (f === 'shuffle') return <Shuffle />
  if (f === 'cards') return <Cards />
  if (f === 'boards') return <Boards />
  if (f === 'index' || (!FIXTURES[f] && !f.startsWith('live'))) return <Index />
  return <Game />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
