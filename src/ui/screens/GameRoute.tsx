import { useEffect, useState, useSyncExternalStore } from 'react'
import type { GameSession } from '../../net/types'
import { getActive, netDeps, onActiveChange, setActive } from './active'
import { GameScreen } from '../game/GameScreen'
import { addFriend, resumeSaved } from './deps'
import { dropDeadGuestSave } from './Online'
import { go } from './parts'
import { toast } from './toast'

export function GameRoute() {
  const session = useSyncExternalStore(onActiveChange, getActive)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (session || tried) return
    setTried(true)
    const s = resumeSaved(netDeps())
    if (s) setActive(s)
    else go('#/')
  }, [session, tried])

  // Keep the screen on during a game where the phone allows it.
  useEffect(() => {
    if (!session || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const take = () => { navigator.wakeLock.request('screen').then(l => { lock = l }).catch(() => {}) }
    const onVis = () => { if (document.visibilityState === 'visible') take() }
    take()
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => {}) }
  }, [session])

  if (!session) return null
  return <SessionScreen session={session} />
}

/** GameScreen, or a plain message when the game is already open in another tab. */
function SessionScreen({ session }: { session: GameSession }) {
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot)
  // A resumed room that has not started its game belongs on the lobby screen.
  useEffect(() => { if (snap.status === 'lobby') go('#/lobby') }, [snap.status])
  if (snap.status === 'failed' && snap.error === 'other-tab') {
    return (
      <div className="gs gs-center">
        <h2>Open in another tab</h2>
        <p className="dim">This game is already open in another tab or window on this phone. Carry on there, or close it and try again.</p>
        <button className="btn primary" onClick={() => { setActive(null); go('#/') }}>Back</button>
      </div>
    )
  }
  return (
    <GameScreen
      session={session}
      onExit={() => { dropDeadGuestSave(session.getSnapshot()); setActive(null); go('#/') }}
      onAddFriend={p => { addFriend(p); toast(`${p.name} added to friends`) }}
    />
  )
}
