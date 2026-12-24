import type { Card, GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { CutSpread } from './CutSpread'
import { seatName, sideColour } from './model'
import { Faces } from './parts'

interface CutPanelProps {
  view: GameView
  me: number
  width: number
  height: number
  /** Cards cut so far (or the final cuts while showing the result). */
  cuts: (Card | null)[]
  dealer: number | null
  canCut: boolean
  onCut: (i: number) => void
  note: string | null
  onDone?: () => void
  /** How much larger than on a phone the cards may be: more than 1 on a wide screen. */
  big?: number
}

/** Cut for first deal: the deck fanned across the felt; lowest card deals. */
export function CutPanel({ view, me, width, height, cuts, dealer, canCut, onCut, note, onDone, big = 1 }: CutPanelProps) {
  // Up to four cut cards stand in one row; five or six in two rows of three.
  const n = view.config.players
  const perRow = n > 4 ? 3 : n
  const rows = Math.ceil(n / perRow)
  // The title, the note and the names are larger on a wide screen, so they take more of the height.
  const k = big > 1 ? 1.4 : 1
  const tw = Math.max(40, Math.min(64 * big, width / 6.5, (height - 190 * k - (rows - 1) * 60 * k) / 2.8))
  // With two rows of cut cards the fanned deck is only drawn while it is this phone's turn to cut: it is the thing cut.
  const spread = (dealer === null && canCut) || rows === 1
  // Height left for the cut cards: the title, the note, the deck and a name under each row take the rest.
  const cw = Math.max(34, Math.min(84 * big, (width - 40) / (perRow + 0.6), (height - 96 * k - (spread ? tw * 1.4 + 30 : 0) - rows * 34 * k) / rows / 1.4))
  let head: string
  if (dealer !== null) head = dealer === me ? 'You deal first' : `${seatName(view, dealer)} ${view.seats[dealer].mate ? 'deal' : 'deals'} first`
  else if (canCut) head = 'Cut for deal'
  else head = 'Cutting for deal'

  return (
    <section className="cut-panel" aria-label="Cut for deal">
      <h2 className="cut-title">{head}</h2>
      <p className="cut-note dim small">{note ?? (dealer !== null ? 'Lowest card deals. Aces are low.' : canCut ? 'Hold the deck, slide along it and let go to cut. Lowest card deals.' : 'Lowest card deals.')}</p>
      {spread && <div className="cut-spread-wrap">
        {dealer === null && canCut
          ? <CutSpread n={52} tw={tw} onCut={onCut} wide />
          : <div className="cut-spread-static" style={{ height: tw * 1.4 + 10 }} aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <PlayingCard key={i} card={null} width={tw} label="" style={{ position: 'absolute', left: `calc(${(i / 17) * 100}% - ${(i / 17) * tw}px)`, transform: `rotate(${(i - 9) * 0.9}deg)`, opacity: 0.55 }} />
            ))}
          </div>}
      </div>}
      <div className={`cut-results${rows > 1 ? ' is-rows' : ''}`} style={{ ['--per' as string]: perRow, ['--cw' as string]: `${cw}px` }}>
        {view.seats.map((s, seat) => {
          const card = cuts[seat]
          return (
            <div key={seat} className={`cut-seat${dealer === seat ? ' is-dealer' : ''}`}>
              <span className="cut-card" data-cut-seat={seat}>
                {card !== null && card !== undefined
                  ? <PlayingCard card={card} width={cw} />
                  : <span className="cut-slot" style={{ width: cw, height: cw * 1.4 }}>{view.cutPending.includes(seat) ? '?' : ''}</span>}
              </span>
              <span className="cut-name">
                <Faces seat={s} size={Math.round(22 * (big > 1 ? 1.35 : 1))} ring={sideColour(view, seat)} />
                <span className="cut-who">{seat === me ? 'You' : s.mate ? `${s.name} & ${s.mate.name}` : s.name}</span>
              </span>
              {dealer === seat && <span className="cut-badge">Dealer</span>}
            </div>
          )
        })}
      </div>
      {dealer !== null && onDone && <button type="button" className="btn primary" onClick={onDone}>Deal</button>}
    </section>
  )
}
