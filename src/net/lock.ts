/**
 * One game session per phone at a time, across tabs and windows, so two tabs cannot both continue the same saved game.
 * Resolves to a release function, or null if another tab holds it.
 */
export type SessionLock = () => Promise<(() => void) | null>

const NAME = 'cribbage-game-session'
const ASK_MS = 150

let channel: BroadcastChannel | null = null
let heldHere = false

function channelLock(): Promise<(() => void) | null> {
  if (!channel) {
    channel = new BroadcastChannel(NAME)
    channel.addEventListener('message', e => {
      if (e.data === 'who' && heldHere) channel!.postMessage('mine')
    })
  }
  const ch = channel
  return new Promise(resolve => {
    if (heldHere) return resolve(null)
    let taken = false
    const listen = (e: MessageEvent) => {
      if (e.data === 'mine') taken = true
    }
    ch.addEventListener('message', listen)
    ch.postMessage('who')
    setTimeout(() => {
      ch.removeEventListener('message', listen)
      if (taken || heldHere) return resolve(null)
      heldHere = true
      resolve(() => void (heldHere = false))
    }, ASK_MS)
  })
}

/** Web Locks where available, a BroadcastChannel check otherwise; free outside a browser. */
export const deviceLock: SessionLock = () => {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks?.request) {
    return new Promise(resolve => {
      locks.request(NAME, { ifAvailable: true }, lock => {
        if (!lock) {
          resolve(null)
          return undefined
        }
        return new Promise<void>(release => resolve(() => release()))
      }).catch(() => resolve(() => {}))
    })
  }
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') return channelLock()
  return Promise.resolve(() => {})
}

/** A lock shared by everything given the same instance: one simulated phone in tests. */
export function memoryLock(): SessionLock {
  let held = false
  return () => {
    if (held) return Promise.resolve(null)
    held = true
    let done = false
    return Promise.resolve(() => {
      if (!done) held = false
      done = true
    })
  }
}
