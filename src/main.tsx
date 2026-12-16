import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito'
import './ui/tokens.css'
import { App, routeIncomingLink } from './ui/App'
import { listenForInstall } from './ui/screens/install'

listenForInstall()
routeIncomingLink()
window.addEventListener('hashchange', routeIncomingLink)

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
