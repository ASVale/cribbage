import { registerSW } from 'virtual:pwa-register'
import { getActive } from './active'
import { dueForCheck, safeToReload } from './updatePolicy'

/** New versions: checked when the page becomes visible, applied by a reload only when that loses nothing. */

let waiting = false
let apply: ((reload?: boolean) => Promise<void>) | null = null
const listeners = new Set<() => void>()

export const updateWaiting = () => waiting
export function onUpdateChange(f: () => void) {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

function safeNow(): boolean {
  const route = location.hash.replace(/^#\/?/, '').split('/')[0]
  const snap = getActive()?.getSnapshot()
  const live = !!snap && snap.status !== 'finished' && snap.status !== 'failed'
  const el = document.activeElement as HTMLElement | null
  const field = (e: Element) => e.matches('input:not([type=checkbox]):not([type=radio]), textarea, select')
  const typing = !!el && (field(el) || el.isContentEditable)
    || [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[type=text], input:not([type]), textarea')]
      .some(e => !e.readOnly && e.value !== '' && e.value !== e.defaultValue)
  const dialog = !!document.querySelector('[role="dialog"]')
  return safeToReload({ route, live, typing, dialog })
}

/**
 * Reloads into the waiting version. Also the "Update now" button, which the player presses knowingly.
 * A page the old worker never controlled (the very first visit) gets no takeover event, so it reloads itself.
 */
export function applyUpdate() {
  if (!apply) return
  void apply(true)
  setTimeout(() => location.reload(), 3000)
}

function tryApply() {
  if (waiting && safeNow()) applyUpdate()
}

export function startUpdates() {
  if (!('serviceWorker' in navigator)) return
  let lastCheck = Date.now()
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true
      listeners.forEach(f => f())
      tryApply()
    },
    onRegisteredSW(_url, reg) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return
        if (waiting) return tryApply()
        if (!reg || !dueForCheck(lastCheck, Date.now())) return
        lastCheck = Date.now()
        reg.update().catch(() => { /* offline: try again later */ })
      })
      // Coming back to the home screen after a game is also a safe moment.
      window.addEventListener('hashchange', () => { if (waiting) setTimeout(tryApply, 500) })
    },
  })
}
