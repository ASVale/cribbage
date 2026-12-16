import { useEffect, useState, useSyncExternalStore } from 'react'
import { getActive, netDeps, onActiveChange, setActive } from './active'
import { addFriend, GameScreen, resumeSaved } from './deps'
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
  return (
    <GameScreen
      session={session}
      onExit={() => { setActive(null); go('#/') }}
      onAddFriend={p => { addFriend(p); toast(`${p.name} added to friends`) }}
    />
  )
}
