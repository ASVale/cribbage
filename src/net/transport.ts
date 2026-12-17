import type { Settings } from '../store/types'
import type { Transport } from './types'

export const APP_ID = 'cribbage-asvale-p2p'
/** Largest message accepted from a peer. A finished game's view with full history and two photo avatars fits well inside. */
export const MAX_RECEIVE_BYTES = 512 * 1024

/** Opens a transport for a named room ('game:BCDFG', 'inbox:<player id>'). Tests pass an in-memory one instead. */
export type Connect = (room: string, turn: Settings['turn']) => Transport

/** Room id and password both come from the room name, so anyone with the code can join and relays only see hashes. */
export const roomKeys = (room: string) => ({ id: `crib-${room}`, password: `cribbage/${room}/p2p` })

type Library = typeof import('./room')
let library: Library | null = null
let loading: Promise<Library> | null = null
const RETRY_MS = 1500

/** Fetches the peer-to-peer library, once. A failed fetch is tried again by the next caller. */
export function loadOnline(): Promise<Library> {
  loading ??= import('./room').then(m => (library = m), e => { loading = null; throw e })
  return loading
}

/** Opens a room. If the library is still on its way, the room opens as soon as it arrives. */
export const trysteroConnect: Connect = (room, turn) => (library ? library.openRoom(room, turn) : openLater(room, turn))

export function openLater(room: string, turn: Settings['turn'], load: () => Promise<{ openRoom: Connect }> = loadOnline): Transport {
  let inner: Transport | null = null
  let closed = false
  const waiting: ((t: Transport) => void)[] = []
  const blocked: (() => void)[] = []
  const whenOpen = (fn: (t: Transport) => void) => { if (inner) fn(inner); else waiting.push(fn) }

  const open = ({ openRoom }: { openRoom: Connect }) => {
    if (closed) return
    const t = inner = openRoom(room, turn)
    waiting.forEach(fn => fn(t))
    waiting.length = 0
  }
  load()
    .catch(() => new Promise(r => setTimeout(r, RETRY_MS)).then(load))
    // Without the library there is no connection to be had, which is what a blocked network looks like too.
    .then(open, () => { if (!closed) blocked.forEach(h => h()) })

  return {
    get selfId() { return inner?.selfId ?? '' },
    // Nobody has joined a room that is not open yet, so there is nobody to send to.
    send: (m, p) => inner?.send(m, p),
    onMessage: h => whenOpen(t => t.onMessage(h)),
    onPeerJoin: h => whenOpen(t => t.onPeerJoin(h)),
    onPeerLeave: h => whenOpen(t => t.onPeerLeave(h)),
    onBlocked: h => { blocked.push(h); whenOpen(t => t.onBlocked(h)) },
    close() {
      closed = true
      inner?.close()
    },
  }
}
