import type { ReactNode } from 'react'

const CREAM = '#fffdf8'

/** A Santa hat laid over the top of any round 64 by 64 picture. The picture's own round edge trims it. */
export const santaHat: ReactNode = <g>
  <path d="M5 22 Q8 -6 40 -3 Q56 0 59 17 Q46 9 32 10 Q17 11 5 22 Z" fill="#d42b2b" />
  <path d="M40 -3 Q62 -2 61 20 L55 20 Q55 9 44 6 Z" fill="#b81f24" />
  <path d="M4.6 23.4 Q18 12.6 32 12 Q46 11.4 59.4 18.6" stroke={CREAM} strokeWidth="7.4" fill="none" strokeLinecap="round" />
  <circle cx="58" cy="24" r="5.2" fill={CREAM} />
</g>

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
