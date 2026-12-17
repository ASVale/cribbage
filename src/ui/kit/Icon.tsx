import type { ReactNode } from 'react'

/** Simple line icons drawn for this app on a 24 x 24 grid. */
const PATHS = {
  home: <><path d="M4 11 L12 4 L20 11" /><path d="M6 9.5 V20 H10 V14 H14 V20 H18 V9.5" /></>,
  daily: <><rect x="4" y="5.5" width="16" height="15" rx="2.5" /><path d="M4 10 H20 M8.5 3.5 V7 M15.5 3.5 V7" /><path d="M9 15 L11 17 L15.5 12.5" /></>,
  friends: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 20 C3 15.5 6 13.5 9 13.5 C12 13.5 15 15.5 15.5 20" /><circle cx="17" cy="9.5" r="2.6" /><path d="M16.5 14 C19 14 21 15.8 21.5 19" /></>,
  stats: <><path d="M4 20 H20" /><rect x="5.5" y="12" width="3" height="6" rx="1" /><rect x="10.5" y="7" width="3" height="11" rx="1" /><rect x="15.5" y="10" width="3" height="8" rx="1" /></>,
  profile: <><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20.5 C5 16 8 14 12 14 C16 14 19 16 19.5 20.5" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12 H20.5 M12 3.5 C9 7 9 17 12 20.5 C15 17 15 7 12 3.5" /></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5 H13.5" /></>,
  bot: <><rect x="4.5" y="8" width="15" height="11" rx="3" /><path d="M12 4.5 V8 M9 13 V14 M15 13 V14 M2.5 13 V15 M21.5 13 V15" /><circle cx="12" cy="4" r="1.2" /></>,
  back: <path d="M15 5 L8 12 L15 19" />,
  forward: <path d="M9 5 L16 12 L9 19" />,
  close: <path d="M6 6 L18 18 M18 6 L6 18" />,
  share: <><path d="M12 15 V3.5 M7.5 8 L12 3.5 L16.5 8" /><path d="M6 11 H5 V20.5 H19 V11 H18" /></>,
  copy: <><rect x="8.5" y="8.5" width="11" height="12" rx="2" /><path d="M15.5 8.5 V5.5 A2 2 0 0 0 13.5 3.5 H6.5 A2 2 0 0 0 4.5 5.5 V14.5 A2 2 0 0 0 6.5 16.5 H8.5" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14 H16 V16 M20 14 V20 H18 M14 18 V20 H16" /></>,
  plus: <path d="M12 5 V19 M5 12 H19" />,
  check: <path d="M5 12.5 L10 17.5 L19 7" />,
  link: <><path d="M10 14 L14 10" /><path d="M8.5 11.5 L6 14 A3.5 3.5 0 0 0 11 19 L13.5 16.5" /><path d="M15.5 12.5 L18 10 A3.5 3.5 0 0 0 13 5 L10.5 7.5" /></>,
  trash: <><path d="M4.5 7 H19.5 M9.5 7 V4.5 H14.5 V7" /><path d="M6.5 7 L7.5 20 H16.5 L17.5 7" /><path d="M10.5 11 V16 M13.5 11 V16" /></>,
  sound: <><path d="M4 9.5 H7.5 L12 5.5 V18.5 L7.5 14.5 H4 Z" /><path d="M15.5 9 Q17.5 12 15.5 15 M18 6.5 Q22 12 18 17.5" /></>,
  vibrate: <><rect x="8" y="4" width="8" height="16" rx="2" /><path d="M4.5 8 V16 M19.5 8 V16 M2 10 V14 M22 10 V14" /></>,
  speed: <><path d="M4 18 A8.5 8.5 0 1 1 20 18" /><path d="M12 13 L16 8.5" /><circle cx="12" cy="13.5" r="1.4" /></>,
  palette: <><path d="M12 3.5 A8.5 8.5 0 1 0 12 20.5 C13.5 20.5 14 19.5 13.5 18 C13 16.5 14 15.5 15.5 15.5 H17.5 A3 3 0 0 0 20.5 12.5 C20.5 7.5 16.5 3.5 12 3.5 Z" /><circle cx="8" cy="11" r="1.2" /><circle cx="11" cy="7.5" r="1.2" /><circle cx="15.5" cy="8.5" r="1.2" /></>,
  cards: <><rect x="3.5" y="6" width="10" height="14" rx="1.8" transform="rotate(-8 8.5 13)" /><rect x="10.5" y="4" width="10" height="14" rx="1.8" transform="rotate(8 15.5 11)" /></>,
  download: <><path d="M12 3.5 V15 M7.5 10.5 L12 15 L16.5 10.5" /><path d="M4.5 16 V20 H19.5 V16" /></>,
  upload: <><path d="M12 15 V3.5 M7.5 8 L12 3.5 L16.5 8" /><path d="M4.5 16 V20 H19.5 V16" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11 V16.5" /><circle cx="12" cy="7.8" r=".6" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.5 9.5 A2.5 2.5 0 1 1 13 11.8 C12.3 12.2 12 12.8 12 13.6 V14" /><circle cx="12" cy="17" r=".6" /></>,
  camera: <><path d="M4 8.5 H7.5 L9 6 H15 L16.5 8.5 H20 V19 H4 Z" /><circle cx="12" cy="13.2" r="3.4" /></>,
  edit: <><path d="M4.5 19.5 L5.5 15 L15.5 5 L19 8.5 L9 18.5 Z" /><path d="M13.5 7 L17 10.5" /></>,
  trophy: <><path d="M7.5 4.5 H16.5 V10 A4.5 4.5 0 0 1 7.5 10 Z" /><path d="M7.5 6.5 H4.5 A3 3 0 0 0 7.8 11 M16.5 6.5 H19.5 A3 3 0 0 1 16.2 11" /><path d="M12 14.5 V17.5 M8.5 20 H15.5 M9.5 17.5 H14.5 V20 H9.5 Z" /></>,
  flame: <path d="M12 21 C8 21 5.5 18.5 5.5 15 C5.5 11 9 9.5 9 5.5 C11.5 7 13 9 13 11.5 C14 10.5 14.5 9.5 14.5 8 C17 10 18.5 12.5 18.5 15 C18.5 18.5 16 21 12 21 Z" />,
  wifi: <><path d="M3 9.5 A13 13 0 0 1 21 9.5 M6 13 A8.5 8.5 0 0 1 18 13 M9 16.3 A4 4 0 0 1 15 16.3" /><circle cx="12" cy="19.3" r=".9" /></>,
  install: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M12 7 V14 M9 11 L12 14 L15 11" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3 V5.5 M12 18.5 V21 M3 12 H5.5 M18.5 12 H21 M5.6 5.6 L7.4 7.4 M16.6 16.6 L18.4 18.4 M5.6 18.4 L7.4 16.6 M16.6 7.4 L18.4 5.6" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7 V12 L15.5 14" /></>,
  user_plus: <><circle cx="9.5" cy="8.5" r="3.5" /><path d="M3 20 C3.5 15.5 6.5 13.5 9.5 13.5 C11.5 13.5 13 14 14.5 15" /><path d="M18.5 12 V19 M15 15.5 H22" /></>,
  swords: <><path d="M4 4 L14 14 M4 4 H8 M4 4 V8" /><path d="M20 4 L10 14 M20 4 H16 M20 4 V8" /><path d="M7 15 L9 17 M17 15 L15 17 M5.5 18.5 L8 16 M18.5 18.5 L16 16" /></>,
  peg: <><path d="M10 9 H14 V19 A2 2 0 0 1 10 19 Z" /><circle cx="12" cy="6.5" r="3" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5 V7.5 A4 4 0 0 1 16 7.5 V10.5" /></>,
  play: <path d="M8 5 L19 12 L8 19 Z" />,
  undo: <><path d="M8.5 5 L4 9.5 L8.5 14" /><path d="M4 9.5 H14 A5.5 5.5 0 0 1 14 20.5 H9" /></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof PATHS

interface IconProps {
  name: IconName
  size?: number
  /** Accessible name. Without one the icon is decorative. */
  label?: string
  strokeWidth?: number
}

export function Icon({ name, size = 24, label, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {PATHS[name]}
    </svg>
  )
}
