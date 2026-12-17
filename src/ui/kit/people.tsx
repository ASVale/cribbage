import type { ReactNode } from 'react'

/**
 * Head and shoulders drawings on the same 64 x 64 grid as the other presets.
 * Every face shares one skeleton (head, ears, neck, eyes); hair, glasses, beard and top make the person.
 */
const INK = '#1d1b19'
const CREAM = '#fffdf8'
const SKIN = '#f3c6a8'
const SHADE = '#e0a88a'
const BLUSH = '#e2806f'

const HEAD = 'M18 27 Q18 13 32 13 Q46 13 46 27 L46 33 Q46 48 32 48 Q18 48 18 33 Z'

interface Face {
  /** Behind the head: long hair. */
  back?: ReactNode
  /** Clothes, over the shoulders shape. */
  top: ReactNode
  /** On the skin, under eyes and mouth: beard or stubble. */
  beard?: ReactNode
  mouth: ReactNode
  brow: string
  glasses?: ReactNode
  /** Over the forehead. */
  hair: ReactNode
  /** Over everything, for example earrings. */
  extra?: ReactNode
}

function person({ back, top, beard, mouth, brow, glasses, hair, extra }: Face): ReactNode {
  return <>
    {back}
    <path d="M26 42 L38 42 L38 52 Q32 58 26 52 Z" fill={SHADE} />
    {top}
    <ellipse cx="17.6" cy="31" rx="2.8" ry="4" fill={SHADE} /><ellipse cx="46.4" cy="31" rx="2.8" ry="4" fill={SHADE} />
    <path d={HEAD} fill={SKIN} />
    <circle cx="22.6" cy="36" r="2.8" fill={BLUSH} opacity=".4" /><circle cx="41.4" cy="36" r="2.8" fill={BLUSH} opacity=".4" />
    {beard}
    {mouth}
    <path d="M30.6 35.6 Q32 37 33.4 35.6" stroke={SHADE} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M22.4 25.4 Q25.4 23.8 28.2 25.2 M35.8 25.2 Q38.6 23.8 41.6 25.4" stroke={brow} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {glasses}
    <circle cx="25.4" cy="30.4" r="2.2" fill={INK} /><circle cx="38.6" cy="30.4" r="2.2" fill={INK} />
    {hair}
    {extra}
  </>
}

const SHOULDERS = 'M6 66 Q7 53 24 50.5 Q32 58 40 50.5 Q57 53 58 66 Z'
const shoulders = (fill: string) => <path d={SHOULDERS} fill={fill} />

/** Open shirt collar over the shoulders. */
const collar = (shirt: string, edge: string) => <>
  {shoulders(shirt)}
  <path d="M25 50 L32 61 L39 50 L37 49 L27 49 Z" fill={SHADE} />
  <path d="M25 48.5 L19 53 L27 60 L32 60.5 Z M39 48.5 L45 53 L37 60 L32 60.5 Z" fill={edge} />
</>

const squareGlasses = (frame: string, width = 1.8) =>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth={width} strokeLinejoin="round">
    <rect x="19.6" y="26.4" width="10.8" height="8" rx="2.4" /><rect x="33.6" y="26.4" width="10.8" height="8" rx="2.4" />
    <path d="M30.4 29 Q32 28 33.6 29 M19.6 28.6 L17 28 M44.4 28.6 L47 28" fill="none" strokeLinecap="round" />
  </g>

const roundGlasses = (frame: string, width = 1.8) =>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth={width}>
    <circle cx="25.2" cy="30.6" r="5.5" /><circle cx="38.8" cy="30.6" r="5.5" />
    <path d="M30.6 29.6 Q32 28.4 33.4 29.6 M19.7 29.8 L17 29 M44.3 29.8 L47 29" fill="none" strokeLinecap="round" />
  </g>

/** Solid bar along the top, thin wire below. */
const halfRims = (frame: string) => <>
  <g fill="rgb(255 255 255 / .22)" stroke={frame} strokeWidth=".9">
    <rect x="19.6" y="27" width="10.8" height="7" rx="1.6" /><rect x="33.6" y="27" width="10.8" height="7" rx="1.6" />
  </g>
  <path d="M17 27 L30.4 27.2 M33.6 27.2 L47 27 M30.4 28.4 Q32 27.4 33.6 28.4" stroke={frame} strokeWidth="2" fill="none" strokeLinecap="round" />
</>

const smile = (colour = '#a8483f') =>
  <path d="M27 40.6 Q32 44.6 37 40.6" stroke={colour} strokeWidth="2" fill="none" strokeLinecap="round" />

/** Open smile showing teeth. */
const grin = <>
  <path d="M25.4 39.4 Q32 41 38.6 39.4 Q37.6 45.4 32 45.4 Q26.4 45.4 25.4 39.4 Z" fill="#a8483f" />
  <path d="M26.2 39.9 Q32 41.2 37.8 39.9 Q37 42.8 32 42.8 Q27 42.8 26.2 39.9 Z" fill={CREAM} />
</>

const curls = (fill: string, dots: [number, number, number][]) =>
  <g fill={fill}>{dots.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>

const curlLines = (stroke: string, d: string) =>
  <path d={d} stroke={stroke} strokeWidth="1.5" fill="none" strokeLinecap="round" />

/** Bucket hat covered in baked beans: [x, y, turn] for each bean. */
const BEANS: [number, number, number][] = [
  [22.4, 7.4, -35], [29.4, 5.4, 12], [36.6, 5.6, -18], [42, 9, 50],
  [20.6, 13.4, 60], [26.4, 11.4, -8], [33, 10.8, 32], [38.6, 13.2, -28], [44, 15, 78],
  [26, 16.6, 22], [32.6, 16.4, -14],
  [14, 20.2, -38], [19.8, 18.8, 4], [39, 18.4, 14], [45.2, 19.4, -6], [50.4, 20.8, 40],
]
const beanHat = <>
  <path d="M7 26 Q13 19 18 18 L46 18 Q51 19 57 26 Q45 21.6 32 21.6 Q19 21.6 7 26 Z" fill="#1f7a78" />
  <path d="M16.4 16.6 Q16.8 5 22 3 Q32 .4 42 3 Q47.2 5 47.6 16.6 Q53 18.4 57 26 Q45 19.8 32 19.8 Q19 19.8 7 26 Q11 18.4 16.4 16.6 Z" fill="#d24a12" />
  {BEANS.map(([x, y, turn]) =>
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path d="M-3.4 .3 C-3.7 -3 3.7 -3 3.4 .3 C3.2 2.6 1.3 2.5 0 1.8 C-1.3 2.5 -3.2 2.6 -3.4 .3 Z" fill="#f0964a" stroke="#a8330c" strokeWidth=".6" />
      <path d="M-1.9 -.7 Q-1.1 -1.4 0 -1.4" stroke="#ffd7a3" strokeWidth=".8" fill="none" strokeLinecap="round" />
    </g>)}
</>

export const PEOPLE: { id: string; label: string; bg: string; art: ReactNode }[] = [
  {
    id: 'alex', label: 'Alex', bg: '#8a5a1a',
    art: person({
      top: shoulders(CREAM),
      beard: <path d="M18 30 Q20 37 24.5 37.6 Q28 36.8 32 37.8 Q36 36.8 39.5 37.6 Q44 37 46 30 L46 34 Q46 49.5 32 49.5 Q18 49.5 18 34 Z" fill="#6d4a33" />,
      mouth: <><path d="M26 39.6 Q32 38.4 38 39.6 Q37 44.6 32 44.6 Q27 44.6 26 39.6 Z" fill={SKIN} />{smile()}</>,
      brow: '#54361f',
      hair: <>
        <path d="M16.6 29 Q15.6 23 18 18 L46 18 Q48.4 23 47.4 29 L45.6 28 Q45.8 24 44.8 21 L19.2 21 Q18.4 24 18.6 28 Z" fill="#54361f" />
        {beanHat}
      </>,
    }),
  },
  {
    id: 'rachel', label: 'Rachel', bg: '#6b3a4a',
    art: person({
      back: <path d="M32 7 Q12 7 13.4 30 Q13.6 46 9.6 58 Q18 63 25 58 L39 58 Q46 63 54.4 58 Q50.4 46 50.6 30 Q52 7 32 7 Z" fill="#cda35a" />,
      top: <>{shoulders('#2f72d0')}<path d="M25 50.4 L32 61 L39 50.4 Z" fill={SHADE} /></>,
      mouth: grin,
      brow: '#8d6a3c',
      hair: <>
        <path d="M32 9 Q15.4 8.6 15.2 28 Q15 46 11.4 57 Q17 60 20.8 57 Q21.4 46 18.8 34 Q18.4 20 32 14.6 Q45.6 20 45.2 34 Q42.6 46 43.2 57 Q47 60 52.6 57 Q49 46 48.8 28 Q48.6 8.6 32 9 Z" fill="#e3bf74" />
        <path d="M32 9.4 L32 14.4" stroke="#a9834a" strokeWidth="1.6" strokeLinecap="round" />
      </>,
    }),
  },
  {
    id: 'jack', label: 'Jack', bg: '#3d5a73',
    art: person({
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
    }),
  },
  {
    id: 'adam', label: 'Adam', bg: '#2f5d43',
    art: person({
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
    }),
  },
  {
    id: 'simon', label: 'Simon', bg: '#1f3f5c',
    art: person({
      top: collar('#f3eee4', CREAM),
      beard: <path d="M18 29 Q19.6 36.6 24.5 37.4 Q28 36.4 32 37.6 Q36 36.4 39.5 37.4 Q44.4 36.6 46 29 L46.1 34 Q46 49.4 32 49.4 Q18 49.4 17.9 34 Z" fill="#b5602f" />,
      mouth: <><path d="M26 39.8 Q32 38.4 38 39.8 Q37 44.8 32 44.8 Q27 44.8 26 39.8 Z" fill={SKIN} />{smile()}</>,
      brow: '#a8643a',
      glasses: squareGlasses(INK, 2),
      hair: <path d="M17 28 Q14.6 11 32 10.6 Q49.4 11 47 28 L45.8 27 Q46 20.6 42.8 17.4 Q38 15.4 32 16 Q26 15.4 21.2 17.4 Q18 20.6 18.2 27 Z" fill="#c08350" />,
    }),
  },
  {
    id: 'helena', label: 'Helena', bg: '#4b2f5e',
    art: person({
      back: curls('#d6cdbb', [[15, 20, 6.6], [12, 29, 6.4], [13.4, 38, 6.4], [11.4, 47, 6.4], [15, 55, 6], [49, 20, 6.6], [52, 29, 6.4], [50.6, 38, 6.4], [52.6, 47, 6.4], [49, 55, 6]]),
      top: <>{shoulders('#2f7f92')}<path d="M23.6 50.6 Q24 61 32 61 Q40 61 40.4 50.6 Z" fill={SHADE} /></>,
      mouth: smile(),
      brow: '#a99c88',
      glasses: roundGlasses('#23202a'),
      hair: <>
        <path d="M32 7.6 Q12 7 14.4 29 Q11.6 38 14.6 45 Q12.6 51 15.4 57 Q19.6 55 19.4 49 Q21.6 42 18.6 35 Q18.4 19 32 15 Q45.6 19 45.4 35 Q42.4 42 44.6 49 Q44.4 55 48.6 57 Q51.4 51 49.4 45 Q52.4 38 49.6 29 Q52 7 32 7.6 Z" fill="#ece5d6" />
        {curlLines('#c4b9a4', 'M20 18 Q23.6 12.6 29 11.4 M44 18 Q40.4 12.6 35 11.4 M15.8 28 Q18.6 33 16 38 Q14.4 43 17 48 M48.2 28 Q45.4 33 48 38 Q49.6 43 47 48')}
      </>,
    }),
  },
  {
    id: 'richard', label: 'Richard', bg: '#7d2b27',
    art: person({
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
    }),
  },
]
