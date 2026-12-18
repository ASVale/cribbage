import type { ReactNode } from 'react'
import { HEADS } from '../kit/festive'
import { CREAM, fist, INK, PEOPLE, person, SKIN } from '../kit/people'
import { Pip } from './suits'

/**
 * The family deck: the six people as the jacks, queens and kings, dressed for court.
 * Red suits and black suits each have their own person, so a glance at the face tells the colour as well as the rank.
 * The faces are the same drawings as the pictures people play under; only the clothes and what they hold are new.
 */
export const GOLD = '#dcab3c'
export const GOLD_DARK = '#8a5f16'
const GOLD_LIGHT = '#f7df94'
const FOLD = 'rgb(0 0 0 / .2)'
const SHEEN = 'rgb(255 255 255 / .16)'

/** Who is on a court card. Ranks 10, 11, 12 are jack, queen, king; suits 1 and 3 are red. */
export function courtPerson(rank: number, suit: number): string {
  const red = suit === 1 || suit === 3
  if (rank === 10) return red ? 'jack' : 'adam'
  if (rank === 11) return red ? 'rachel' : 'helena'
  return red ? 'simon' : 'richard'
}

/* ---- Headwear, drawn around 0,0: the middle of the band, where it rests on the crown of the head. */

const ball = (x: number, y: number, r = 1.25) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth=".55" />
const pearl = (x: number, y: number, r = 1.15) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={CREAM} stroke="#a8977a" strokeWidth=".5" />
const gem = (x: number, y: number, fill: string, r = 1.2) => <g key={`${x}${y}`}>
  <circle cx={x} cy={y} r={r} fill={fill} stroke={GOLD_DARK} strokeWidth=".5" />
  <circle cx={x - r * .3} cy={y - r * .35} r={r * .32} fill="#fff" opacity=".7" />
</g>

const kingCrown: ReactNode = <>
  <path d="M-12.4 2.6 L-12.8 -5.4 Q0 -10 12.8 -5.4 L12.4 2.6 Q0 -3 -12.4 2.6 Z" fill="#8f1f1a" />
  <path d="M-13.8 4.4 L-14.6 -7.4 L-10.2 -2.6 L-7.2 -10.8 L-3.7 -4.4 L0 -13.4 L3.7 -4.4 L7.2 -10.8 L10.2 -2.6 L14.6 -7.4 L13.8 4.4 Q0 -1.9 -13.8 4.4 Z"
    fill={GOLD} stroke={GOLD_DARK} strokeWidth=".9" strokeLinejoin="round" />
  <path d="M-11.6 -1.6 L-10.2 -2.6 L-7.2 -8.2 L-3.7 -3 L0 -10.6 L1.2 -8" stroke={GOLD_LIGHT} strokeWidth=".8" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".8" />
  <path d="M-13.5 2.4 Q0 -3.9 13.5 2.4" stroke={GOLD_DARK} strokeWidth="4.4" fill="none" />
  <path d="M-13.3 2.4 Q0 -3.9 13.3 2.4" stroke={GOLD_LIGHT} strokeWidth="2.8" fill="none" />
  {gem(0, -.8, '#c8322b', 1.45)}{gem(-7.2, .3, '#2f72d0', 1.1)}{gem(7.2, .3, '#2f72d0', 1.1)}
  {[[-14.6, -8.2], [-7.2, -11.8], [7.2, -11.8], [14.6, -8.2]].map(([x, y]) => ball(x, y))}
  {ball(0, -14.6, 1.7)}
</>

const queenCrown: ReactNode = <>
  <path d="M-12.6 4.2 L-13.4 -4.6 Q-10.6 -1.8 -8.7 -6.8 Q-6.1 -2 -4.4 -8.8 Q-1.9 -2.8 0 -11 Q1.9 -2.8 4.4 -8.8 Q6.1 -2 8.7 -6.8 Q10.6 -1.8 13.4 -4.6 L12.6 4.2 Q0 -1.8 -12.6 4.2 Z"
    fill={GOLD} stroke={GOLD_DARK} strokeWidth=".85" strokeLinejoin="round" />
  <path d="M-11 -1.4 Q-9.6 -2.4 -8.7 -5 M-5.6 -3.2 Q-4.8 -5 -4.4 -6.8 M-1.4 -4.6 Q-.5 -7 0 -9" stroke={GOLD_LIGHT} strokeWidth=".8" fill="none" strokeLinecap="round" opacity=".85" />
  <path d="M-12.4 2.5 Q0 -3.7 12.4 2.5" stroke={GOLD_DARK} strokeWidth="3.6" fill="none" />
  <path d="M-12.2 2.5 Q0 -3.7 12.2 2.5" stroke={GOLD_LIGHT} strokeWidth="2.1" fill="none" />
  {gem(0, -.7, '#c8322b', 1.25)}
  {[[-8, .7], [-4.1, -.3], [4.1, -.3], [8, .7]].map(([x, y]) => pearl(x, y, .8))}
  {[[-13.4, -5.6], [-8.7, -7.9], [-4.4, -9.9], [0, -12.2], [4.4, -9.9], [8.7, -7.9], [13.4, -5.6]].map(([x, y]) => pearl(x, y))}
</>

/** A soft cap with a feather, in the colour of the suit. */
const jackCap = (fill: string): ReactNode => <>
  <path d="M6.4 -5 Q10.6 -17.4 23.4 -19.4 Q23.8 -9.4 10.8 -1.4 Z" fill={CREAM} stroke="#b9ad98" strokeWidth=".6" strokeLinejoin="round" />
  <path d="M8.6 -3.4 Q13.6 -12 22.4 -18.4 M12.2 -9 L10.4 -12.4 M14.8 -11.6 L13.4 -15 M17.6 -13.8 L16.8 -17 M13.6 -8.4 L17.4 -8.6 M16.2 -11 L20.2 -11.4 M19 -13.6 L22.4 -14.4"
    stroke="#b9ad98" strokeWidth=".6" fill="none" strokeLinecap="round" />
  <path d="M-14.4 3.8 Q-17 -5.4 -6.4 -9.8 Q8 -13.2 15 -3.6 Q16.8 1 14.4 4.2 Q0 -2.4 -14.4 3.8 Z" fill={fill} />
  <path d="M-12.6 -2.6 Q-9 -7.8 -1 -9.2" stroke={SHEEN} strokeWidth="1.6" fill="none" strokeLinecap="round" />
  <path d="M-14.2 3.3 Q0 -3 14.2 3.7" stroke={GOLD_DARK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
  <path d="M-14 3.3 Q0 -3 14 3.7" stroke={GOLD} strokeWidth="2.2" fill="none" strokeLinecap="round" />
  {gem(8.6, -3.6, '#c8322b', 1.5)}
</>

/* ---- Clothes, over the shoulders of the 64 by 64 picture and on down past its bottom edge. */

const ROBE = 'M2 88 L6 66 Q7 53 24 50.5 Q32 58 40 50.5 Q57 53 58 66 L62 88 Z'
const fleck = (x: number, y: number, turn = 0) =>
  <path key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(${turn})`} d="M0 -1.5 Q1 .5 0 1.5 Q-1 .5 0 -1.5 Z" fill={INK} />

/** King: a mantle with an ermine collar over a gold front. */
const kingRobe = (fill: string): ReactNode => <>
  <path d={ROBE} fill={fill} />
  <path d="M13.4 62 Q15 75 12 88 M50.6 62 Q49 75 52 88 M19.6 63 Q20.4 76 19 88 M44.4 63 Q43.6 76 45 88" stroke={FOLD} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  <path d="M26.2 60 L24 88 L40 88 L37.8 60 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth=".7" />
  <path d="M32 66 L34.2 69.4 L32 72.8 L29.8 69.4 Z M32 75.4 L34.2 78.8 L32 82.2 L29.8 78.8 Z" fill={GOLD_LIGHT} stroke={GOLD_DARK} strokeWidth=".5" />
  <path d="M23 49.4 Q11.4 51.4 6.8 61.6 Q20 57 32 67 Q44 57 57.2 61.6 Q52.6 51.4 41 49.4 Q32 58.6 23 49.4 Z" fill={CREAM} stroke="#cfc5b0" strokeWidth=".7" strokeLinejoin="round" />
  {[[11.8, 57.2, -24], [17.6, 55, -14], [23.2, 55.6, 8], [27.6, 59.4, 28], [32, 62.6, 0], [36.4, 59.4, -28], [40.8, 55.6, -8], [46.4, 55, 14], [52.2, 57.2, 24]].map(([x, y, t]) => fleck(x, y, t))}
</>

/** Queen: a gown with a gold neckline and a string of pearls. */
const queenRobe = (fill: string): ReactNode => <>
  <path d={ROBE} fill={fill} />
  <path d="M12.6 61 Q15 75 12 88 M51.4 61 Q49 75 52 88" stroke={FOLD} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  <path d="M8.6 60.4 Q13.4 53.6 22 51.2 M55.4 60.4 Q50.6 53.6 42 51.2" stroke={GOLD} strokeWidth="1.5" fill="none" strokeLinecap="round" />
  <path d="M22.4 50.2 Q23.4 62 32 64.8 Q40.6 62 41.6 50.2 Q32 58.2 22.4 50.2 Z" fill={SKIN} />
  <path d="M22 50.4 Q23 62.6 32 65.6 Q41 62.6 42 50.4" stroke={GOLD_DARK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
  <path d="M22 50.4 Q23 62.6 32 65.6 Q41 62.6 42 50.4" stroke={GOLD} strokeWidth="1.5" fill="none" strokeLinecap="round" />
  <path d="M32 66.4 V88 M28.6 70 L35.4 74 M35.4 70 L28.6 74 M28.6 77 L35.4 81 M35.4 77 L28.6 81" stroke={GOLD} strokeWidth="1" fill="none" strokeLinecap="round" />
  {[[26.4, 51.4], [28, 53.6], [30, 55], [34, 55], [36, 53.6], [37.6, 51.4]].map(([x, y]) => pearl(x, y, .95))}
  {gem(32, 56.2, '#c8322b', 1.5)}
</>

/** Jack: a doublet with gold bands and a wide white collar. */
const jackRobe = (fill: string): ReactNode => <>
  <path d={ROBE} fill={fill} />
  <path d="M13 62 Q15 75 12 88 M51 62 Q49 75 52 88" stroke={FOLD} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  <path d="M21.6 58 L19 88 L24 88 L25.8 58 Z M42.4 58 L45 88 L40 88 L38.2 58 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth=".5" />
  <path d="M32 60 V88" stroke={FOLD} strokeWidth="1" />
  {[65, 71, 77, 83].map(y => ball(32, y, 1.3))}
  <path d="M23.4 49.2 L15.6 55.4 L26.6 62.4 L32 57.6 L37.4 62.4 L48.4 55.4 L40.6 49.2 Q32 58.2 23.4 49.2 Z" fill={CREAM} stroke="#cfc5b0" strokeWidth=".7" strokeLinejoin="round" />
  <path d="M17.6 55.6 L26.4 61 M46.4 55.6 L37.6 61" stroke="#cfc5b0" strokeWidth=".6" fill="none" />
</>

/* ---- What they hold, at the edge of the picture. */

/** King: a sceptre topped with the suit. */
const sceptre = (suit: number, fill: string): ReactNode => <>
  <path d="M61.4 70 V20.6" stroke={GOLD_DARK} strokeWidth="2.6" strokeLinecap="round" />
  <path d="M61.4 70 V20.6" stroke={GOLD} strokeWidth="1.5" strokeLinecap="round" />
  <path d="M58.4 21.4 H64.4" stroke={GOLD_DARK} strokeWidth="2.6" strokeLinecap="round" /><path d="M58.6 21.4 H64.2" stroke={GOLD_LIGHT} strokeWidth="1.4" strokeLinecap="round" />
  <Pip suit={suit} x={56.4} y={9.4} s={10} fill={fill} />
  <g transform="translate(61.2 58.4)">{fist}</g>
</>

/** Queen: a rose, red for the red queen and white for the black. */
const rose = (red: boolean): ReactNode => {
  const petal = red ? '#d4372f' : CREAM, line = red ? '#8f1f1a' : '#b3a385'
  return <>
    <path d="M2.6 70 Q1.4 50 2.8 31" stroke="#2f6b34" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <path d="M2.4 47 Q8.2 45.4 9.6 40.4 Q3.8 41 2.4 47 Z M2.2 41 Q-3 38.6 -3.6 34 Q1.6 35.4 2.2 41 Z" fill="#4f9a48" stroke="#2f6b34" strokeWidth=".5" strokeLinejoin="round" />
    <circle cx="2.8" cy="26.4" r="5.2" fill={petal} stroke={line} strokeWidth=".7" />
    <path d="M-.8 24 Q2.8 20.6 6.4 24 Q7 28.6 2.8 30 Q-1.2 28.6 -.8 24 Z M1.2 25 Q2.8 23.4 4.6 25 Q4.8 27.4 2.8 28 Q1 27.4 1.2 25 Z"
      fill="none" stroke={line} strokeWidth=".7" strokeLinejoin="round" />
    <g transform="translate(2.8 58.4)">{fist}</g>
  </>
}

/** One of the family dressed for court, on the 64 by 64 picture (the clothes run on below it). */
function figure(rank: number, suit: number, fill: string, holding: boolean): ReactNode {
  const id = courtPerson(rank, suit)
  const p = PEOPLE.find(x => x.id === id)!
  const [x, y, size] = HEADS[id]
  const red = suit === 1 || suit === 3
  return person({
    ...p.face,
    top: rank === 12 ? kingRobe(fill) : rank === 11 ? queenRobe(fill) : jackRobe(fill),
    extra: <>
      <g transform={`translate(${x} ${y}) scale(${size})`}>{rank === 12 ? kingCrown : rank === 11 ? queenCrown : jackCap(fill)}</g>
      {holding && (rank === 12 ? sceptre(suit, fill) : rank === 11 ? rose(red) : null)}
    </>,
  })
}

/** Faint lattice behind the figure, like the ground of a printed court card. */
const LATTICE = Array.from({ length: 15 }, (_, i) => `M${-60 + i * 12} 0 l120 120 M${i * 12} 0 l-120 120`).join(' ')

/** A full court card: the person twice, head to head, inside a gold frame. Drawn on the 100 by 140 card. */
export function FamilyCourt({ rank, suit, fill }: { rank: number; suit: number; fill: string }) {
  const red = suit === 1 || suit === 3
  const half = <>
    <svg x="20.5" y="11.5" width="59" height="58.5" viewBox="-6 -5.4 76 75.4">{figure(rank, suit, fill, true)}</svg>
    {/* The king carries his suit on the sceptre; the others have it in the corner away from what they hold or wear. */}
    {rank !== 12 && <Pip suit={suit} x={rank === 11 ? 68 : 22.6} y={14} s={9.4} fill={fill} />}
  </>
  return (
    <g>
      <rect x="19" y="10" width="62" height="120" rx="5" fill={red ? '#fbeee6' : '#e8edf3'} />
      <svg x="20" y="11" width="60" height="118" viewBox="0 0 60 118"><path d={LATTICE} stroke={fill} strokeOpacity=".09" strokeWidth=".7" fill="none" /></svg>
      {half}
      <g transform="rotate(180 50 70)">{half}</g>
      <rect x="20.5" y="68.3" width="59" height="3.4" fill={GOLD} stroke={GOLD_DARK} strokeWidth=".6" />
      <path d="M22 70 H78" stroke={GOLD_LIGHT} strokeWidth=".8" />
      <path d="M50 64.2 L55.8 70 L50 75.8 L44.2 70 Z" fill={CREAM} stroke={GOLD_DARK} strokeWidth=".8" strokeLinejoin="round" />
      <Pip suit={suit} x={47} y={67} s={6} fill={fill} />
      <rect x="19" y="10" width="62" height="120" rx="5" fill="none" stroke={GOLD_DARK} strokeWidth="2.2" />
      <rect x="19" y="10" width="62" height="120" rx="5" fill="none" stroke={GOLD} strokeWidth="1.3" />
      <rect x="21.4" y="12.4" width="57.2" height="115.2" rx="3.2" fill="none" stroke={fill} strokeOpacity=".3" strokeWidth=".5" />
    </g>
  )
}

/** For small cards: the person alone, lower right, leaving the corner index clear. */
export function FamilyBust({ rank, suit, fill }: { rank: number; suit: number; fill: string }) {
  return <g transform="translate(30.4 50) scale(1.16)">{figure(rank, suit, fill, false)}</g>
}
