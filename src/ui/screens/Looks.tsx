import type { ReactNode } from 'react'
import { BADGES, CARD_BACK_CHOICES, PEG_CHOICES, isUnlocked, type Unlock } from '../../store/badges'
import type { Settings } from '../../store/types'
import { PEG_PATHS } from '../board/Board'
import { PlayingCard } from '../cards/PlayingCard'
import { Icon } from '../kit'
import { toast } from './toast'
import './extras.css'

const howTo = (badge: string) => BADGES.find(b => b.id === badge)?.how ?? ''

/** A row of looks to choose from. The ones still to be won show a lock, and say how to win them when tapped. */
function LookPicker<T extends string>({ label, choices, value, badges, onChange, art }: {
  label: string; choices: Unlock<T>[]; value: T; badges: Record<string, number>; onChange: (v: T) => void; art: (id: T) => ReactNode
}) {
  return (
    <fieldset className="seg-field">
      <legend className="field-label">{label}</legend>
      <div className="looks">
        {choices.map(c => {
          const open = isUnlocked(c, badges)
          const how = c.needs ? howTo(c.needs) : ''
          return (
            <button key={c.id} type="button" className={`look${c.id === value ? ' on' : ''}${open ? '' : ' locked'}`}
              aria-pressed={c.id === value} aria-label={open ? c.label : `${c.label}, locked. ${how}`}
              onClick={() => (open ? onChange(c.id) : toast(`To unlock: ${how}`))}>
              <span className="look-art">{art(c.id)}{!open && <span className="look-lock"><Icon name="lock" size={18} /></span>}</span>
              <span className="look-name">{c.label}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function PegArt({ shape, size = 30, colour = 'var(--peg-0)' }: { shape: Settings['peg']; size?: number; colour?: string }) {
  return (
    <svg viewBox="-1.6 -1.6 3.2 3.2" width={size} height={size} aria-hidden focusable="false">
      {shape === 'classic'
        ? <><circle r="1" fill={colour} stroke="rgb(0 0 0 / .55)" strokeWidth=".16" /><ellipse cx="-.32" cy="-.38" rx=".32" ry=".22" fill="#fff" opacity=".7" /></>
        : <path d={PEG_PATHS[shape]} fill={colour} stroke="rgb(0 0 0 / .6)" strokeWidth=".15" strokeLinejoin="round" />}
    </svg>
  )
}

export function CardBackPicker({ value, badges, onChange }: { value: Settings['cardBack']; badges: Record<string, number>; onChange: (v: Settings['cardBack']) => void }) {
  return <LookPicker label="Card back" choices={CARD_BACK_CHOICES} value={value} badges={badges} onChange={onChange}
    art={id => <PlayingCard card={null} width={38} back={id} label="" />} />
}

export function PegPicker({ value, badges, onChange }: { value: Settings['peg']; badges: Record<string, number>; onChange: (v: Settings['peg']) => void }) {
  return <LookPicker label="Your pegs" choices={PEG_CHOICES} value={value} badges={badges} onChange={onChange}
    art={id => <PegArt shape={id} />} />
}
