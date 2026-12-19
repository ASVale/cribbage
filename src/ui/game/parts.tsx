import { forwardRef, memo, type ReactNode } from 'react'
import { cardLabel } from '../../engine/score'
import type { Card, GameView, PlayerProfile } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import type { Emote } from '../../net/types'
import { Avatar, hasMoods } from '../kit'
import type { TallyRow } from './speech'

/** A small row of face-up cards, for claimed combinations and the review. */
export function CardRow({ cards, width = 30, dimmed, highlight }: { cards: Card[]; width?: number; dimmed?: boolean; highlight?: Card[] }) {
  return (
    <span className={`card-row${dimmed ? ' is-dim' : ''}`} aria-label={cards.map(cardLabel).join(' ')} role="img">
      {cards.map(c => (
        <PlayingCard key={c} card={c} width={width} className={highlight?.includes(c) ? 'is-hl' : undefined} label="" />
      ))}
    </span>
  )
}

/** `fresh`: the last row has only just been scored, and is marked while its cards are held up. */
export function TallyList({ rows, tone, by, fresh }: { rows: TallyRow[]; tone?: 'missed' | 'stolen'; by?: string; fresh?: boolean }) {
  if (!rows.length) return null
  return (
    <ul className={`tally${tone ? ' tally-' + tone : ''}`}>
      {rows.map((r, i) => (
        <li key={i} className={`tally-row${fresh && i === rows.length - 1 ? ' is-fresh' : ''}`}>
          <CardRow cards={r.cards} width={26} />
          <span className="tally-label">{r.label}{by && <span className="dim"> ({by})</span>}</span>
          <b className="tally-pts num">{tone ? `${r.points}` : r.total}</b>
        </li>
      ))}
    </ul>
  )
}

export interface BubbleData { key: number; text: string; kind: 'go' | 'say' | 'points' | 'emote'; emote?: Emote }

export function Bubble({ b, place = 'below', profile }: { b: BubbleData | undefined; place?: 'below' | 'above'; profile?: PlayerProfile }) {
  if (!b) return null
  if (b.emote && profile && hasMoods(profile.avatar)) return (
    <span key={b.key} className={`reaction reaction-${place}`} data-reaction={b.emote} aria-hidden>
      <Avatar profile={profile} size={place === 'above' ? 76 : 96} mood={b.emote} />
      <span className="reaction-text">{b.text}</span>
    </span>
  )
  return <span key={b.key} className={`bubble bubble-${b.kind} bubble-${place}`} aria-hidden>{b.text}</span>
}

/** Little face-down fan showing how many cards a player holds. */
export const MiniBacks = memo(function MiniBacks({ n, seat }: { n: number; seat: number }) {
  return (
    <span className="mini-backs" data-seat-backs={seat} aria-label={`${n} ${n === 1 ? 'card' : 'cards'}`} role="img">
      {Array.from({ length: n }, (_, i) => <PlayingCard key={i} card={null} width={15} label="" />)}
    </span>
  )
})

interface SeatChipProps {
  view: GameView
  seat: number
  me: number
  active: boolean
  lost?: boolean
  bubble?: BubbleData
  children?: ReactNode
  compact?: boolean
}

/** Opponent panel: avatar with seat ring, name, score, cards held, dealer marker, turn and connection state. */
export const SeatChip = forwardRef<HTMLDivElement, SeatChipProps>(function SeatChip({ view, seat, me, active, lost, bubble, children, compact }, ref) {
  const s = view.seats[seat]
  const dealer = view.dealer === seat && view.phase !== 'cutForDeal'
  return (
    <div ref={ref} className={`seat${active ? ' is-active' : ''}${lost ? ' is-lost' : ''}${compact ? ' is-compact' : ''}`} data-seat={seat}>
      <span className="seat-av">
        <Avatar profile={s} size={compact ? 34 : 40} ring={`var(--peg-${seat})`} />
        {dealer && <span className="dealer-mark" title="Dealer" aria-label="Dealer">D</span>}
      </span>
      <span className="seat-info">
        <span className="seat-name">
          <span className="peg-dot" style={{ background: `var(--peg-${seat})` }} aria-hidden />
          {seat === me ? 'You' : s.name}
        </span>
        <span className="seat-sub">
          <b className="seat-score num" aria-label={`${view.scores[seat]} points`}>{view.scores[seat]}</b>
          {view.phase !== 'gameOver' && view.handCounts[seat] > 0 && <MiniBacks n={view.handCounts[seat]} seat={seat} />}
        </span>
        {lost ? <span className="seat-state lost">Reconnecting</span> : active ? <span className="seat-state">{s.kind === 'bot' ? 'Thinking' : 'Their turn'}</span> : null}
      </span>
      {children}
      <Bubble b={bubble} profile={s} />
    </div>
  )
})

export const IconButton = forwardRef<HTMLButtonElement, { label: string; onClick: () => void; children: ReactNode; className?: string }>(
  function IconButton({ label, onClick, children, className }, ref) {
    return <button ref={ref} type="button" className={`icon-btn ${className ?? ''}`} aria-label={label} onClick={onClick}>{children}</button>
  },
)
