/** A medal on a ribbon: gold once earned, grey before. */
export function Medal({ earned, size = 40 }: { earned: boolean; size?: number }) {
  const disc = earned ? '#f0b23e' : '#5a544d', rim = earned ? '#c98a1e' : '#45403a', shine = earned ? '#ffe2a0' : '#6d665e'
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden focusable="false" className="medal">
      <path d="M11 2 H18 L22 15 H15 Z" fill={earned ? '#e5534b' : '#4a4540'} /><path d="M29 2 H22 L18 15 H25 Z" fill={earned ? '#4f9cf0' : '#3f3a36'} />
      <circle cx="20" cy="25" r="12" fill={disc} stroke={rim} strokeWidth="2" />
      <path d="M20 17.6 L22.2 22.4 L27.4 22.9 L23.5 26.4 L24.7 31.5 L20 28.8 L15.3 31.5 L16.5 26.4 L12.6 22.9 L17.8 22.4 Z" fill={shine} />
    </svg>
  )
}
