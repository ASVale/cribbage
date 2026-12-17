import { useEffect } from 'react'

/** Keep the screen on while a game is open; the lock is dropped when the page hides, so ask again on return. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let dead = false
    const ask = async () => {
      if (document.visibilityState !== 'visible' || dead) return
      try { lock = await navigator.wakeLock.request('screen') } catch { /* not allowed now */ }
      if (dead) void lock?.release()
    }
    const vis = () => { if (document.visibilityState === 'visible') void ask() }
    void ask()
    document.addEventListener('visibilitychange', vis)
    return () => {
      dead = true
      document.removeEventListener('visibilitychange', vis)
      void lock?.release().catch(() => {})
    }
  }, [on])
}
