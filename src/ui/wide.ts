import { useSyncExternalStore } from 'react'

/**
 * A tablet held sideways, or a computer window: the screen is wide and has height to spare. The app then lays itself
 * out for the width instead of as one phone-sized column. A phone turned on its side is too short and keeps the column.
 * This is the one place that decides it. While it holds, the page's root element has the class `wide`, and every
 * stylesheet writes its wide rules under `.wide`, so the styles and the sizes worked out in code always agree.
 */
export const WIDE = '(orientation: landscape) and (min-width: 900px) and (min-height: 560px)'

const query = () => (typeof matchMedia === 'undefined' ? null : matchMedia(WIDE))
const watch = (f: () => void) => {
  const m = query()
  m?.addEventListener('change', f)
  return () => m?.removeEventListener('change', f)
}
export const isWide = () => query()?.matches ?? false

/** True while the screen is wide. Changes as the tablet is turned. */
export const useWide = () => useSyncExternalStore(watch, isWide, () => false)

/** How much larger cards and faces may be drawn on a wide screen than on a phone. */
export const WIDE_SCALE = 1.5

// Set before anything is drawn, and kept up to date as the tablet is turned.
const media = query()
if (media && typeof document !== 'undefined') {
  const set = () => document.documentElement.classList.toggle('wide', media.matches)
  set()
  media.addEventListener('change', set)
}
