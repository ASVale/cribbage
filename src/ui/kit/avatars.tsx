import type { ReactNode } from 'react'
import { madeArt } from './made'
import { PEOPLE, person } from './people'

/** Original preset avatars, drawn for this app on a 64 x 64 grid. */
interface Preset {
  id: string; label: string; bg: string; art: ReactNode; bot?: true; person?: true; boss?: true; guest?: true
  /** No longer offered in the picker. Still drawn, for players, friends and saved games that already use it. */
  retired?: true
}

const INK = '#1d1b19'
const CREAM = '#fffdf8'


function botArt(face: string, eye: string, mouth: ReactNode): ReactNode {
  return <>
    <rect x="30.5" y="8" width="3" height="8" rx="1.5" fill="#c7bfb3" /><circle cx="32" cy="8" r="3.4" fill={eye} />
    <rect x="13" y="16" width="38" height="32" rx="10" fill={face} />
    <rect x="8" y="27" width="5" height="11" rx="2.5" fill={face} /><rect x="51" y="27" width="5" height="11" rx="2.5" fill={face} />
    <rect x="18" y="22" width="28" height="15" rx="7" fill={INK} />
    <circle cx="25" cy="29.5" r="3.6" fill={eye} /><circle cx="39" cy="29.5" r="3.6" fill={eye} />
    {mouth}
    <rect x="22" y="50" width="20" height="8" rx="3" fill={face} opacity=".8" />
  </>
}

/** The Muggins: a masked imp in a striped jumper. `hat`: his own burglar's hat, which comes off when he wears another. */
function muggins(hat: boolean): ReactNode {
  return <>
    <path d="M7 66 Q9 51 24 48 L40 48 Q55 51 57 66 Z" fill={INK} />
    <path d="M15 53.4 Q32 49.6 49 53.4 M10.4 60.6 Q32 56 53.6 60.6" stroke={CREAM} strokeWidth="3.2" fill="none" />
    <path d="M18.4 28.6 L5.6 22.4 L16.6 38 Z M45.6 28.6 L58.4 22.4 L47.4 38 Z" fill="#86b85a" stroke="#4f7d33" strokeWidth="1.4" strokeLinejoin="round" />
    <ellipse cx="32" cy="32" rx="15" ry="14.6" fill="#9ccc6b" stroke="#4f7d33" strokeWidth="1.6" />
    {hat && <>
      <path d="M16.4 23 Q16.6 6.6 32 6.6 Q47.4 6.6 47.6 23 Q32 19 16.4 23 Z" fill="#3b4459" stroke="#232a3a" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M15.2 25.4 Q32 19.6 48.8 25.4 L48.4 20.6 Q32 15.4 15.6 20.6 Z" fill="#56617c" stroke="#232a3a" strokeWidth="1" strokeLinejoin="round" />
    </>}
    <path d="M17 28.6 Q32 25 47 28.6 L46.4 34 Q39.4 38.6 32 34.2 Q24.6 38.6 17.6 34 Z" fill={INK} />
    <path d="M21.4 31.8 Q25.6 28.4 29.6 31.8 Q25.6 33.6 21.4 31.8 Z M34.4 31.8 Q38.6 28.4 42.6 31.8 Q38.6 33.6 34.4 31.8 Z" fill="#fff" />
    <circle cx="27" cy="31.5" r="1.25" fill={INK} /><circle cx="40" cy="31.5" r="1.25" fill={INK} />
    <path d="M24.6 40.4 Q33 45.4 41 38.2" stroke="#2f4f1c" strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M34 41.5 L36.8 40.5 L37.5 43.2 L35 44 Z" fill="#f0b23e" />
  </>
}

const PRESETS: Preset[] = [
  ...PEOPLE.map(({ id, label, bg, face }) => ({ id, label, bg, art: person(face), person: true as const })),
  {
    id: 'fox', label: 'Fox', bg: '#2f5d43',
    art: <>
      <path d="M14 18 L24 30 L40 30 L50 18 L48 36 L32 52 L16 36 Z" fill="#e8823a" />
      <path d="M16 36 L32 52 L48 36 L40 38 L32 44 L24 38 Z" fill={CREAM} />
      <path d="M17 21 L23 29 L19 30 Z M47 21 L41 29 L45 30 Z" fill="#9c4a1c" />
      <circle cx="25" cy="35" r="2.6" fill={INK} /><circle cx="39" cy="35" r="2.6" fill={INK} />
      <circle cx="32" cy="47" r="2.4" fill={INK} />
    </>,
  },
  {
    id: 'owl', label: 'Owl', bg: '#4a3b2c',
    art: <>
      <path d="M16 20 L22 26 L42 26 L48 20 L48 44 Q48 54 32 54 Q16 54 16 44 Z" fill="#b98652" />
      <path d="M22 42 Q32 50 42 42 L42 50 Q32 54 22 50 Z" fill="#e7cfa6" />
      <circle cx="25" cy="33" r="7" fill={CREAM} /><circle cx="39" cy="33" r="7" fill={CREAM} />
      <circle cx="25" cy="33" r="3.4" fill={INK} /><circle cx="39" cy="33" r="3.4" fill={INK} />
      <path d="M29 39 L35 39 L32 44 Z" fill="#f0b23e" />
    </>,
  },
  {
    id: 'bear', label: 'Bear', bg: '#3d5a73',
    art: <>
      <circle cx="19" cy="20" r="7" fill="#7a5235" /><circle cx="45" cy="20" r="7" fill="#7a5235" />
      <circle cx="19" cy="20" r="3.2" fill="#c99668" /><circle cx="45" cy="20" r="3.2" fill="#c99668" />
      <circle cx="32" cy="35" r="18" fill="#7a5235" />
      <ellipse cx="32" cy="42" rx="9" ry="7" fill="#c99668" />
      <circle cx="25" cy="31" r="2.4" fill={INK} /><circle cx="39" cy="31" r="2.4" fill={INK} />
      <ellipse cx="32" cy="39" rx="3.4" ry="2.4" fill={INK} />
    </>,
  },
  {
    id: 'cat', label: 'Cat', bg: '#6b3a4a',
    art: <>
      <path d="M15 16 L26 26 L38 26 L49 16 L50 38 Q50 52 32 52 Q14 52 14 38 Z" fill="#3a3633" />
      <path d="M18 21 L24 26 L19 30 Z M46 21 L40 26 L45 30 Z" fill="#e28aa0" />
      <ellipse cx="25" cy="36" rx="3.6" ry="4.4" fill="#c7e05a" /><ellipse cx="39" cy="36" rx="3.6" ry="4.4" fill="#c7e05a" />
      <rect x="24.2" y="32.5" width="1.6" height="7" rx=".8" fill={INK} /><rect x="38.2" y="32.5" width="1.6" height="7" rx=".8" fill={INK} />
      <path d="M30 43 L34 43 L32 45.5 Z" fill="#e28aa0" />
      <path d="M8 42 L22 43 M8 47 L22 45 M56 42 L42 43 M56 47 L42 45" stroke="#bdb6ad" strokeWidth="1.4" strokeLinecap="round" />
    </>,
  },
  {
    id: 'hare', label: 'Hare', bg: '#5b6b3a', retired: true,
    art: <>
      <ellipse cx="25" cy="18" rx="5" ry="13" fill="#d9cbb6" transform="rotate(-10 25 18)" />
      <ellipse cx="39" cy="18" rx="5" ry="13" fill="#d9cbb6" transform="rotate(10 39 18)" />
      <ellipse cx="25" cy="18" rx="2.2" ry="9" fill="#e9a3b3" transform="rotate(-10 25 18)" />
      <ellipse cx="39" cy="18" rx="2.2" ry="9" fill="#e9a3b3" transform="rotate(10 39 18)" />
      <ellipse cx="32" cy="40" rx="15" ry="14" fill="#d9cbb6" />
      <circle cx="26" cy="38" r="2.4" fill={INK} /><circle cx="38" cy="38" r="2.4" fill={INK} />
      <path d="M30 44 L34 44 L32 46.5 Z" fill="#c9667e" />
      <rect x="30" y="47" width="4" height="4" rx="1" fill={CREAM} />
    </>,
  },
  {
    id: 'frog', label: 'Frog', bg: '#24526b', retired: true,
    art: <>
      <ellipse cx="32" cy="40" rx="20" ry="14" fill="#6cbf4a" />
      <circle cx="22" cy="26" r="8" fill="#6cbf4a" /><circle cx="42" cy="26" r="8" fill="#6cbf4a" />
      <circle cx="22" cy="26" r="4.6" fill={CREAM} /><circle cx="42" cy="26" r="4.6" fill={CREAM} />
      <circle cx="23" cy="27" r="2.4" fill={INK} /><circle cx="43" cy="27" r="2.4" fill={INK} />
      <path d="M20 42 Q32 50 44 42" stroke="#2c5a1d" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="18" cy="38" r="2.2" fill="#e59a9a" opacity=".7" /><circle cx="46" cy="38" r="2.2" fill="#e59a9a" opacity=".7" />
    </>,
  },
  {
    id: 'penguin', label: 'Penguin', bg: '#3f7fa8',
    art: <>
      <ellipse cx="32" cy="36" rx="17" ry="20" fill="#24292e" />
      <ellipse cx="32" cy="40" rx="11" ry="14" fill={CREAM} />
      <path d="M21 26 Q32 20 43 26 Q40 34 32 32 Q24 34 21 26 Z" fill={CREAM} />
      <circle cx="27" cy="29" r="2.2" fill={INK} /><circle cx="37" cy="29" r="2.2" fill={INK} />
      <path d="M28 33 L36 33 L32 38 Z" fill="#f0a23e" />
    </>,
  },
  {
    id: 'whale', label: 'Whale', bg: '#1f3f5c', retired: true,
    art: <>
      <path d="M10 38 Q12 22 32 22 Q50 22 52 34 L58 26 L58 42 L52 40 Q48 52 30 52 Q12 52 10 38 Z" fill="#6fa8dc" />
      <path d="M14 42 Q30 50 48 42 Q44 50 30 50 Q18 50 14 42 Z" fill="#cfe4f5" />
      <circle cx="22" cy="34" r="2.4" fill={INK} />
      <path d="M30 18 Q30 10 26 8 M30 18 Q30 10 34 8" stroke="#cfe4f5" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>,
  },
  {
    id: 'spade', label: 'Spade', bg: '#3a3633',
    art: <>
      <path d="M32 10 C22 22 12 28 12 37 C12 45 22 48 29 42 C28 48 26 52 22 54 L42 54 C38 52 36 48 35 42 C42 48 52 45 52 37 C52 28 42 22 32 10 Z" fill={CREAM} />
    </>,
  },
  {
    id: 'heart', label: 'Heart', bg: '#7d2b27',
    art: <>
      <path d="M32 52 C16 40 10 32 10 24 C10 16 16 12 22 12 C27 12 30 15 32 19 C34 15 37 12 42 12 C48 12 54 16 54 24 C54 32 48 40 32 52 Z" fill="#ff8a7f" />
      <path d="M18 20 Q20 16 25 16" stroke={CREAM} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".7" />
    </>,
  },
  {
    id: 'club', label: 'Club', bg: '#2f5d43',
    art: <>
      <circle cx="32" cy="20" r="9" fill={CREAM} /><circle cx="21" cy="35" r="9" fill={CREAM} /><circle cx="43" cy="35" r="9" fill={CREAM} />
      <path d="M30 30 L34 30 L36 46 Q37 51 42 54 L22 54 Q27 51 28 46 Z" fill={CREAM} />
    </>,
  },
  {
    id: 'diamond', label: 'Diamond', bg: '#8a5a1a',
    art: <>
      <path d="M32 8 L52 32 L32 56 L12 32 Z" fill="#ffd27a" />
      <path d="M32 8 L32 56 L12 32 Z" fill="#f0b23e" />
    </>,
  },
  {
    id: 'pegs', label: 'Pegs', bg: '#5a3a22', retired: true,
    art: <>
      <rect x="8" y="42" width="48" height="12" rx="4" fill="#a46a3c" />
      <circle cx="16" cy="48" r="1.8" fill="#3a2414" /><circle cx="48" cy="48" r="1.8" fill="#3a2414" />
      <rect x="20" y="16" width="6" height="32" rx="3" fill="#e5534b" /><circle cx="23" cy="16" r="5" fill="#e5534b" />
      <rect x="29" y="22" width="6" height="26" rx="3" fill="#4f9cf0" /><circle cx="32" cy="22" r="5" fill="#4f9cf0" />
      <rect x="38" y="12" width="6" height="36" rx="3" fill="#f0b23e" /><circle cx="41" cy="12" r="5" fill="#f0b23e" />
    </>,
  },
  {
    id: 'board', label: 'Board', bg: '#2b2825', retired: true,
    art: <>
      <rect x="10" y="8" width="44" height="48" rx="10" fill="#a46a3c" />
      {[0, 1, 2].map(col => [0, 1, 2, 3, 4, 5].map(row =>
        <circle key={`${col}-${row}`} cx={22 + col * 10} cy={16 + row * 6.4} r="1.7" fill="#3a2414" />))}
      <circle cx="22" cy="28.8" r="3" fill="#e5534b" /><circle cx="32" cy="41.6" r="3" fill="#4f9cf0" />
    </>,
  },
  {
    id: 'fan', label: 'Fanned hand', bg: '#234834', retired: true,
    art: <>
      {[-24, -8, 8, 24].map((a, i) =>
        <g key={a} transform={`rotate(${a} 32 54)`}>
          <rect x="22" y="14" width="20" height="30" rx="3" fill={CREAM} stroke="#c7bfb3" />
          <text x="26" y="25" fontSize="9" fontWeight="900" fontFamily="sans-serif" fill={i % 2 ? '#c8322b' : INK}>{['5', '5', 'J', '5'][i]}</text>
        </g>)}
    </>,
  },
  {
    id: 'crown', label: 'Crown', bg: '#4b2f5e', retired: true,
    art: <>
      <path d="M12 24 L22 34 L32 16 L42 34 L52 24 L48 48 L16 48 Z" fill="#f0b23e" />
      <rect x="16" y="48" width="32" height="6" rx="2" fill="#c98a1e" />
      <circle cx="12" cy="24" r="3.4" fill="#ffd27a" /><circle cx="32" cy="15" r="3.4" fill="#ffd27a" /><circle cx="52" cy="24" r="3.4" fill="#ffd27a" />
      <circle cx="32" cy="40" r="3.4" fill="#e5534b" />
    </>,
  },
  {
    // The last opponent: a masked imp in a burglar's hat and striped jumper, who takes the points you miss. Hidden from the picker until beaten.
    id: 'themuggins', label: 'The Muggins', bg: '#27344f', boss: true,
    art: muggins(true),
  },
  {
    // A guest opponent who visits at Christmas. Never in the picker.
    id: 'santa', label: 'Father Christmas', bg: '#1f5d3a', guest: true,
    art: <>
      <path d="M7 66 Q9 51 24 48 L40 48 Q55 51 57 66 Z" fill="#c8322b" />
      <path d="M26 48 L38 48 L36.6 66 L27.4 66 Z" fill={CREAM} />
      <circle cx="32" cy="31" r="14" fill="#f2c9a4" stroke="#b98a62" strokeWidth="1.2" />
      <circle cx="23.4" cy="34" r="3" fill="#f0a08a" opacity=".7" /><circle cx="40.6" cy="34" r="3" fill="#f0a08a" opacity=".7" />
      <path d="M17.4 33 Q16 52 32 55.6 Q48 52 46.6 33 Q42 43 32 40.6 Q22 43 17.4 33 Z" fill={CREAM} stroke="#d8d2c6" strokeWidth="1" />
      <path d="M32 37.6 Q26.4 34.4 21.6 39 Q27.6 41.6 32 38.4 Q36.4 41.6 42.4 39 Q37.6 34.4 32 37.6 Z" fill="#fff" stroke="#d8d2c6" strokeWidth=".8" />
      <ellipse cx="32" cy="34.6" rx="2.6" ry="2.1" fill="#e58f7a" />
      <path d="M22.6 29.6 Q25.6 26.6 28.6 29.6 M35.4 29.6 Q38.4 26.6 41.4 29.6" stroke={INK} strokeWidth="1.9" fill="none" strokeLinecap="round" />
      <path d="M21.4 25 Q25.4 22.6 29 24.6 M35 24.6 Q38.6 22.6 42.6 25" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M16.6 21 Q18 4.6 34 4.6 Q49.6 5.6 55.6 20 Q52 27 49.6 31 Q49.6 20 46.6 17.6 Q32 12 16.6 21 Z" fill="#c8322b" />
      <path d="M15 23 Q32 13.6 49 21" stroke={CREAM} strokeWidth="6.4" fill="none" strokeLinecap="round" />
      <circle cx="51.6" cy="33" r="4.4" fill={CREAM} />
    </>,
  },
  {
    id: 'bot-easy', label: 'Computer, easy', bg: '#3f6b4a', bot: true,
    art: botArt('#dfe8d8', '#8fe07a', <path d="M25 41 Q32 46 39 41" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />),
  },
  {
    id: 'bot-medium', label: 'Computer, medium', bg: '#2f5a7a', bot: true,
    art: botArt('#dde6ee', '#7cc0ff', <rect x="25" y="41" width="14" height="2.6" rx="1.3" fill={INK} />),
  },
  {
    id: 'bot-hard', label: 'Computer, hard', bg: '#6e2d2a', bot: true,
    art: botArt('#eadbd6', '#ff7a6e', <path d="M24 44 L28 41 L32 44 L36 41 L40 44" stroke={INK} strokeWidth="2.2" fill="none" strokeLinejoin="round" />),
  },
]

/** All presets. Entries with `bot` are for computer players and are left out of the picker; `boss` has to be won first; `retired` ones are only drawn. */
export const PRESET_AVATARS: { id: string; label: string; bot?: boolean; person?: boolean; boss?: boolean; guest?: boolean }[] =
  PRESETS.map(p => ({ id: p.id, label: p.label, ...(p.bot ? { bot: true } : {}), ...(p.person ? { person: true } : {}), ...(p.boss ? { boss: true } : {}), ...(p.guest ? { guest: true } : {}) }))
const RETIRED = new Set(PRESETS.filter(p => p.retired).map(p => p.id))
/** The picker: the seven people, five animals and the four suits. */
export const PICKABLE_AVATARS = PRESET_AVATARS.filter(p => !p.bot && !p.boss && !p.guest && !RETIRED.has(p.id))
/** Pictures that are won, not picked: shown in the picker only once they have been earned. */
export const BOSS_AVATARS = PRESET_AVATARS.filter(p => p.boss)
/** What a new player may start with. Faces are left out, so nobody starts as somebody else. */
export const STARTER_AVATARS = PICKABLE_AVATARS.filter(p => !p.person)
/** What a guest in pass and play starts with, until they choose. */
export const GUEST_AVATAR = 'preset:penguin'

/** A picture that is drawn in a hat of its own, without it, so another hat can go on. Null for every other picture. */
export const hatless = (id: string): ReactNode | null => (id === 'themuggins' ? muggins(false) : null)

export const presetArt = (id: string): { id: string; bg: string; art: ReactNode } | null => PRESETS.find(p => p.id === id) ?? madeArt(id)

const INITIAL_BGS = ['#8f3b35', '#2f6a8f', '#8a6a1f', '#3f7a4a', '#6b3a6b', '#2f6f6f']
export function initialsBg(name: string) {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return INITIAL_BGS[h % INITIAL_BGS.length]
}
