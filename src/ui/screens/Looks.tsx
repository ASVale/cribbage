import type { ReactNode } from 'react'
import { BADGES, CARD_BACK_CHOICES, CUT_CHOICES, PEG_CHOICES, SHUFFLE_CHOICES, isUnlocked, type Unlock } from '../../store/badges'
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

/** A playing card seen small, for the pictures of the shuffles and cuts. */
const leaf = (x: number, y: number, w: number, h: number, turn = 0) =>
  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="1.6" transform={`translate(${x} ${y}) rotate(${turn})`} />
/** A small pack: three cards, each a little above the one below. */
const pack = (x: number, y: number, w: number, h: number, turn = 0) => <>{leaf(x, y + 2.4, w, h, turn)}{leaf(x, y + 1.2, w, h, turn)}{leaf(x, y, w, h, turn)}</>
const way = (d: string) => <path d={d} fill="none" strokeWidth="1.5" />

const SHUFFLE_ART: Record<Settings['shuffleStyle'], ReactNode> = {
  riffle: <>{leaf(15, 29, 20, 11, -8)}{leaf(33, 29, 20, 11, 8)}{leaf(16, 25, 20, 11, -19)}{leaf(32, 25, 20, 11, 19)}{leaf(17.5, 20.5, 20, 11, -31)}{leaf(30.5, 20.5, 20, 11, 31)}</>,
  overhand: <>{pack(15, 31, 21, 10, -5)}{leaf(36.4, 17, 11, 20, 12)}{leaf(34.2, 17.5, 11, 20, 12)}{leaf(32, 18, 11, 20, 12)}{leaf(22, 20, 11, 15, -36)}</>,
  wash: <>{leaf(13, 13, 14, 9, -24)}{leaf(34, 12, 14, 9, 32)}{leaf(12, 31, 14, 9, 14)}{leaf(36, 31, 14, 9, -42)}{leaf(24, 22, 14, 9, 78)}</>,
  bridge: <>{way('M5 31 Q24 -3 43 31')}{way('M9.5 32 Q24 5 38.5 32')}{way('M14 33 Q24 13 34 33')}{leaf(24, 38, 24, 5)}</>,
}
const CUT_ART: Record<Settings['cutStyle'], ReactNode> = {
  straight: <>{pack(14, 27, 14, 19)}{pack(34, 27, 14, 19)}{way('M14 11 Q24 2 33 10 M33 10 l-5 -.5 M33 10 l-1 -5')}</>,
  three: <>{pack(9, 23, 11, 16)}{pack(24, 23, 11, 16)}{pack(39, 23, 11, 16)}</>,
  running: <>{pack(13, 29, 13, 17)}{pack(35, 29, 13, 17)}{leaf(21, 13, 11, 5, -18)}{leaf(27, 8, 11, 5, 4)}{leaf(33, 13, 11, 5, 22)}</>,
  swing: <>{pack(15, 27, 14, 19)}{leaf(34, 24, 14, 19, 38)}{way('M19 9 A16 16 0 0 1 41 9 M41 9 l-5 0 M41 9 l-.6 -5')}</>,
}

function MoveArt({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 48 44" width={48} height={44} aria-hidden focusable="false" fill="#f6f1e7" stroke="#2a2621" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
      {children}
    </svg>
  )
}

export function ShufflePicker({ value, badges, onChange }: { value: Settings['shuffleStyle']; badges: Record<string, number>; onChange: (v: Settings['shuffleStyle']) => void }) {
  return <LookPicker label="Your shuffle" choices={SHUFFLE_CHOICES} value={value} badges={badges} onChange={onChange}
    art={id => <MoveArt>{SHUFFLE_ART[id]}</MoveArt>} />
}

export function CutPicker({ value, badges, onChange }: { value: Settings['cutStyle']; badges: Record<string, number>; onChange: (v: Settings['cutStyle']) => void }) {
  return <LookPicker label="Your cut" choices={CUT_CHOICES} value={value} badges={badges} onChange={onChange}
    art={id => <MoveArt>{CUT_ART[id]}</MoveArt>} />
}
