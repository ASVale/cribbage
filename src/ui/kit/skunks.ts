/**
 * Cam and Bert, the cheesemongers. Drawn as text rather than as elements, because the same two skunks are needed in a
 * picture, in the shop and peeping over a wall, with other eyes and mouths each time. Everything here is fixed text
 * written for this app: never put a name or anything a player typed into it.
 */
const INK = '#1d1b19', CREAM = '#fffdf8', FUR = '#26232b', TAIL = '#3a3642', PINK = '#e28aa0'
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`
const line = (d: string, c: string, w: number) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const dot = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const oval = (x: number, y: number, rx: number, ry: number, c: string) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`

/** A straw boater for a head of this size centred on 0,0. `band` is the ribbon. Also won by whoever beats the two of them. */
export const boater = (band: string) => oval(0, -11.2, 14.4, 2.7, '#e6cd7e')
  + fill('M-8.8 -11.8 L-8.8 -18.6 Q0 -20.4 8.8 -18.6 L8.8 -11.8 Q0 -10 -8.8 -11.8 Z', '#f1dfa0')
  + fill('M-8.8 -12.4 Q0 -10.6 8.8 -12.4 L8.8 -15.4 Q0 -13.6 -8.8 -15.4 Z', band)
  + line('M-8.8 -18.6 Q0 -16.8 8.8 -18.6', '#d9be6a', .6)
/** The winner's hat has a green band. */
export const WON_BAND = '#2c6e49'

const pair = (r: number, dx: number, dy: number, p: number) => dot(-6.6, -1.6, r, '#fff') + dot(6.6, -1.6, r, '#fff')
  + dot(-6.6 + dx, -1.4 + dy, p, INK) + dot(6.6 + dx, -1.4 + dy, p, INK) + dot(-7.1 + dx, -2 + dy, .55, '#fff') + dot(6.1 + dx, -2 + dy, .55, '#fff')
const EYES = {
  open: pair(3.1, .4, .1, 1.7),
  sly: pair(3.1, .4, .1, 1.7) + fill('M-10.2 -5.4 H-3.2 V-1.9 H-10.2 Z M3.2 -5.4 H10.2 V-1.9 H3.2 Z', FUR) + line('M-9.7 -1.9 H-3.6 M3.6 -1.9 H9.7', CREAM, .8),
  happy: line('M-9.4 -.4 Q-6.6 -4.8 -3.8 -.4 M3.8 -.4 Q6.6 -4.8 9.4 -.4', CREAM, 1.8),
  wide: pair(3.6, .2, .2, 1.5),
}
const MOUTH = { none: '', open: fill('M-3.4 8.2 Q0 12.6 3.4 8.2 Z', '#7c2a26'), flat: line('M-2.4 9.5 H2.4', INK, 1.1), smile: line('M-2.8 8.5 Q0 10.9 2.8 8.5', INK, 1.1) }

export type SkunkMood = 'rest' | 'talk' | 'shock'
const APRON = line('M-6.4 16 V38 M-2.2 14 V38 M2.2 14 V38 M6.4 16 V38', '#3f7fc8', 1.4)
const TASH = line('M-5.8 8 Q-3 6.8 -.6 7.8 M.6 7.8 Q3 6.8 5.8 8', INK, 1.1)
const BACK = fill('M-6 16 Q-15 21 -22 14 Q-28 12 -26.6 4 Q-30.4 -2 -27.4 -9 Q-30 -17 -24 -21 Q-22 -28.6 -15 -27 Q-8.6 -27 -8 -20 Q-12.6 -19 -13.6 -12 Q-14.6 -2 -11 6 Q-9 11 -6 16 Z', TAIL)
  + fill('M-20.6 8 Q-25 -4 -21.6 -14 Q-19 -22 -12.6 -22.6 Q-17 -16 -17.6 -8 Q-18 2 -14.6 10 Q-18 12 -20.6 8 Z', CREAM)
const HEAD = dot(-9.8, -10, 4.4, FUR) + dot(9.8, -10, 4.4, FUR) + dot(-9.8, -9.6, 2, PINK) + dot(9.8, -9.6, 2, PINK)
  + fill('M-14 -2 Q-14 -13 0 -13 Q14 -13 14 -2 Q14.4 2 16.6 4.6 Q13 5.4 12 7 Q9 10 5 11.2 Q0 13.6 -5 11.2 Q-9 10 -12 7 Q-13 5.4 -16.6 4.6 Q-14.4 2 -14 -2 Z', FUR)
  + fill('M-5.6 -12.4 Q0 -14 5.6 -12.4 Q3.2 -4 1.9 3 L-1.9 3 Q-3.2 -4 -5.6 -12.4 Z', CREAM)
  + oval(0, 7.4, 5.8, 4.4, CREAM) + oval(0, 5.3, 2.4, 1.7, INK)

/** One of the two, head and shoulders, centred on the face at 0,0. The tail is on the left. Cam has the moustache. */
export function skunk(who: 'cam' | 'bert', mood: SkunkMood = 'rest', tail = true): string {
  const talk = mood === 'talk', shock = mood === 'shock'
  const face = who === 'cam'
    ? MOUTH[talk ? 'open' : 'none'] + EYES[shock ? 'wide' : 'sly'] + boater('#27344f') + (talk ? `<g transform="translate(0 -1.2)">${TASH}</g>` : TASH)
    : MOUTH[talk ? 'open' : shock ? 'flat' : 'smile'] + EYES[shock ? 'wide' : talk ? 'open' : 'happy'] + boater('#b3211c')
  return (tail ? BACK : '') + fill('M-15 38 Q-14 14.4 0 12.5 Q14 14.4 15 38 Z', '#f6f3ea') + APRON + HEAD + face
}

const at = (x: number, flip: boolean, art: string) => `<g transform="translate(${x} 38) scale(${flip ? -.76 : .76} .76)">${art}</g>`
/** The two of them on the 64 by 64 picture. */
export const DUO_ART = at(20, false, skunk('cam')) + at(44, true, skunk('bert', 'talk'))

/** A clothes peg for a nose at 0,0, about 12 tall. */
export const PEG = '<rect x="-2.3" y="-6.6" width="4.6" height="12.4" rx="1.2" fill="#e5534b" stroke="#7d1f1b" stroke-width=".8"/>'
  + line('M0 .8V5.6', '#7d1f1b', .9) + line('M-2.9 -1H2.9', '#e9eef2', 1.4)
/** One wavy stink line, 44 tall, from 0,0 up. */
export const STINK = ['#4c6a12', '#c4ee4a'].map((c, i) => `<path class="rise" d="M0 0c-7 -6 -7 -10 0 -15s7 -10 0 -15s-6 -9 0 -14" stroke="${c}" stroke-width="${i ? 4 : 7}" fill="none" stroke-linecap="round"/>`).join('')
