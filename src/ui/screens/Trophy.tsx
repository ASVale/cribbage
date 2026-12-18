/** A small gold trophy cup. Hidden from screen readers unless it has a label. */
export function Trophy({ size = 18, label }: { size?: number; label?: string }) {
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const }
  return (
    <svg className="trophy" width={size} height={size} viewBox="0 0 24 24" focusable="false" {...a11y}>
      <path d="M6 3h12v6a6 6 0 0 1-12 0z" fill="var(--amber)" />
      <path d="M12 3h6v6a6 6 0 0 1-6 6z" fill="#c98f1c" />
      <path d="M6 5H3v2a4 4 0 0 0 4 4M18 5h3v2a4 4 0 0 1-4 4" fill="none" stroke="var(--amber)" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="10.5" y="14.5" width="3" height="4" fill="#c98f1c" />
      <rect x="7" y="18.5" width="10" height="3" rx="1" fill="var(--amber)" />
    </svg>
  )
}
