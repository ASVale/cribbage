import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'
import './kit.css'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Hide the close button for sheets that need an answer. Escape and the backdrop still close it unless `modal`. */
  modal?: boolean
}

/** Bottom sheet dialog. Focus moves inside on open and returns on close. */
export function Sheet({ open, onClose, title, children, modal }: SheetProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const node = panel.current
    const first = node?.querySelector<HTMLElement>('input, button:not(.sheet-close), select, textarea, [href]')
    ;(first ?? node)?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) closeRef.current()
      if (e.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea, [href], [tabindex]:not([tabindex="-1"])')]
      if (!items.length) return
      const [a, z] = [items[0], items[items.length - 1]]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus?.({ preventScroll: true })
    }
  }, [open, modal])

  if (!open) return null
  return (
    <div className="sheet-layer">
      <div className="sheet-backdrop" onClick={modal ? undefined : onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1}>
        <div className="sheet-grip" aria-hidden />
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          {!modal && (
            <button className="sheet-close" onClick={onClose} aria-label="Close">
              <Icon name="close" size={22} />
            </button>
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}
