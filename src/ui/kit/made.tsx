import type { CSSProperties, ReactNode } from 'react'
import type { Emote } from '../../net/types'
import { BACKGROUNDS, CLOTHES, FRAMES, HAIRS, readLook, SKINS, type Look } from './look'
import { collar, CREAM, curlLines, curls, grin, halfRims, line, person, roundGlasses, SHADE, shoulders, SKIN, squareGlasses, withMood, type Face } from './people'

/** Draws a face from its parts (look.ts) with the same skeleton as the drawn people. */

type Hair = { back?: ReactNode; hair: ReactNode }
const CAP = 'M17 28 Q14.6 11 32 10.6 Q49.4 11 47 28 L45.8 27 Q46 20.6 42.8 17.4 Q38 15.4 32 16 Q26 15.4 21.2 17.4 Q18 20.6 18.2 27 Z'
const strand = (d: string, c: string, w = 1.4) => line(d, c, w)

/** Same order as HAIR_STYLES. */
const HAIR: ((base: string, dark: string, cloth: { base: string; edge: string }) => Hair)[] = [
  () => ({ hair: null }),
  b => ({ hair: <path d="M17.6 26 Q16 11.6 32 11.4 Q48 11.6 46.4 26 L45.6 25 Q44.6 18.6 40.6 17 Q32 14.8 23.4 17 Q19.4 18.6 18.4 25 Z" fill={b} opacity=".72" /> }),
  b => ({ hair: <path d={CAP} fill={b} /> }),
  (b, d) => ({ hair: <>
    <path d="M17 28 Q13.6 9.4 31 9 Q50.4 8.6 47 28 L45.8 27 Q46.4 20.4 43.4 17.8 Q33 19.4 25.4 14.4 Q22.6 18.6 19.8 20 Q18.4 22.6 18.2 27 Z" fill={b} />
    {strand('M25.4 14.2 Q27.6 11.4 31.6 10.6 M29.4 15.6 Q35 17.4 41 16', d)}
  </> }),
  (b, d) => ({ hair: <>
    <path d="M17 28 Q15.4 18.6 18.6 15 Q18 6.4 28 6 Q35 1.8 42.4 6.4 Q48.6 9.4 45.6 15.4 Q48.4 19.4 47 28 L45.8 27 Q46 20.6 43 17.4 Q37 18.8 31 16.6 Q25 15 21.2 17.4 Q18 20.6 18.2 27 Z" fill={b} />
    {strand('M22.6 14 Q25 8.8 31 8.6 M29 14.4 Q32 8.6 39 8.8 M36.6 15.6 Q39 11.6 43 12', d)}
  </> }),
  (b, d) => ({ hair: <>
    <path d="M16.8 29 Q13.4 8.8 32 8.4 Q50.6 8.8 47.2 29 L45.6 27.6 Q46 24.6 45 22.2 Q40.6 23.8 37.4 21.8 Q33.4 24 29.2 21.8 Q25.4 24 21 22 Q18.4 24 18.4 27.6 Z" fill={b} />
    {strand('M29.2 21.6 Q27.6 17.6 29.6 13.8 M37.4 21.6 Q37.8 17.6 35.8 14', d)}
  </> }),
  (b, d) => ({ hair: <>
    <path d="M17 28.6 Q15.8 19 19 14.6 L45 14.6 Q48.2 19 47 28.6 L45.7 27.6 Q45.8 21.6 43.8 18.4 L20.2 18.4 Q18.2 21.6 18.3 27.6 Z" fill={b} />
    <path d="M19 18 Q20 10 32 9.4 Q44 10 45 18 Z" fill={b} />
    {curls(b, [[19.4, 16.4, 3.5], [22, 12.2, 3.8], [27, 9.6, 3.9], [32.6, 8.8, 3.9], [38, 9.8, 3.9], [42.6, 12.6, 3.8], [44.8, 16.6, 3.4], [24.2, 18.2, 3.2], [29.4, 18.4, 3.2], [34.8, 18.2, 3.2], [40, 18.2, 3.2]])}
    {curlLines(d, 'M21.4 14.6 Q23.6 11.8 26 14 M28.4 10.8 Q31 8.4 33.4 11.2 M37 12.6 Q39.6 10.2 41.8 13 M26.4 18.6 Q28.6 15.8 31 18 M34.6 18 Q37 15.4 39.4 17.8')}
  </> }),
  (b, d) => ({
    back: curls(d, [[12.4, 21, 7], [9.6, 30, 6.4], [12, 39, 6], [51.6, 21, 7], [54.4, 30, 6.4], [52, 39, 6]]),
    hair: <>
      <path d="M14 20 Q16 6 32 5 Q48 6 50 20 L43 21 L21 21 Z" fill={b} />
      {curls(b, [[14.6, 15.4, 6.8], [20.6, 8.8, 6.8], [28.6, 6, 6.4], [37, 6.4, 6.4], [44.6, 10.4, 6.8], [50, 17.4, 6.2], [21.4, 18.4, 5.2], [28.6, 18.6, 5], [35.6, 17.4, 5.2], [42.6, 19.4, 4.8], [14.4, 25, 4.8], [50, 25.6, 4.6], [13.8, 33, 3.8], [50.4, 33.4, 3.8]])}
      {curlLines(d, 'M12.6 15.6 Q16 11.4 19 15.2 M21.6 8.6 Q25 4.8 28 9 M33 7.4 Q36.6 4.2 39.4 8.4 M43 12.4 Q46.6 9.6 49 13.8 M23 20 Q25.8 16 29 19.6 M34 18.6 Q37 14.8 40 18.4 M12.4 26 Q14.6 23 17 25.8 M47.4 26.4 Q49.6 23.6 52 26.4')}
    </>,
  }),
  b => ({ hair: <path d="M17 30 Q15 20 18.4 15.4 Q21 12.8 24 12.4 Q21 17 20 21 Q18.6 24 18.3 29 Z M47 30 Q49 20 45.6 15.4 Q43 12.8 40 12.4 Q43 17 44 21 Q45.4 24 45.7 29 Z" fill={b} /> }),
  (b, d) => ({
    back: <path d="M32 8 Q13 8 13.6 28 Q13 38 14.4 45 Q20 48 25 45 L39 45 Q44 48 49.6 45 Q51 38 50.4 28 Q51 8 32 8 Z" fill={d} />,
    hair: <>
      <path d="M32 8.4 Q14.4 8.4 14.6 28 Q14 38 15.4 45 Q19.6 46.6 21.6 43.6 Q20 38 19 33 Q18.6 20.6 27 14.8 Q36 19.4 45 21.4 Q45.6 27 45 33 Q44 38 42.4 43.6 Q44.4 46.6 48.6 45 Q50 38 49.4 28 Q49.6 8.4 32 8.4 Z" fill={b} />
      {strand('M27 14.6 Q28.4 11.6 31.6 10.4', d)}
    </>,
  }),
  (b, d) => ({
    back: <path d="M32 7 Q12 7 13.4 30 Q13.6 46 9.6 58 Q18 63 25 58 L39 58 Q46 63 54.4 58 Q50.4 46 50.6 30 Q52 7 32 7 Z" fill={d} />,
    hair: <>
      <path d="M32 9 Q15.4 8.6 15.2 28 Q15 46 11.4 57 Q17 60 20.8 57 Q21.4 46 18.8 34 Q18.4 20 32 14.6 Q45.6 20 45.2 34 Q42.6 46 43.2 57 Q47 60 52.6 57 Q49 46 48.8 28 Q48.6 8.6 32 9 Z" fill={b} />
      {strand('M32 9.4 L32 14.4', d, 1.6)}
    </>,
  }),
  (b, d) => ({
    back: <path d="M32 7 Q12 7 13.4 30 Q13.6 46 9.6 58 Q18 63 25 58 L39 58 Q46 63 54.4 58 Q50.4 46 50.6 30 Q52 7 32 7 Z" fill={d} />,
    hair: <>
      <path d="M32 8.4 Q15.4 8 15.2 28 Q15 46 11.4 57 Q17 60 20.8 57 Q21.4 46 18.8 34 Q18.2 27 19.4 22.8 Q25.6 24.4 32 22.6 Q38.4 24.4 44.6 22.8 Q45.8 27 45.2 34 Q42.6 46 43.2 57 Q47 60 52.6 57 Q49 46 48.8 28 Q48.6 8 32 8.4 Z" fill={b} />
      {strand('M26 22.6 Q25 18 26.6 13.6 M32 22.4 L32 13 M38 22.6 Q39 18 37.4 13.6', d)}
    </>,
  }),
  (b, d) => ({
    back: curls(d, [[15, 20, 6.6], [12, 29, 6.4], [13.4, 38, 6.4], [11.4, 47, 6.4], [15, 55, 6], [49, 20, 6.6], [52, 29, 6.4], [50.6, 38, 6.4], [52.6, 47, 6.4], [49, 55, 6]]),
    hair: <>
      <path d="M32 7.6 Q12 7 14.4 29 Q11.6 38 14.6 45 Q12.6 51 15.4 57 Q19.6 55 19.4 49 Q21.6 42 18.6 35 Q18.4 19 32 15 Q45.6 19 45.4 35 Q42.4 42 44.6 49 Q44.4 55 48.6 57 Q51.4 51 49.4 45 Q52.4 38 49.6 29 Q52 7 32 7.6 Z" fill={b} />
      {curlLines(d, 'M20 18 Q23.6 12.6 29 11.4 M44 18 Q40.4 12.6 35 11.4 M15.8 28 Q18.6 33 16 38 Q14.4 43 17 48 M48.2 28 Q45.4 33 48 38 Q49.6 43 47 48')}
    </>,
  }),
  (b, d) => ({
    back: <path d="M42 12 Q56 14 54.6 30 Q54 42 49.4 50 Q46.4 47 47.4 40 Q48.4 28 43 20 Z" fill={d} />,
    hair: <>
      <path d="M17 28 Q14.4 9.8 32 9.4 Q49.6 9.8 47 28 L45.8 26 Q45 18.6 32 16.4 Q19 18.6 18.2 26 Z" fill={b} />
      {strand('M22.4 17.6 Q27 12.4 36 11.6 M29.6 16 Q35 13 42.4 14.6', d)}
    </>,
  }),
  (b, d) => ({
    back: <><circle cx="32" cy="7.6" r="7" fill={b} />{strand('M28 8.6 Q31.6 3.8 35.8 7.4', d)}</>,
    hair: <>
      <path d="M17 28 Q14.4 10.4 32 10 Q49.6 10.4 47 28 L45.8 26 Q45 18.6 32 16.4 Q19 18.6 18.2 26 Z" fill={b} />
      {strand('M22.6 17.4 Q25.6 13 31 11.4 M41.4 17.4 Q38.4 13 33 11.4', d)}
    </>,
  }),
  (b, d) => ({
    back: <path d="M32 2 Q54 2 55.4 22 Q57 36 47 41 L17 41 Q7 36 8.6 22 Q10 2 32 2 Z" fill={b} />,
    hair: <>
      <path d="M17 29 Q15.6 10 32 9 Q48.4 10 47 29 L45.6 27 Q45.8 20 42.4 17.8 Q37 19.4 32 18.2 Q27 19.4 21.6 17.8 Q18.2 20 18.4 27 Z" fill={b} />
      {curlLines(d, 'M14 14 Q17 10 20 13.6 M24 7.4 Q27 3.8 30 7.2 M35 7 Q38 3.6 41 7.4 M45 13.6 Q48 10.4 50.6 14.4 M11.6 25 Q14 21.6 16.4 25 M47.8 25 Q50.2 21.6 52.6 25 M24 14.6 Q27 11.2 30 14.4 M34.6 14.4 Q37.6 11.2 40.6 14.6')}
    </>,
  }),
  (_b, _d, c) => ({
    back: <path d="M32 6 Q10 7 11.6 31 Q12 46 8.6 57 Q32 66 55.4 57 Q52 46 52.4 31 Q54 7 32 6 Z" fill={c.edge} />,
    hair: <>
      <path fillRule="evenodd" d="M32 7.4 Q12.6 8 14 31 Q14.4 43 13 54 Q24 63 32 63 Q40 63 51 54 Q49.6 43 50 31 Q51.4 8 32 7.4 Z M32 15.6 Q45 16 45.4 28 L45.2 33 Q44.6 47 32 47.4 Q19.4 47 18.8 33 L18.6 28 Q19 16 32 15.6 Z" fill={c.base} />
      {strand('M19.4 43 Q24 53.6 37 56 M17 47 Q22 57.6 33 60', c.edge, 1.5)}
    </>,
  }),
  (b, _d, c) => ({ hair: <>
    <path d="M16.8 30 Q15.8 23 18 18 L46 18 Q48.2 23 47.2 30 L45.6 28 Q45.8 24 44.8 21 L19.2 21 Q18.2 24 18.4 28 Z" fill={b} />
    <path d="M16.6 20 Q15.4 5.6 32 5.4 Q48.6 5.6 47.4 20 Q32 16.4 16.6 20 Z" fill={c.base} />
    <path d="M16 20.6 Q32 14.6 48 20.6 Q53 22.4 54 25.2 Q43 21.4 32 21.6 Q21 21.4 10 25.2 Q11 22.4 16 20.6 Z" fill={c.edge} />
    <circle cx="32" cy="5.6" r="1.5" fill={c.edge} />
  </> }),
]

const moustache = (c: string) => <path d="M25 40.4 Q28 36.4 32 38.2 Q36 36.4 39 40.4 Q35.4 41.2 32 39.8 Q28.6 41.2 25 40.4 Z" fill={c} />
const lipPatch = <path d="M26 39.8 Q32 38.6 38 39.8 Q37 44.8 32 44.8 Q27 44.8 26 39.8 Z" fill={SKIN} />
/** Same order as BEARDS. */
const BEARD: ((c: string) => Pick<Face, 'beard' | 'lips'>)[] = [
  () => ({}),
  c => ({ beard: <path d="M18 32 Q20.6 38.8 26 38.8 Q32 36.8 38 38.8 Q43.4 38.8 46 32 L46 34 Q46 48 32 48 Q18 48 18 34 Z" fill={c} opacity=".34" /> }),
  c => ({ beard: moustache(c) }),
  c => ({ beard: <path d="M25 41 Q25.4 37 32 37.6 Q38.6 37 39 41 Q39.4 49.4 32 49.4 Q24.6 49.4 25 41 Z" fill={c} />, lips: lipPatch }),
  c => ({ beard: <path d="M18 30 Q20 37 24.5 37.6 Q28 36.8 32 37.8 Q36 36.8 39.5 37.6 Q44 37 46 30 L46 34 Q46 49.5 32 49.5 Q18 49.5 18 34 Z" fill={c} />, lips: lipPatch }),
  c => ({ beard: <path d="M17.6 29 Q20 36.8 24.5 37.4 Q28 36.4 32 37.6 Q36 36.4 39.5 37.4 Q44 36.8 46.4 29 L46.8 36 Q47.4 55.4 32 56 Q16.6 55.4 17.2 36 Z" fill={c} />, lips: lipPatch }),
]

const shades = (frame: string) => <g stroke={frame} strokeWidth="1.8" strokeLinejoin="round">
  <path d="M19 26.8 H30.6 Q31 35 25.4 35.2 Q19.2 35 19 26.8 Z M33.4 26.8 H45 Q44.8 35 38.6 35.2 Q33 35 33.4 26.8 Z" fill="#23262e" />
  <path d="M30.6 28 Q32 27.2 33.4 28 M19 27.6 L17 27.2 M45 27.6 L47 27.2" fill="none" strokeLinecap="round" />
</g>
const GLASS: ((frame: string) => ReactNode)[] = [() => null, f => squareGlasses(f, 2), f => roundGlasses(f), halfRims, shades]

const MOUTH: ((lip: string) => ReactNode)[] = [
  c => line('M27 40.6 Q32 44.6 37 40.6', c),
  () => grin,
  c => line('M27 41.8 Q33 43 37.4 39.8', c),
  c => line('M28 41.8 Q32 42.4 36 41.8', c),
]

const TOP: ((c: { base: string; edge: string }) => ReactNode)[] = [
  c => <>{shoulders(c.base)}{line('M23.4 51 Q32 59.6 40.6 51', c.edge, 2.4)}</>,
  c => collar(c.base, c.edge),
  c => <>{shoulders(c.base)}<path d="M25 50.4 L32 61 L39 50.4 Z" fill={SHADE} />{line('M24.6 50.6 L32 61.4 L39.4 50.6', c.edge, 1.8)}</>,
  c => <>{shoulders(c.base)}<path d="M23.6 50.6 Q24 61 32 61 Q40 61 40.4 50.6 Z" fill={SHADE} /></>,
  c => <>
    {shoulders(c.base)}
    <path d="M18 52.6 Q20 45 26 46 Q32 56 38 46 Q44 45 46 52.6 Q40 61 32 61 Q24 61 18 52.6 Z" fill={c.edge} />
    <path d="M24.6 49 Q32 59 39.4 49 L38 46 L26 46 Z" fill={SHADE} />
    {line('M28 59.6 V65 M36 59.6 V65', CREAM, 1.3)}
  </>,
]

function faceOf(l: Look): Face {
  const c = CLOTHES[l.topColour], h = HAIRS[l.hairColour]
  const hair = HAIR[l.hair](h.base, h.dark, c)
  const scarf = l.hair === 16
  return {
    ...hair,
    ...BEARD[l.beard](h.base),
    top: TOP[l.top](c),
    mouth: MOUTH[l.mouth](SKINS[l.skin].lip),
    brow: h.brow,
    glasses: GLASS[l.glasses](FRAMES[l.frame].colour),
    hair: <>
      {l.extra === 2 && <g fill="var(--skin-line)">{[[22, 34.4], [24.4, 35.8], [21.6, 37], [26.4, 34.6], [37.6, 34.6], [39.6, 35.8], [42, 34.4], [42.4, 37]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r=".7" />)}</g>}
      {hair.hair}
      {l.extra === 1 && !scarf && <g fill="#f0c24b"><circle cx="17.2" cy="36.4" r="1.7" /><circle cx="46.8" cy="36.4" r="1.7" /></g>}
    </>,
  }
}

const skinVars = (l: Look) => {
  const s = SKINS[l.skin]
  return { '--skin': s.skin, '--skin-shade': s.shade, '--skin-line': s.line, '--skin-blush': s.blush } as CSSProperties
}

/** Dark glasses hide the eyes, so nothing is drawn over them, whatever the reaction. */
const draw = (l: Look, face: Face) => <g style={skinVars(l)}>{person(l.glasses === 4 ? { ...face, eyes: null } : face)}</g>

/** The drawing for a made face, or null if the code is not one. `mood` gives it a reaction. */
export function madeArt(id: string, mood?: Emote): { id: string; bg: string; art: ReactNode } | null {
  const l = readLook(id)
  if (!l) return null
  const face = faceOf(l)
  return { id, bg: BACKGROUNDS[l.bg].colour, art: draw(l, mood ? withMood(face, mood) : face) }
}

