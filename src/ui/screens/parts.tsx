import { useId, type ReactNode } from 'react'
import { Icon, type IconName } from '../kit'
import './screens.css'
import { dayMonth, weekdayDate } from './dates'

export const go = (hash: string) => { location.hash = hash }

/** Header with an optional back link. */
export function TopBar({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="topbar">
      {back !== undefined
        ? <a className="icon-btn" href={back} aria-label="Back"><Icon name="back" /></a>
        : <span className="topbar-gap" />}
      <h1 className="topbar-title">{title}</h1>
      {right ?? <span className="topbar-gap" />}
    </header>
  )
}

export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <main className={`page ${className}`}>{children}</main>
}

/** Large play-mode card: picture, title and one line of description. */
export function ModeCard({ art, title, text, href, onClick, accent }: {
  art: ReactNode; title: string; text: string; href?: string; onClick?: () => void; accent?: boolean
}) {
  const body = <>
    <span className="mode-art">{art}</span>
    <span className="mode-text"><span className="mode-title">{title}</span><span className="mode-desc">{text}</span></span>
    <Icon name="forward" size={20} />
  </>
  const cls = `mode-card${accent ? ' accent' : ''}`
  return href ? <a className={cls} href={href}>{body}</a> : <button className={cls} onClick={onClick}>{body}</button>
}

export interface Choice<T> { value: T; label: string; hint?: string }

/** Radio group drawn as a row of buttons. Native radios give arrow-key movement for free. */
export function Segmented<T extends string | number>({ label, value, options, onChange, hints }: {
  label: string; value: T; options: Choice<T>[]; onChange: (v: T) => void; hints?: boolean
}) {
  const name = useId()
  const hint = options.find(o => o.value === value)?.hint
  return (
    <fieldset className="seg-field">
      <legend className="field-label">{label}</legend>
      <div className="seg">
        {options.map(o => (
          <label key={String(o.value)} className={`seg-opt${o.value === value ? ' on' : ''}`}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hints && hint && <p className="seg-hint dim small">{hint}</p>}
    </fieldset>
  )
}

export function Toggle({ label, hint, icon, checked, onChange }: {
  label: string; hint?: string; icon?: IconName; checked: boolean; onChange: (v: boolean) => void
}) {
  return (
    <label className="list-row toggle-row">
      {icon && <span className="row-icon"><Icon name={icon} size={22} /></span>}
      <span className="grow"><span className="row-title">{label}</span>{hint && <span className="row-sub">{hint}</span>}</span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={30} /></span>
      <h3>{title}</h3>
      <p className="dim">{text}</p>
      {children}
    </div>
  )
}

export function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
      {sub !== undefined && <span className="tile-sub">{sub}</span>}
    </div>
  )
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  )
}

/** A row of holes like a cribbage board track, used as a divider. */
export function PegTrack({ filled = 0, total = 30 }: { filled?: number; total?: number }) {
  return (
    <div className="peg-track" aria-hidden>
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < filled ? 'on' : ''} />)}
    </div>
  )
}

/* ---------- original illustrations for the play-mode cards ---------- */

const CREAM = '#fffdf8'
export function ArtOnline() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      <rect x="6" y="16" width="16" height="28" rx="4" fill={CREAM} /><rect x="34" y="12" width="16" height="28" rx="4" fill={CREAM} />
      <rect x="9" y="20" width="10" height="17" rx="1.5" fill="#4f9cf0" /><rect x="37" y="16" width="10" height="17" rx="1.5" fill="#e5534b" />
      <path d="M16 12 Q28 0 40 8" stroke={CREAM} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeDasharray="1 5" />
      <path d="M22 48 Q30 54 38 44" stroke={CREAM} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeDasharray="1 5" />
    </svg>
  )
}
export function ArtLocal() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      <rect x="17" y="6" width="22" height="44" rx="5" fill={CREAM} />
      <rect x="20" y="11" width="16" height="32" rx="2" fill="#234834" />
      <circle cx="28" cy="20" r="4" fill="#e5534b" /><circle cx="28" cy="34" r="4" fill="#4f9cf0" />
      <path d="M24 27 H32" stroke={CREAM} strokeWidth="1.6" strokeLinecap="round" strokeDasharray="1 3" />
      <path d="M8 24 Q4 30 9 36 M48 24 Q52 30 47 36" stroke={CREAM} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}
export function ArtBot() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      <rect x="10" y="18" width="36" height="28" rx="8" fill={CREAM} />
      <path d="M28 18 V10" stroke={CREAM} strokeWidth="3" strokeLinecap="round" /><circle cx="28" cy="9" r="3.5" fill="#f0b23e" />
      <circle cx="21" cy="30" r="4" fill="#234834" /><circle cx="35" cy="30" r="4" fill="#234834" />
      <rect x="21" y="38" width="14" height="3" rx="1.5" fill="#234834" />
      <rect x="5" y="27" width="5" height="10" rx="2" fill={CREAM} /><rect x="46" y="27" width="5" height="10" rx="2" fill={CREAM} />
    </svg>
  )
}
export function ArtBoard() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      <rect x="15" y="4" width="26" height="48" rx="6" fill="#b97a45" stroke={CREAM} strokeWidth="2" />
      {[12, 19, 26, 33, 40, 47].map(y => <g key={y} fill="#3a2010"><circle cx="23" cy={y} r="1.7" /><circle cx="33" cy={y} r="1.7" /></g>)}
      <circle cx="23" cy="19" r="4" fill="#e5534b" /><circle cx="23" cy="33" r="4" fill="#e5534b" />
      <circle cx="33" cy="12" r="4" fill="#4f9cf0" /><circle cx="33" cy="26" r="4" fill="#4f9cf0" />
    </svg>
  )
}
export function ArtDaily() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      {[-18, -6, 6, 18].map((a, i) => (
        <g key={a} transform={`rotate(${a} 28 50)`}>
          <rect x="19" y="10" width="18" height="26" rx="3" fill={CREAM} stroke="#c7bfb3" strokeWidth="1" />
          <circle cx="24" cy="16" r="2.2" fill={i % 2 ? '#c8322b' : '#1d1b19'} />
        </g>
      ))}
      <circle cx="43" cy="13" r="8" fill="#f0b23e" /><path d="M39.5 13 L42 15.5 L46.5 10.5" stroke="#1d1b19" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- formatting ---------- */

export const pct = (x: number | null, digits = 0) => x === null ? '–' : `${(x * 100).toFixed(digits)}%`
export const fixed = (x: number | null, digits = 1) => x === null ? '–' : x.toFixed(digits)
export const signed = (x: number | null, digits = 1) => x === null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(digits)}`

const DAY = 86400000
export function ago(t: number, now = Date.now()) {
  const d = Math.floor((now - t) / DAY)
  if (now - t < 3600000) return `${Math.max(1, Math.round((now - t) / 60000))} min ago`
  if (d < 1) return `${Math.round((now - t) / 3600000)} h ago`
  if (d === 1) return 'yesterday'
  if (d < 7) return `${d} days ago`
  return dayMonth(t)
}
export const longDate = (key: string) =>
  weekdayDate(new Date(`${key}T12:00:00`))
export const shortDate = (key: string) =>
  dayMonth(new Date(`${key}T12:00:00`))
