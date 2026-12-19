import type { CSSProperties, ReactNode } from 'react'
import type { SeatInfo } from '../../engine/types'
import { Avatar, Icon } from '../kit'
import { groupsOf, sideColour, turnLine, turnSides } from './pairing'

/** One person (or an empty place) in the list. */
export interface LineupSlot {
  key: string
  person: SeatInfo | null
  /** Under the name: who they are to the player ("Your partner", "Seat 2"). */
  sub?: string
  /** A small label at the end of the row, such as the computer's level. A string is drawn as a chip; anything else as given. */
  chip?: ReactNode
  /** Shown instead of the name when it needs more than the name, such as "Alex (you)". */
  title?: string
  /** Buttons after the row's main button, such as "Remove". */
  actions?: ReactNode
  /** This phone's player. Their pair is tagged "Your pair". */
  mine?: boolean
  /** Shown beneath the row, inside its box. */
  below?: ReactNode
  /** Cannot be picked up to swap, only looked at. */
  fixed?: boolean
}

interface Props {
  slots: LineupSlot[]
  /** People are boxed into pairs, and picking one then another swaps them. */
  pairs: boolean
  /** The slot waiting for somebody to swap with, if any. */
  picked: number | null
  /** The whole row is a button. In pairs it picks or swaps; without pairs it is whatever the caller makes of it. */
  onTap?: (i: number) => void
  /** A separate "change this person" button at the end of a row. */
  onEdit?: (i: number) => void
  /** What a tap on this row does, for screen readers: "Choose a player", "Change Alex". */
  tapLabel?: (i: number) => string | undefined
}

/**
 * Who is with whom. Without pairs: one row per seat in seat order, each in its side colour. With pairs: a box per pair,
 * in that pair's colour, my pair first. Written so the online room can use it with its own slots.
 */
export function Lineup({ slots, pairs, picked, onTap, onEdit, tapLabel }: Props) {
  const groups = groupsOf(slots.length, pairs)
  const row = (i: number, colour: string, seatNo?: number) => (
    <LineupRow key={slots[i].key} slot={slots[i]} colour={colour} picked={picked === i} swapping={!!groups} seatNo={seatNo}
      onTap={onTap && !slots[i].fixed ? () => onTap(i) : undefined} onEdit={onEdit && slots[i].person ? () => onEdit(i) : undefined} tapLabel={tapLabel?.(i)} />
  )
  if (!groups) return <div className="who-list">{slots.map((_, i) => row(i, sideColour(i), i + 1))}</div>
  const shown = [...groups].sort((a, b) => Number(b.members.some(m => slots[m].mine)) - Number(a.members.some(m => slots[m].mine)))
  return (
    <div className="who-list">
      {shown.map(g => (
        <section key={g.label} className="pair-card" style={{ '--side': sideColour(g.side) } as CSSProperties} aria-label={g.label}>
          <h3 className="pair-head">
            <span className="pair-dot" aria-hidden />{g.label}
            {g.members.some(m => slots[m].mine) && <span className="pair-tag">Your pair</span>}
          </h3>
          {g.members.map(m => row(m, sideColour(g.side)))}
        </section>
      ))}
    </div>
  )
}

function LineupRow({ slot, colour, picked, swapping, seatNo, onTap, onEdit, tapLabel }: {
  slot: LineupSlot; colour: string; picked: boolean; swapping: boolean; seatNo?: number
  onTap?: () => void; onEdit?: () => void; tapLabel?: string
}) {
  const { person } = slot
  const inner = <>
    {person ? <Avatar profile={person} size={40} ring={colour} /> : <span className="avatar-photo who-empty" style={{ width: 40, height: 40 }}><Icon name="plus" /></span>}
    <span className="grow who-text">
      <span className="row-title">{person ? slot.title ?? person.name : 'Choose a player'}</span>
      {(slot.sub || seatNo !== undefined) && <span className="row-sub">{slot.sub ?? `Seat ${seatNo}`}</span>}
    </span>
    {slot.chip && (typeof slot.chip === 'string' ? <span className="chip who-chip">{slot.chip}</span> : slot.chip)}
    {picked && <span className="chip good who-chip">Picked</span>}
  </>
  return (
    <div className={`who-row${picked ? ' picked' : ''}${person ? '' : ' open'}`} style={{ '--side': colour } as CSSProperties}>
      <div className="who-line">
        {onTap
          ? <button className="who-main" onClick={onTap} aria-pressed={swapping && person ? picked : undefined} aria-label={tapLabel}>{inner}</button>
          : <div className="who-main">{inner}</div>}
        {slot.actions}
        {onEdit && <button className="icon-btn who-edit" onClick={onEdit} aria-label={`Change ${person?.name ?? 'player'}`}><Icon name="edit" size={20} /></button>}
      </div>
      {slot.below}
    </div>
  )
}

/** The turn order in one line, with a dot for each seat in its pair's colour. */
export function SeatingNote({ count }: { count: number }) {
  return (
    <div className="seating-note">
      <span className="turn-strip" aria-hidden>
        {turnSides(count).map((t, i) => (
          <span key={i} className={`turn-dot${t.alone ? ' alone' : ''}`} style={{ '--side': sideColour(t.side) } as CSSProperties}>{t.alone ? '' : t.side + 1}</span>
        ))}
      </span>
      <p className="dim small">{turnLine(count)}</p>
    </div>
  )
}
