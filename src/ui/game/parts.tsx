import { forwardRef, memo, type ReactNode } from 'react'
import { cardLabel } from '../../engine/score'
import { sideSeats } from '../../engine/sides'
import type { Card, GameView, Mate, PlayerProfile, SeatInfo } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import type { Emote } from '../../net/types'
import { Avatar, hasMoods } from '../kit'
import { seatName, sideColour } from './model'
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
export const MiniBacks = memo(function MiniBacks({ n, seat, width = 15 }: { n: number; seat: number; width?: number }) {
  return (
    <span className="mini-backs" data-seat-backs={seat} aria-label={`${n} ${n === 1 ? 'card' : 'cards'}`} role="img">
      {Array.from({ length: n }, (_, i) => <PlayingCard key={i} card={null} width={width} label="" />)}
    </span>
  )
})

/** A seat's face, or two overlapping faces when two people share the seat. `ring` is the side's colour. */
export const Faces = memo(function Faces({ seat, size, ring, mood }: { seat: SeatInfo | Mate; size: number; ring: string; mood?: Emote }) {
  const mate = 'mate' in seat ? seat.mate : undefined
  if (!mate) return <Avatar profile={seat} size={size} ring={ring} mood={mood} />
  const small = Math.round(size * 0.7)
  return (
    <span className="faces" style={{ width: size + small * 0.55, height: size }}>
      <Avatar profile={seat} size={size} ring={ring} mood={mood} />
      <span className="faces-mate"><Avatar profile={mate} size={small} ring={ring} mood={mood} /></span>
    </span>
  )
})

/**
 * How a seat is drawn along the top: `wide` for one other player, `compact` for two, and `stack` (face over name over
 * score) for three to five, so that six seats fit a 320 px phone.
 */
export type SeatLayout = 'wide' | 'compact' | 'stack'

interface SeatChipProps {
  view: GameView
  seat: number
  me: number
  active: boolean
  lost?: boolean
  bubble?: BubbleData
  children?: ReactNode
  layout?: SeatLayout
  /** Show this seat's score. Off for a seat whose side's score is shown elsewhere (a pair's score is shown once). */
  score?: boolean
  /** A plain word under the name, in the side's colour: "Partner". */
  tag?: string
  /** On the right half of the bar: words and reactions open towards the middle. */
  right?: boolean
  /** Off while the deck is being shuffled: the new cards are not out yet, so none are drawn beside the name. */
  dealt?: boolean
  /** How much larger than on a phone the faces and little cards are drawn: more than 1 on a wide screen. */
  big?: number
}

/** Opponent panel: face with the side's ring, name, score, cards held, dealer marker, turn and connection state. */
export const SeatChip = forwardRef<HTMLDivElement, SeatChipProps>(function SeatChip(
  { view, seat, me, active, lost, bubble, children, layout = 'wide', score = true, tag, right, dealt = true, big = 1 }, ref,
) {
  const s = view.seats[seat]
  const dealer = view.dealer === seat && view.phase !== 'cutForDeal'
  const ring = sideColour(view, seat)
  const name = seat === me ? 'You' : seatName(view, seat)
  // Two names along a narrow bar: the shorter "Jo & Nell". The full names are read out.
  const shown = s.mate && layout !== 'wide' ? `${s.name} & ${s.mate.name}` : name
  const held = dealt && view.phase !== 'gameOver' ? view.handCounts[seat] ?? 0 : 0
  const pts = view.scores[seat]
  const cls = `seat is-${layout}${active ? ' is-active' : ''}${lost ? ' is-lost' : ''}${layout === 'compact' ? ' is-compact' : ''}${right ? ' is-right' : ''}${s.mate ? ' has-mate' : ''}`
  const state = lost ? <span className="seat-state lost">Reconnecting</span> : active ? <span className="seat-state">{s.kind === 'bot' ? 'Thinking' : 'Their turn'}</span> : null
  if (layout === 'stack') {
    const label = [name, tag, score ? `${pts} points` : null, held ? `${held} ${held === 1 ? 'card' : 'cards'}` : null, dealer ? 'dealer' : null,
      lost ? 'reconnecting' : active ? (s.kind === 'bot' ? 'thinking' : 'their turn') : null].filter(Boolean).join(', ')
    return (
      <div ref={ref} className={cls} data-seat={seat} role="group" aria-label={label} style={{ ['--c' as string]: ring }}>
        <span className="seat-av" aria-hidden>
          <Faces seat={s} size={big > 1 ? 42 : 30} ring={ring} />
          {dealer && <span className="dealer-mark">D</span>}
          {held > 0 && <span className="seat-held" data-seat-backs={seat}><PlayingCard card={null} width={big > 1 ? 17 : 13} label="" /><b className="num">{held}</b></span>}
          {lost && <span className="seat-lost">!</span>}
        </span>
        <span className="seat-name" aria-hidden>{name}</span>
        {tag ? <span className="seat-tag" aria-hidden>{tag}</span> : score ? <b className="seat-score num" aria-hidden>{pts}</b> : null}
        {children}
        <Bubble b={bubble} profile={s} />
      </div>
    )
  }
  return (
    <div ref={ref} className={cls} data-seat={seat}>
      <span className="seat-av">
        <Faces seat={s} size={Math.round((layout === 'compact' ? 34 : 40) * (big > 1 ? 1.35 : 1))} ring={ring} />
        {dealer && <span className="dealer-mark" title="Dealer" aria-label="Dealer">D</span>}
      </span>
      <span className="seat-info">
        <span className="seat-name" aria-label={shown !== name ? name : undefined}>
          {!s.mate && <span className="peg-dot" style={{ background: ring }} aria-hidden />}
          {shown}
        </span>
        <span className="seat-sub">
          {score && <b className="seat-score num" aria-label={`${pts} points`}>{pts}</b>}
          {tag && <span className="seat-tag" style={{ ['--c' as string]: ring }}>{tag}</span>}
          {held > 0 && <MiniBacks n={held} seat={seat} width={big > 1 ? 20 : 15} />}
        </span>
        {/* The line keeps its room when it is empty. Otherwise the whole screen below moves down and back up
            every time this player starts and stops thinking, which shows most as a jolt at each new deal. */}
        {state ?? <span className="seat-state" aria-hidden>{'\u00a0'}</span>}
      </span>
      {children}
      <Bubble b={bubble} profile={s} />
    </div>
  )
})

/**
 * In pairs a side's score is shown once. A pair's two seats are not side by side along the top (partners sit
 * opposite), so each other pair's score stands at the end of the bar with both their faces.
 */
export function SideScores({ view, sides }: { view: GameView; sides: number[] }) {
  if (!sides.length) return null
  return (
    <div className="gs-sides">
      {sides.map(side => {
        const seats = sideSeats(view.config, side)
        const names = seats.map(x => seatName(view, x))
        const pts = view.scores[seats[0]]
        return (
          <div key={side} className="side-score" data-side={side} style={{ ['--c' as string]: `var(--peg-${side})` }}
            role="img" aria-label={`${names.join(' and ')}, ${pts} points`}>
            <span className="side-faces" aria-hidden>
              {seats.map(x => <Avatar key={x} profile={view.seats[x]} size={18} ring={`var(--peg-${side})`} />)}
            </span>
            <b className="num" aria-hidden>{pts}</b>
          </div>
        )
      })}
    </div>
  )
}

export const IconButton = forwardRef<HTMLButtonElement, { label: string; onClick: () => void; children: ReactNode; className?: string }>(
  function IconButton({ label, onClick, children, className }, ref) {
    return <button ref={ref} type="button" className={`icon-btn ${className ?? ''}`} aria-label={label} onClick={onClick}>{children}</button>
  },
)
