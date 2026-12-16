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

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
