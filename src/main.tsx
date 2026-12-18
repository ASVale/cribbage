import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito'
import './ui/tokens.css'
import { App, routeIncomingLink } from './ui/App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { listenForInstall } from './ui/screens/install'
import { startUpdates } from './ui/screens/update'

listenForInstall()
routeIncomingLink()
window.addEventListener('hashchange', routeIncomingLink)
startUpdates()

// A screen's file can be gone if the site was updated while this page stayed open. Loading the page again fetches the
// new version; games in progress are saved and carry on. Once a minute at most, so a phone with no signal does not loop.
window.addEventListener('vite:preloadError', e => {
  const KEY = 'cribbage.reloaded'
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000 || !navigator.onLine) return
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { return }
  e.preventDefault()
  location.reload()
})

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
