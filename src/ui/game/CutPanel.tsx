import type { Card, GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { Avatar } from '../kit'
import { CutSpread } from './CutSpread'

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
}

/** Cut for first deal: the deck fanned across the felt; lowest card deals. */
export function CutPanel({ view, me, width, height, cuts, dealer, canCut, onCut, note, onDone }: CutPanelProps) {
  const tw = Math.max(40, Math.min(64, width / 6.5, (height - 190) / 2.8))
  const cw = Math.max(44, Math.min(84, (width - 40) / (view.config.players + 0.6), (height - 150 - tw * 1.4) / 1.4))
  let head: string
  if (dealer !== null) head = dealer === me ? 'You deal first' : `${view.seats[dealer].name} deals first`
  else if (canCut) head = 'Cut for deal'
  else head = 'Cutting for deal'

  return (
    <section className="cut-panel" aria-label="Cut for deal">
      <h2 className="cut-title">{head}</h2>
      <p className="cut-note dim small">{note ?? (dealer !== null ? 'Lowest card deals. Aces are low.' : canCut ? 'Hold the deck, slide along it and let go to cut. Lowest card deals.' : 'Lowest card deals.')}</p>
      <div className="cut-spread-wrap">
        {dealer === null && canCut
          ? <CutSpread n={52} tw={tw} onCut={onCut} wide />
          : <div className="cut-spread-static" style={{ height: tw * 1.4 + 10 }} aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <PlayingCard key={i} card={null} width={tw} label="" style={{ position: 'absolute', left: `calc(${(i / 17) * 100}% - ${(i / 17) * tw}px)`, transform: `rotate(${(i - 9) * 0.9}deg)`, opacity: 0.55 }} />
            ))}
          </div>}
      </div>
      <div className="cut-results">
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
                <Avatar profile={s} size={22} ring={`var(--peg-${seat})`} />
                {seat === me ? 'You' : s.name}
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
