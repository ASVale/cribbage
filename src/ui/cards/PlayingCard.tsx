import { memo, type CSSProperties } from 'react'
import { cardName, RANKS, rankOf, suitOf } from '../../engine/score'
import type { Card } from '../../engine/types'
import { useAppData } from '../../store/store'
import { Pip, suitColour } from './suits'
import './cards.css'

interface PlayingCardProps {
  /** null = face down. */
  card: Card | null
  width: number
  selected?: boolean
  dim?: boolean
  badge?: string
  onTap?: () => void
  /** Spoken name; defaults to the card name. An empty string hides the card from screen readers (decoration). */
  label?: string
  className?: string
  style?: CSSProperties
  /** Force a back colour (otherwise from settings). */
  back?: 'green' | 'red' | 'blue'
}

/** Pip centres on the 100 x 140 card, for ace to ten. Pips below the middle are drawn upside down. */
const C = [33, 50, 67]
const PIPS: [number, number][][] = [
  [[50, 70]],
  [[50, 30], [50, 110]],
  [[50, 30], [50, 70], [50, 110]],
  [[C[0], 30], [C[2], 30], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [50, 70], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [C[0], 70], [C[2], 70], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [50, 50], [C[0], 70], [C[2], 70], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [50, 50], [C[0], 70], [C[2], 70], [50, 90], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [C[0], 56.7], [C[2], 56.7], [50, 70], [C[0], 83.3], [C[2], 83.3], [C[0], 110], [C[2], 110]],
  [[C[0], 30], [C[2], 30], [50, 43], [C[0], 56.7], [C[2], 56.7], [C[0], 83.3], [C[2], 83.3], [50, 97], [C[0], 110], [C[2], 110]],
]

const GOLD = '#d6a13a'
const GOLD_DARK = '#8a5f16'

/** Crowns for the court cards, centred on 0,0, about 28 wide. */
function Crown({ rank }: { rank: number }) {
  const tips = rank === 12 ? [[-13, -4], [-6.5, 1], [0, -8], [6.5, 1], [13, -4]] : rank === 11 ? [[0, -7]] : [[-9, -1], [0, -5], [9, -1]]
  const body = rank === 12
    ? 'M-13 9 L-14 -4 L-6.5 2 L0 -8 L6.5 2 L14 -4 L13 9 Z'
    : rank === 11
      ? 'M-12 9 L-12 0 Q-6 -7 0 -2 Q6 -7 12 0 L12 9 Z'
      : 'M-10 9 L-10 0 L-5 3 L0 -4 L5 3 L10 0 L10 9 Z'
  return (
    <g>
      <path d={body} fill={GOLD} stroke={GOLD_DARK} strokeWidth="1" strokeLinejoin="round" />
      <rect x={rank === 10 ? -11 : -14} y="8" width={rank === 10 ? 22 : 28} height="4.5" rx="1.5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1" />
      {tips.map(([x, y], i) => <circle key={i} cx={x} cy={y - 1.5} r="2" fill={GOLD} stroke={GOLD_DARK} strokeWidth=".8" />)}
      <circle cx="0" cy="10.2" r="1.4" fill="#b8322b" />
    </g>
  )
}

function CourtHalf({ rank, suit, fill }: { rank: number; suit: number; fill: string }) {
  return (
    <g>
      <g transform="translate(50 33)"><Crown rank={rank} /></g>
      <text x="50" y="62" textAnchor="middle" fontSize="24" fontWeight="900" fill={fill} className="pc-text">{RANKS[rank]}</text>
      <Pip suit={suit} x={23} y={22} s={9} fill={fill} />
      <Pip suit={suit} x={68} y={22} s={9} fill={fill} />
    </g>
  )
}

function CourtArt({ rank, suit, fill }: { rank: number; suit: number; fill: string }) {
  const red = suit === 1 || suit === 3
  return (
    <g>
      <rect x="19" y="15" width="62" height="110" rx="5" fill={red ? '#fbece4' : '#eceff3'} stroke={GOLD} strokeWidth="1.6" />
      <rect x="22" y="18" width="56" height="104" rx="3.5" fill="none" stroke={fill} strokeOpacity=".35" strokeWidth=".8" />
      <CourtHalf rank={rank} suit={suit} fill={fill} />
      <g transform="rotate(180 50 70)"><CourtHalf rank={rank} suit={suit} fill={fill} /></g>
      <path d="M24 70 H43 M57 70 H76" stroke={GOLD} strokeWidth="1.2" />
      <Pip suit={suit} x={44.5} y={64.5} s={11} fill={fill} />
    </g>
  )
}

function RankText({ rank, x, y, size, fill, anchor = 'middle' }: { rank: number; x: number; y: number; size: number; fill: string; anchor?: 'start' | 'middle' }) {
  const ten = rank === 9
  return (
    <text
      x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight="900" fill={fill} className="pc-text"
      textLength={ten ? size * 1.02 : undefined} lengthAdjust={ten ? 'spacingAndGlyphs' : undefined}
      letterSpacing={ten ? -1 : undefined}
    >
      {RANKS[rank]}
    </text>
  )
}

function Face({ card, width, fourColour }: { card: Card; width: number; fourColour: boolean }) {
  const rank = rankOf(card), suit = suitOf(card)
  const fill = suitColour(suit, fourColour)
  const court = rank >= 10

  // Small cards: one oversized corner index for quick reading at a glance, like a fanned hand.
  if (width < 100) {
    return (
      <>
        <RankText rank={rank} x={rank === 9 ? 6 : 8} y={42} size={44} fill={fill} anchor="start" />
        <Pip suit={suit} x={8} y={50} s={26} fill={fill} />
        {court
          ? <g><g transform="translate(70 86) scale(1.2)"><Crown rank={rank} /></g><Pip suit={suit} x={51} y={101} s={38} fill={fill} /></g>
          : <Pip suit={suit} x={42} y={78} s={52} fill={fill} />}
      </>
    )
  }

  const index = (
    <g>
      <RankText rank={rank} x={11.5} y={24} size={21} fill={fill} />
      <Pip suit={suit} x={5} y={28} s={13} fill={fill} />
    </g>
  )
  return (
    <>
      {index}
      <g transform="rotate(180 50 70)">{index}</g>
      {court
        ? <CourtArt rank={rank} suit={suit} fill={fill} />
        : rank === 0
          ? <Pip suit={suit} x={27} y={47} s={46} fill={fill} />
          : PIPS[rank].map(([x, y], i) => <Pip key={i} suit={suit} x={x - 9.5} y={y - 9.5} s={19} flip={y > 71} fill={fill} />)}
    </>
  )
}

/** A playing card drawn in SVG. Face down when `card` is null. A button when `onTap` is given. */
export const PlayingCard = memo(function PlayingCard(p: PlayingCardProps) {
  const { settings } = useAppData()
  const { card, width, selected, dim, badge, onTap, className, style } = p
  const label = p.label ?? (card === null ? 'Face-down card' : cardName(card))
  const back = p.back ?? settings.cardBack
  const cls = [
    'pc', card === null ? `pc-back pc-back-${back}` : 'pc-face',
    selected && 'pc-selected', dim && 'pc-dim', onTap && 'pc-tap', className,
  ].filter(Boolean).join(' ')
  const css = { ...style, '--w': `${width}px`, width, height: Math.round(width * 1.4) } as CSSProperties

  const body = card === null
    ? <span className="pc-back-art" aria-hidden><BackEmblem /></span>
    : (
      <svg viewBox="0 0 100 140" width="100%" height="100%" aria-hidden focusable="false">
        <Face card={card} width={width} fourColour={settings.fourColour} />
      </svg>
    )
  const inner = <>{body}{badge && <span className="pc-badge">{badge}</span>}</>

  if (onTap)
    return (
      <button type="button" className={cls} style={css} onClick={onTap} aria-label={label} aria-pressed={selected ?? undefined} data-card={card ?? undefined}>
        {inner}
      </button>
    )
  if (p.label === '') return <span className={cls} style={css} aria-hidden data-card={card ?? undefined}>{inner}</span>
  return <span className={cls} style={css} role="img" aria-label={label} data-card={card ?? undefined}>{inner}</span>
})

/** Centre medallion on the back: a crossed pair of pegs in a ring. */
function BackEmblem() {
  return (
    <svg viewBox="0 0 40 40" className="pc-emblem">
      <circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="20" cy="20" r="11.5" fill="none" stroke="currentColor" strokeWidth=".8" opacity=".7" />
      <g fill="currentColor">
        <rect x="18.4" y="10" width="3.2" height="16" rx="1.6" transform="rotate(35 20 20)" />
        <rect x="18.4" y="10" width="3.2" height="16" rx="1.6" transform="rotate(-35 20 20)" />
        <circle cx="20" cy="27.5" r="2" />
      </g>
    </svg>
  )
}
