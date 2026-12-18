import type { ReactNode } from 'react'
import type { Emote } from '../../net/types'

/**
 * Head and shoulders drawings on the same 64 x 64 grid as the other presets.
 * Every face shares one skeleton (head, ears, neck, eyes); hair, glasses, beard and top make the person.
 * Reactions change only eyes, brows and mouth, and may add a hand, so every person has all of them.
 */
export const INK = '#1d1b19'
export const CREAM = '#fffdf8'
// Faces made in the app set these four on a group around the drawing, so hands and eyelids match too.
export const SKIN = 'var(--skin, #f3c6a8)'
export const SHADE = 'var(--skin-shade, #e0a88a)'
const SKIN_LINE = 'var(--skin-line, #c98a6b)'
const BLUSH = 'var(--skin-blush, #e2806f)'

const HEAD = 'M18 27 Q18 13 32 13 Q46 13 46 27 L46 33 Q46 48 32 48 Q18 48 18 33 Z'

const BROWS = 'M22.4 25.4 Q25.4 23.8 28.2 25.2 M35.8 25.2 Q38.6 23.8 41.6 25.4'
const dots = (dx = 0, dy = 0) =>
  <><circle cx={25.4 + dx} cy={30.4 + dy} r="2.2" fill={INK} /><circle cx={38.6 + dx} cy={30.4 + dy} r="2.2" fill={INK} /></>

export interface Face {
  /** Behind the head: long hair. */
  back?: ReactNode
  /** Clothes, over the shoulders shape. */
  top: ReactNode
  /** On the skin, under eyes and mouth: beard or stubble. */
  beard?: ReactNode
  /** Skin around the mouth, for full beards. */
  lips?: ReactNode
  mouth: ReactNode
  eyes?: ReactNode
  /** Path of both brows. */
  brows?: string
  brow: string
  glasses?: ReactNode
  /** Over the forehead. */
  hair: ReactNode
  /** Over everything, for example earrings. */
  extra?: ReactNode
}

export function person({ back, top, beard, lips, mouth, eyes = dots(), brow, brows = BROWS, glasses, hair, extra }: Face): ReactNode {
  return <>
    {back}
    <path d="M26 42 L38 42 L38 52 Q32 58 26 52 Z" fill={SHADE} />
    {top}
    <ellipse cx="17.6" cy="31" rx="2.8" ry="4" fill={SHADE} /><ellipse cx="46.4" cy="31" rx="2.8" ry="4" fill={SHADE} />
    <path d={HEAD} fill={SKIN} />
    <circle cx="22.6" cy="36" r="2.8" fill={BLUSH} opacity=".4" /><circle cx="41.4" cy="36" r="2.8" fill={BLUSH} opacity=".4" />
    {beard}
    {lips}
    {mouth}
    <path d="M30.6 35.6 Q32 37 33.4 35.6" stroke={SHADE} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d={brows} stroke={brow} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {glasses}
    {eyes}
    {hair}
    {extra}
  </>
}

const SHOULDERS = 'M6 66 Q7 53 24 50.5 Q32 58 40 50.5 Q57 53 58 66 Z'
export const shoulders = (fill: string) => <path d={SHOULDERS} fill={fill} />

/** Open shirt collar over the shoulders. */
export const collar = (shirt: string, edge: string) => <>
  {shoulders(shirt)}
  <path d="M25 50 L32 61 L39 50 L37 49 L27 49 Z" fill={SHADE} />
  <path d="M25 48.5 L19 53 L27 60 L32 60.5 Z M39 48.5 L45 53 L37 60 L32 60.5 Z" fill={edge} />
</>

export const squareGlasses = (frame: string, width = 1.8) =>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth={width} strokeLinejoin="round">
    <rect x="19.6" y="26.4" width="10.8" height="8" rx="2.4" /><rect x="33.6" y="26.4" width="10.8" height="8" rx="2.4" />
    <path d="M30.4 29 Q32 28 33.6 29 M19.6 28.6 L17 28 M44.4 28.6 L47 28" fill="none" strokeLinecap="round" />
  </g>

export const roundGlasses = (frame: string, width = 1.8) =>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth={width}>
    <circle cx="25.2" cy="30.6" r="5.5" /><circle cx="38.8" cy="30.6" r="5.5" />
    <path d="M30.6 29.6 Q32 28.4 33.4 29.6 M19.7 29.8 L17 29 M44.3 29.8 L47 29" fill="none" strokeLinecap="round" />
  </g>

/** Solid bar along the top, thin wire below. */
export const halfRims = (frame: string) => <>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth=".9">
    <rect x="19.6" y="27" width="10.8" height="7" rx="1.6" /><rect x="33.6" y="27" width="10.8" height="7" rx="1.6" />
  </g>
  <path d="M17 27 L30.4 27.2 M33.6 27.2 L47 27 M30.4 28.4 Q32 27.4 33.6 28.4" stroke={frame} strokeWidth="2" fill="none" strokeLinecap="round" />
</>

export const smile = (colour = '#a8483f') =>
  <path d="M27 40.6 Q32 44.6 37 40.6" stroke={colour} strokeWidth="2" fill="none" strokeLinecap="round" />

/** Open smile showing teeth. */
export const grin = <>
  <path d="M25.4 39.4 Q32 41 38.6 39.4 Q37.6 45.4 32 45.4 Q26.4 45.4 25.4 39.4 Z" fill="#a8483f" />
  <path d="M26.2 39.9 Q32 41.2 37.8 39.9 Q37 42.8 32 42.8 Q27 42.8 26.2 39.9 Z" fill={CREAM} />
</>

export const curls = (fill: string, dots: [number, number, number][]) =>
  <g fill={fill}>{dots.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>

export const curlLines = (stroke: string, d: string) =>
  <path d={d} stroke={stroke} strokeWidth="1.5" fill="none" strokeLinecap="round" />

/** Bucket hat covered in baked beans: [x, y, turn] for each bean. */
const BEANS: [number, number, number][] = [
  [22.4, 7.4, -35], [29.4, 5.4, 12], [36.6, 5.6, -18], [42, 9, 50],
  [20.6, 13.4, 60], [26.4, 11.4, -8], [33, 10.8, 32], [38.6, 13.2, -28], [44, 15, 78],
  [26, 16.6, 22], [32.6, 16.4, -14],
  [14, 20.2, -38], [19.8, 18.8, 4], [39, 18.4, 14], [45.2, 19.4, -6], [50.4, 20.8, 40],
]
/** One baked bean, centred on 0,0 and about 7 wide. */
export const bean = <>
  <path d="M-3.4 .3 C-3.7 -3 3.7 -3 3.4 .3 C3.2 2.6 1.3 2.5 0 1.8 C-1.3 2.5 -3.2 2.6 -3.4 .3 Z" fill="#f0964a" stroke="#a8330c" strokeWidth=".6" />
  <path d="M-1.9 -.7 Q-1.1 -1.4 0 -1.4" stroke="#ffd7a3" strokeWidth=".8" fill="none" strokeLinecap="round" />
</>
const beanHat = <>
  <path d="M7 26 Q13 19 18 18 L46 18 Q51 19 57 26 Q45 21.6 32 21.6 Q19 21.6 7 26 Z" fill="#1f7a78" />
  <path d="M16.4 16.6 Q16.8 5 22 3 Q32 .4 42 3 Q47.2 5 47.6 16.6 Q53 18.4 57 26 Q45 19.8 32 19.8 Q19 19.8 7 26 Q11 18.4 16.4 16.6 Z" fill="#d24a12" />
  {BEANS.map(([x, y, turn]) => <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>{bean}</g>)}
</>

export const line = (d: string, stroke = '#a8483f', width = 2) =>
  <path d={d} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />

const BROWS_UP = 'M22.2 23.6 Q25.4 21.6 28.4 23.2 M35.6 23.2 Q38.6 21.6 41.8 23.6'
const BROWS_ONE_UP = 'M22.2 26 Q25.4 25 28.4 25.8 M35.6 23.4 Q38.6 21 41.8 23'
const BROWS_WORRIED = 'M21.8 26.2 Q24.6 24.8 28.2 22.8 M35.8 22.8 Q39.4 24.8 42.2 26.2'
const BROWS_FLAT = 'M21.8 25.6 L28.6 26 M35.4 26 L42.2 25.6'

const happyEyes = line('M22.8 31.4 Q25.4 28 28 31.4 M36 31.4 Q38.6 28 41.2 31.4', INK, 2.1)
const winceEyes = line('M23.2 28.4 L27.4 30.6 L23.2 32.8 M40.8 28.4 L36.6 30.6 L40.8 32.8', INK, 2.1)
const wink = <><circle cx="25.4" cy="30.4" r="2.2" fill={INK} />{line('M36 31.2 Q38.6 28.4 41.2 31.2', INK, 2.1)}</>
/** Unimpressed: the top half of each eye is covered. */
const halfEyes = <>{dots(0, .5)}<path d="M22.6 27.8 H28.2 V30.5 H22.6 Z M35.8 27.8 H41.4 V30.5 H35.8 Z" fill={SKIN} />{line('M22.6 30.5 H28.2 M35.8 30.5 H41.4', INK, 1.4)}</>

const bigLaugh = <>
  <path d="M24.4 38.6 Q32 40.4 39.6 38.6 Q39 47.4 32 47.4 Q25 47.4 24.4 38.6 Z" fill="#7c2a26" />
  <path d="M25.2 39 Q32 40.8 38.8 39 L38.2 41.4 Q32 42.8 25.8 41.4 Z" fill={CREAM} />
  <path d="M27.4 45.4 Q32 42.4 36.6 45.4 Q34.8 47.2 32 47.2 Q29.2 47.2 27.4 45.4 Z" fill="#e0746a" />
</>
const grimace = <>
  <rect x="25.6" y="38.8" width="12.8" height="5.2" rx="2.4" fill={CREAM} stroke="#a8483f" strokeWidth="1.4" />
  {line('M28.8 39.4 V43.4 M32 39.4 V43.4 M35.2 39.4 V43.4 M26.4 41.4 H37.6', '#c9b8ac', .7)}
</>
const pout = line('M27 43 Q32 39 37 43', '#a8483f', 2.2)

const tears = <g fill="#8fd0ff" className="fx-tears">
  <path d="M19.8 31.6 Q16.6 36 19.4 37 Q22 36.4 19.8 31.6 Z" /><path d="M44.2 31.6 Q47.4 36 44.6 37 Q42 36.4 44.2 31.6 Z" />
</g>
const sparkles = <g fill="#ffe08a" className="fx-sparkle">
  {[[9, 16, 1], [55, 15, 1.2], [56, 40, .8], [8, 42, .8]].map(([x, y, k]) =>
    <path key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${k})`} d="M0 -4.4 L1.2 -1.2 L4.4 0 L1.2 1.2 L0 4.4 L-1.2 1.2 L-4.4 0 L-1.2 -1.2 Z" />)}
</g>

/** Closed hand about 11 wide, centred on 0,0. */
export const fist = <>
  <rect x="-5.6" y="-4.6" width="11.2" height="10" rx="4" fill={SKIN} stroke={SKIN_LINE} strokeWidth=".9" />
  {line('M-2 -1.8 H4.6 M-2 .8 H4.6 M-2 3.2 H4', SKIN_LINE, .9)}
</>
const thumbsUp = <g className="fx-thumb"><g transform="translate(49.6 50)">
  <path d="M-4.8 -2 Q-4.6 -6.4 -3.6 -10.4 Q-2.8 -12.8 -.8 -12 Q1 -11.2 .6 -8.4 L-.2 -3 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth=".9" />
  {fist}
</g></g>
const wave = <g className="fx-wave"><g transform="translate(51 47) rotate(14)">
  <g fill={SKIN} stroke={SKIN_LINE} strokeWidth=".8">
    <rect x="-5.2" y="-11" width="3" height="10" rx="1.5" /><rect x="-2.2" y="-12.4" width="3" height="11" rx="1.5" />
    <rect x=".8" y="-12" width="3" height="11" rx="1.5" /><rect x="3.6" y="-10" width="2.8" height="9" rx="1.4" />
    <rect x="-9.4" y="-4" width="3" height="8" rx="1.5" transform="rotate(-38 -7 0)" />
  </g>
  <rect x="-5.2" y="-4.4" width="11.6" height="11" rx="4.4" fill={SKIN} />
</g></g>
/** Finger and thumb on the chin. */
const chinHand = <g transform="translate(36 53)">
  <path d="M-5.8 -2 Q-8 -6.4 -5.4 -7 Q-3.4 -7.2 -2 -3.4 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth=".9" />
  <path d="M1 -3.4 Q4.4 -9.4 6.4 -8 Q8 -6.6 4.8 -1.8 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth=".9" />
  {fist}
</g>

const MOODS: Record<Emote, Partial<Face>> = {
  hello: { mouth: grin, brows: BROWS_UP, extra: wave },
  nice: { mouth: line('M26 40 Q32 45.4 38 40'), eyes: wink, extra: thumbsUp },
  lucky: { mouth: line('M27.4 42.4 Q33.4 43.4 37.6 39.4'), eyes: dots(1.7, .2), brows: BROWS_ONE_UP },
  ouch: { mouth: grimace, eyes: winceEyes, brows: BROWS_WORRIED },
  thinking: { mouth: line('M29 42 L35.4 41.2'), eyes: dots(1.2, -1.5), brows: BROWS_ONE_UP, extra: chinHand },
  hurry: { mouth: line('M27.4 42 H36.6'), eyes: halfEyes, brows: BROWS_FLAT },
  laugh: { mouth: bigLaugh, eyes: happyEyes, brows: BROWS_UP, extra: tears },
  gg: { mouth: grin, eyes: happyEyes, brows: BROWS_UP, extra: sparkles },
}

/** Alex's hair with nothing on it. */
const ALEX_HAIR = <path d="M16.6 29 Q14 16 22 11 Q30 5 40 7.4 Q50 11 47.4 29 L45.6 28 Q46 21 42.6 17.6 Q33 20 24.4 17.4 Q19 20 18.6 28 Z" fill="#54361f" />

export const PEOPLE: {
  id: string; label: string; bg: string; face: Face; moods?: Partial<Record<Emote, Partial<Face>>>
  /** For a person drawn in a hat of their own: how they look without it, so another hat can go on. */
  bare?: Partial<Face>
}[] = [
  {
    id: 'alex', label: 'Alex', bg: '#8a5a1a',
    face: {
      top: shoulders(CREAM),
      beard: <path d="M18 30 Q20 37 24.5 37.6 Q28 36.8 32 37.8 Q36 36.8 39.5 37.6 Q44 37 46 30 L46 34 Q46 49.5 32 49.5 Q18 49.5 18 34 Z" fill="#6d4a33" />,
      lips: <path d="M26 39.6 Q32 38.4 38 39.6 Q37 44.6 32 44.6 Q27 44.6 26 39.6 Z" fill={SKIN} />,
      mouth: smile(),
      brow: '#54361f',
      hair: <>
        <path d="M16.6 29 Q15.6 23 18 18 L46 18 Q48.4 23 47.4 29 L45.6 28 Q45.8 24 44.8 21 L19.2 21 Q18.4 24 18.6 28 Z" fill="#54361f" />
        {beanHat}
      </>,
    },
    bare: { hair: ALEX_HAIR },
    moods: {
      // Tips the hat.
      hello: {
        hair: <>
          {ALEX_HAIR}
          <g className="fx-hat"><g transform="translate(38.6 10.4) rotate(16) scale(.72) translate(-32 -14)">{beanHat}</g></g>
        </>,
        extra: <g className="fx-hat"><g transform="translate(55 22.6) rotate(-14)">{fist}</g></g>,
      },
    },
  },
  {
    id: 'rachel', label: 'Rachel', bg: '#6b3a4a',
    face: {
      back: <path d="M32 7 Q12 7 13.4 30 Q13.6 46 9.6 58 Q18 63 25 58 L39 58 Q46 63 54.4 58 Q50.4 46 50.6 30 Q52 7 32 7 Z" fill="#cda35a" />,
      top: <>{shoulders('#2f72d0')}<path d="M25 50.4 L32 61 L39 50.4 Z" fill={SHADE} /></>,
      mouth: grin,
      brow: '#8d6a3c',
      hair: <>
        <path d="M32 9 Q15.4 8.6 15.2 28 Q15 46 11.4 57 Q17 60 20.8 57 Q21.4 46 18.8 34 Q18.4 20 32 14.6 Q45.6 20 45.2 34 Q42.6 46 43.2 57 Q47 60 52.6 57 Q49 46 48.8 28 Q48.6 8.6 32 9 Z" fill="#e3bf74" />
        <path d="M32 9.4 L32 14.4" stroke="#a9834a" strokeWidth="1.6" strokeLinecap="round" />
      </>,
    },
    moods: {
      gg: { mouth: <g transform="translate(-6.4 -8.2) scale(1.2)">{grin}</g>, extra: sparkles },
    },
  },
  {
    id: 'jack', label: 'Jack', bg: '#3d5a73',
    face: {
      back: curls('#c07a3c', [[12.4, 21, 7], [9.6, 30, 6.4], [12, 39, 6], [51.6, 21, 7], [54.4, 30, 6.4], [52, 39, 6]]),
      top: <>{shoulders('#26242a')}<path d="M22 51 L32 63 L42 51" stroke="#45424c" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
      mouth: <path d="M26.4 40.8 Q32.6 45.4 38 39.4" stroke="#a8483f" strokeWidth="2" fill="none" strokeLinecap="round" />,
      brow: '#b5713c',
      glasses: roundGlasses('#e9eef2', 1.6),
      hair: <>
        <path d="M14 20 Q16 6 32 5 Q48 6 50 20 L43 21 L21 21 Z" fill="#e09a52" />
        {curls('#e09a52', [[14.6, 15.4, 6.8], [20.6, 8.8, 6.8], [28.6, 6, 6.4], [37, 6.4, 6.4], [44.6, 10.4, 6.8], [50, 17.4, 6.2], [21.4, 18.4, 5.2], [28.6, 18.6, 5], [35.6, 17.4, 5.2], [42.6, 19.4, 4.8], [14.4, 25, 4.8], [50, 25.6, 4.6], [13.8, 33, 3.8], [50.4, 33.4, 3.8]])}
        {curlLines('#b5713c', 'M12.6 15.6 Q16 11.4 19 15.2 M21.6 8.6 Q25 4.8 28 9 M33 7.4 Q36.6 4.2 39.4 8.4 M43 12.4 Q46.6 9.6 49 13.8 M23 20 Q25.8 16 29 19.6 M34 18.6 Q37 14.8 40 18.4 M12.4 26 Q14.6 23 17 25.8 M47.4 26.4 Q49.6 23.6 52 26.4')}
      </>,
    },
    moods: {
      laugh: { extra: <>{tears}{sparkles}</> },
    },
  },
  {
    id: 'adam', label: 'Adam', bg: '#2f5d43',
    face: {
      top: collar('#56637a', '#6b7991'),
      beard: <path d="M18 33 Q20 39.6 25.6 39.6 Q32 37 38.4 39.6 Q44 39.6 46 33 Q46 48 32 48 Q18 48 18 33 Z" fill="#a0744f" opacity=".36" />,
      mouth: <path d="M27 42 Q33 42.6 37 40.4" stroke="#a8483f" strokeWidth="2" fill="none" strokeLinecap="round" />,
      brow: '#54402c',
      glasses: halfRims('#23262e'),
      hair: <>
        <path d="M17 28.6 Q15.8 19 19 14.6 L45 14.6 Q48.2 19 47 28.6 L45.7 27.6 Q45.8 21.6 43.8 18.4 L20.2 18.4 Q18.2 21.6 18.3 27.6 Z" fill="#54402c" />
        <path d="M19 18 Q20 10 32 9.4 Q44 10 45 18 Z" fill="#75593d" />
        {curls('#75593d', [[19.4, 16.4, 3.5], [22, 12.2, 3.8], [27, 9.6, 3.9], [32.6, 8.8, 3.9], [38, 9.8, 3.9], [42.6, 12.6, 3.8], [44.8, 16.6, 3.4], [24.2, 18.2, 3.2], [29.4, 18.4, 3.2], [34.8, 18.2, 3.2], [40, 18.2, 3.2]])}
        {curlLines('#54402c', 'M21.4 14.6 Q23.6 11.8 26 14 M28.4 10.8 Q31 8.4 33.4 11.2 M37 12.6 Q39.6 10.2 41.8 13 M26.4 18.6 Q28.6 15.8 31 18 M34.6 18 Q37 15.4 39.4 17.8')}
      </>,
    },
    moods: {
      // The thumbs up with a straight face.
      nice: { eyes: dots(), brows: BROWS_ONE_UP, mouth: pout },
      hurry: { mouth: pout },
    },
  },
  {
    id: 'simon', label: 'Simon', bg: '#1f3f5c',
    face: {
      top: collar('#f3eee4', CREAM),
      beard: <path d="M18 29 Q19.6 36.6 24.5 37.4 Q28 36.4 32 37.6 Q36 36.4 39.5 37.4 Q44.4 36.6 46 29 L46.1 34 Q46 49.4 32 49.4 Q18 49.4 17.9 34 Z" fill="#b5602f" />,
      lips: <path d="M26 39.8 Q32 38.4 38 39.8 Q37 44.8 32 44.8 Q27 44.8 26 39.8 Z" fill={SKIN} />,
      mouth: smile(),
      brow: '#a8643a',
      glasses: squareGlasses(INK, 2),
      hair: <path d="M17 28 Q14.6 11 32 10.6 Q49.4 11 47 28 L45.8 27 Q46 20.6 42.8 17.4 Q38 15.4 32 16 Q26 15.4 21.2 17.4 Q18 20.6 18.2 27 Z" fill="#c08350" />,
    },
    moods: {
      // In the graduation cap.
      gg: {
        hair: <>
          <path d="M17 28 Q14.6 11 32 10.6 Q49.4 11 47 28 L45.8 27 Q46 20.6 42.8 17.4 Q38 15.4 32 16 Q26 15.4 21.2 17.4 Q18 20.6 18.2 27 Z" fill="#c08350" />
          <path d="M17.4 10 L46.6 10 L47 18.6 Q32 14.4 17 18.6 Z" fill="#b3211c" />
          <path d="M32 1 L57 8.6 L32 15.4 L7 8.6 Z" fill="#dd332b" />
          <path d="M32 8 L51 11 L51 18" stroke="#f0b23e" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M49.6 17 L52.4 17 L53 22.6 L49 22.6 Z" fill="#f0b23e" />
        </>,
      },
    },
  },
  {
    id: 'helena', label: 'Helena', bg: '#4b2f5e',
    face: {
      back: curls('#b58a55', [[15, 20, 6.6], [12, 29, 6.4], [13.4, 38, 6.4], [11.4, 47, 6.4], [15, 55, 6], [49, 20, 6.6], [52, 29, 6.4], [50.6, 38, 6.4], [52.6, 47, 6.4], [49, 55, 6]]),
      top: <>{shoulders('#2f7f92')}<path d="M23.6 50.6 Q24 61 32 61 Q40 61 40.4 50.6 Z" fill={SHADE} /></>,
      mouth: smile(),
      brow: '#8a6844',
      glasses: roundGlasses('#23202a'),
      hair: <>
        <path d="M32 7.6 Q12 7 14.4 29 Q11.6 38 14.6 45 Q12.6 51 15.4 57 Q19.6 55 19.4 49 Q21.6 42 18.6 35 Q18.4 19 32 15 Q45.6 19 45.4 35 Q42.4 42 44.6 49 Q44.4 55 48.6 57 Q51.4 51 49.4 45 Q52.4 38 49.6 29 Q52 7 32 7.6 Z" fill="#cfa46a" />
        {curlLines('#a17a48', 'M20 18 Q23.6 12.6 29 11.4 M44 18 Q40.4 12.6 35 11.4 M15.8 28 Q18.6 33 16 38 Q14.4 43 17 48 M48.2 28 Q45.4 33 48 38 Q49.6 43 47 48')}
      </>,
    },
    moods: {
      // Looks over the top of the glasses.
      thinking: { glasses: <g transform="translate(0 5)">{roundGlasses('#23202a')}</g>, eyes: dots(0, -1.6) },
    },
  },
  {
    id: 'richard', label: 'Richard', bg: '#7d2b27',
    face: {
      top: <>
        {shoulders('#26262a')}
        <path d="M21 51.4 Q32 60 43 51.4 L47 66 L17 66 Z" fill="#9a9ca3" />
        <path d="M23.4 51 Q32 59.6 40.6 51" stroke="#26262a" strokeWidth="2.6" fill="none" />
      </>,
      beard: <path d="M18 32 Q20.6 38.4 26 38.4 Q32 36.6 38 38.4 Q43.4 38.4 46 32 L46 34 Q46 48 32 48 Q18 48 18 34 Z" fill="#8d8780" opacity=".5" />,
      mouth: smile(),
      brow: '#3b2f29',
      glasses: squareGlasses('#1f2a44', 2),
      hair: <>
        <path d="M17 28 Q14.4 9.6 32 9 Q49.6 9.6 47 28 L45.8 27 Q46 21 43 17.6 Q38 18.6 32 17.4 Q26 18.6 21 17.6 Q18 21 18.2 27 Z" fill="#3b2f29" />
        <path d="M17.4 27 Q16.8 22 18.8 18.6 L20.4 19 Q18.4 22.4 18.3 27 Z M46.6 27 Q47.2 22 45.2 18.6 L43.6 19 Q45.6 22.4 45.7 27 Z" fill="#8d8780" />
      </>,
    },
    moods: {
      lucky: { brows: 'M22 26.2 Q25.4 25.2 28.4 25.8 M35.6 22.4 Q38.6 19.6 42 21.8' },
    },
  },
]

export const withMood = (face: Face, mood: Emote): Face => ({ ...face, ...MOODS[mood] })

/**
 * A person without their own hat, with a reaction or not, ready for a Santa hat or a paper crown.
 * Null for everyone who is drawn bare-headed anyway. Reactions that use the person's own hat fall back to the plain one.
 */
export function bareArt(id: string, mood?: Emote): ReactNode | null {
  const p = PEOPLE.find(x => x.id === id)
  return p?.bare ? person({ ...(mood ? withMood(p.face, mood) : p.face), ...p.bare }) : null
}

/** A person showing a reaction, or null when the picture is not one of the people. */
export function moodArt(id: string, mood: Emote): ReactNode | null {
  const p = PEOPLE.find(x => x.id === id)
  return p ? person({ ...withMood(p.face, mood), ...p.moods?.[mood] }) : null
}
