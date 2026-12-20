import type { ReactNode } from 'react'
import { lookOf } from './look'
import { boater, PEG, STINK, WON_BAND } from './skunks'

const CREAM = '#fffdf8'

/**
 * A Santa hat the size of one head, drawn around 0,0: the middle of the fur band, where it rests on the crown of the head.
 * The band is 30 wide, the cap flops to the right and ends in a bobble.
 */
const hat: ReactNode = <>
  <path d="M-14.6 3 Q-13 -11 2 -12 Q13 -12.4 18.6 -3 L19.6 0 Q16 -4.6 11.6 -4.4 Q14 -1 14.6 3 Q0 -4 -14.6 3 Z" fill="#d42b2b" />
  <path d="M2 -12 Q13 -12.4 18.6 -3 L19.6 0 Q16 -4.6 11.6 -4.4 Q8 -9 2 -12 Z" fill="#b81f24" />
  <path d="M-15 4 Q0 -3.6 15 4" stroke={CREAM} strokeWidth="5" fill="none" strokeLinecap="round" />
  <circle cx="20" cy="1.4" r="3.3" fill={CREAM} />
</>

/** A paper crown the size of one head, around the same point. */
const crown: ReactNode = <g transform="rotate(-6)">
  <polygon points="-13.4,4 -13.4,-7 -8.6,-1.6 -4.3,-9.4 0,-1.6 4.3,-9.4 8.6,-1.6 13.4,-7 13.4,4" fill="#ff4fa3" stroke="#a31d62" strokeWidth="1.1" strokeLinejoin="round" />
  <rect x="-13.4" y=".4" width="26.8" height="3.6" fill="#ffd34d" />
  <circle cx="-8.6" cy="2.2" r="1" fill="#ff4fa3" /><circle cx="0" cy="2.2" r="1" fill="#ff4fa3" /><circle cx="8.6" cy="2.2" r="1" fill="#ff4fa3" />
</g>

/** The boater won from Cam and Bert, around the same point. */
const straw: ReactNode = <g transform="translate(0 17.8) rotate(-5) scale(1.3)" dangerouslySetInnerHTML={{ __html: boater(WON_BAND) }} />

const wisp = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})">${STINK}</g>`
const peg = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) rotate(5) scale(${s})">${PEG}</g>`
const REEK = wisp(12, 10, .46) + wisp(32, 4, .5) + wisp(52, 10, .46)
/** A peg on the nose and a smell that can be seen: for somebody who wore it home. Over any picture, 64 by 64. */
export const reek = (avatar: string): string => REEK + pegs(avatar)
/** Just the peg, or one for each nose. */
export const pegs = (avatar: string): string => (avatar === 'preset:camandbert' ? peg(20, 42, .85) + peg(44, 42, .85) : peg(32, 34, 1.15))

/**
 * Where the crown of each drawn person's head is on the 64 by 64 picture, and how big their hat is: [x, y, size].
 * Big hair takes a bigger hat, set a little lower so the hair shows beneath it.
 */
export const HEADS: Record<string, [number, number, number]> = {
  alex: [32, 13.2, 1.04],
  rachel: [32, 12.8, 1.04],
  jack: [32, 12.2, 1.12],
  adam: [32, 13, 1.02],
  simon: [32, 13.8, 1],
  helena: [32, 12.2, 1.08],
  richard: [32, 13.2, 1],
  // Not a person, but he has a head: rounder and lower than theirs.
  themuggins: [32, 19.4, 1.06],
}
/** A face made in the app, and anything else that is not a drawn person: the top middle of the picture. */
const MADE: [number, number, number] = [32, 13.4, 1]
const OTHER: [number, number, number] = [32, 13, 1.06]

/** Who is in a picture: a drawn person or the Muggins by id, 'made' for a face made in the app, or null for an animal, a suit, a photo or initials. */
export const personIn = (avatar: string): string | null =>
  !avatar.startsWith('preset:') ? null : HEADS[avatar.slice(7)] ? avatar.slice(7) : lookOf(avatar) ? 'made' : null

/**
 * Something to wear, fitted to the head in the picture. `who` is a drawn person's id, 'made' for a face made in the app,
 * or null for any other picture. A person drawn in a hat of their own is drawn without it first (`bareArt`).
 */
export function headwear(kind: 'hat' | 'crown' | 'boater', who: string | null): ReactNode {
  const [x, y, size] = who === null ? OTHER : who === 'made' ? MADE : HEADS[who] ?? MADE
  return <g transform={`translate(${x} ${y}) scale(${size})`}>{kind === 'hat' ? hat : kind === 'crown' ? crown : straw}</g>
}

/** The paper crown from a cracker, worn the same way. */
export const paperCrown: ReactNode = <g transform="rotate(-8 32 12)">
  <polygon points="8,22 8,6 16,14 24,3 32,14 40,3 48,14 56,6 56,22" fill="#ff4fa3" stroke="#a31d62" strokeWidth="1.5" strokeLinejoin="round" />
  <rect x="8" y="16" width="48" height="6" fill="#ffd34d" />
  <circle cx="16" cy="19" r="1.6" fill="#ff4fa3" /><circle cx="32" cy="19" r="1.6" fill="#ff4fa3" /><circle cx="48" cy="19" r="1.6" fill="#ff4fa3" />
</g>

/** One Brussels sprout, one snowflake and one present, each centred on 0,0 and about 7 wide, for things that fall. */
export const sprout: ReactNode = <>
  <circle r="3.3" fill="#7fb24a" stroke="#3f6b22" strokeWidth=".6" />
  <path d="M-2.6 -.6 Q0 -2.6 2.6 -.6 M-2.9 .9 Q0 -.9 2.9 .9 M0 -3.1 Q-1.3 0 0 3.1" stroke="#3f6b22" strokeWidth=".5" fill="none" strokeLinecap="round" />
  <path d="M-1.6 -1.9 Q-.7 -2.5 .3 -2.4" stroke="#cfe6a4" strokeWidth=".7" fill="none" strokeLinecap="round" />
</>
export const snowflake: ReactNode = <path
  d="M0 -3.4 L0 3.4 M-2.95 -1.7 L2.95 1.7 M-2.95 1.7 L2.95 -1.7 M-1 -2.6 L0 -1.8 L1 -2.6 M-1 2.6 L0 1.8 L1 2.6"
  stroke="#fff" strokeWidth=".7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
export const present = (paper: string, ribbon: string): ReactNode => <>
  <rect x="-3" y="-2.2" width="6" height="5.2" rx=".6" fill={paper} stroke="rgb(0 0 0 / .35)" strokeWidth=".4" />
  <path d="M0 -2.2 L0 3 M-3 .2 L3 .2" stroke={ribbon} strokeWidth="1" />
  <path d="M0 -2.2 Q-2.4 -4.2 -1.6 -2.4 M0 -2.2 Q2.4 -4.2 1.6 -2.4" stroke={ribbon} strokeWidth=".8" fill="none" strokeLinecap="round" />
</>

/** Light snow drifting down behind a screen. Few flakes, moved only by transform, and none at all for reduced motion. */
export function Snow() {
  return (
    <div className="snow" aria-hidden>
      {Array.from({ length: 14 }, (_, i) => {
        const size = 5 + (i * 7) % 6
        return <i key={i} style={{ left: `${(i * 37 + 5) % 100}%`, width: size, height: size, animationDuration: `${9 + (i * 5) % 8}s`, animationDelay: `${-((i * 13) % 17)}s`, opacity: .35 + ((i * 3) % 5) / 10 }} />
      })}
    </div>
  )
}
