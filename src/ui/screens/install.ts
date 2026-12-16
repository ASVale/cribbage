/** Home-screen install support: the Android prompt where offered, and a one-time gentle hint. */
interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach(f => f())
  })
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach(f => f()) })
}

export const canPrompt = () => deferred !== null
export function onInstallChange(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
export async function promptInstall() {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  listeners.forEach(f => f())
  return outcome === 'accepted'
}

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const HINT_KEY = 'cribbage.installHint'
export const showInstallHint = () => !isStandalone() && localStorage.getItem(HINT_KEY) === null
export const dismissInstallHint = () => localStorage.setItem(HINT_KEY, String(Date.now()))
